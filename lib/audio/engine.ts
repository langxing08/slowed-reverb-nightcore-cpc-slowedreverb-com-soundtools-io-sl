// The slowed + reverb engine. Everything here runs in the visitor's browser:
// decode via Web Audio, one offline render for the export, WAV/MP3 encode.
// No byte of audio ever leaves the device.

export type SlowedSettings = {
  speed: number; // 0.5 – 1.6, 1 = original
  reverbPct: number; // 0 – 100
  bassDb: number; // 0 – 15
  /** Kept region of the source, in source seconds. Default: the whole take. */
  trimStart?: number;
  trimEnd?: number;
  /** Fade in/out, in output (result) seconds. Default: none. */
  fadeInS?: number;
  fadeOutS?: number;
  /** Pro: slow the tempo while keeping the source pitch (time-stretch pre-pass). Default: off. */
  pitchPreserve?: boolean;
  /** Pro: play the intro at full speed, then drop into the slowed rate. Default: off. */
  halfTimeDrop?: boolean;
  /** The drop point in source seconds from the kept region's start. Default: 3. */
  dropAtIn?: number;
};

export const MIN_EXPORT_SECONDS = 1;
export const MAX_INPUT_BYTES = 500 * 1024 * 1024; // honest device-memory guard
export const IMPULSE_SECONDS = 2.4;

let sharedCtx: AudioContext | null = null;

/** One AudioContext for the page (preview playback + decoding). */
export function getAudioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioContext();
  }
  return sharedCtx;
}

/** Decode a visitor's file to an AudioBuffer at the device's sample rate. */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const bytes = await file.arrayBuffer();
  const ctx = getAudioContext();
  const decoding = new Promise<AudioBuffer>((resolve, reject) => {
    // callback form works everywhere; promise form rejects on Safari quirks
    ctx.decodeAudioData(
      bytes,
      (buffer) => resolve(buffer),
      (error) => reject(error ?? new Error("decode failed")),
    );
  });
  // The callback form still returns a promise: a decode failure we handle
  // through the error callback must not also surface as an unhandled
  // promise rejection (a stray pageerror on exactly the failure path this
  // tool reports inline). Its rejection is already handled via `decoding`.
  void decoding.catch(() => {});
  return await decoding;
}

/**
 * Why a decode failed, so the tool can say the reason instead of one vague
 * line: "unsupported" (a retry cannot succeed), "memory" (a smaller file or
 * a shorter trim can), or a plain decode failure (often transient — worth
 * one automatic retry).
 */
export function classifyDecodeFailure(
  file: { name: string; type: string },
  err: unknown,
): "unsupported" | "memory" | "decode" {
  const detail = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  if (/memory|alloc|quota|NotEnoughResources|RangeError/i.test(detail)) return "memory";
  const mimeOk = !file.type || /^(audio|video)\//.test(file.type);
  const extOk = /\.(mp3|wav|m4a|flac|ogg|oga|opus|aac|mp4|m4v|mov|webm|avi|mkv)$/i.test(file.name);
  if (!mimeOk && !extOk) return "unsupported";
  return "decode";
}

/** Peak envelope for the waveform display, normalized 0..1. */
export function peaksOf(buffer: AudioBuffer, buckets = 64): number[] {
  const channels = Math.min(2, buffer.numberOfChannels);
  const a = buffer.getChannelData(0);
  const b = channels > 1 ? buffer.getChannelData(1) : null;
  const size = Math.max(1, Math.floor(a.length / buckets));
  const peaks: number[] = [];
  let max = 0.0001;
  for (let i = 0; i < buckets; i++) {
    const start = i * size;
    const end = Math.min(a.length, start + size);
    let peak = 0;
    for (let j = start; j < end; j += 4) {
      // stride 4: display, not analysis
      const v = b ? Math.max(Math.abs(a[j]), Math.abs(b[j])) : Math.abs(a[j]);
      if (v > peak) peak = v;
    }
    if (peak > max) max = peak;
    peaks.push(peak);
  }
  return peaks.map((p) => Math.max(0.08, p / max));
}

/** Exponentially decaying stereo noise — the reverb impulse response. */
export function makeImpulse(
  ctx: BaseAudioContext,
  seconds = IMPULSE_SECONDS,
  decayPower = 3.1,
): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * seconds));
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] =
        (Math.random() * 2 - 1) * Math.pow(1 - i / len, decayPower);
    }
  }
  return impulse;
}

/** Output duration for a slowdown: real time stretches by 1/speed. */
export function slowedDuration(duration: number, speed: number): number {
  return duration / speed;
}

/**
 * A copy of the kept region [startSec, endSec) as its own AudioBuffer, so the
 * Pro passes (pitch-true stretch, half-time drop) work on the region the
 * trim sliders kept without touching the decoded original.
 */
export function sliceBuffer(input: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const rate = input.sampleRate;
  const start = Math.max(0, Math.min(input.length - 1, Math.floor(startSec * rate)));
  const end = Math.min(input.length, Math.max(start + 1, Math.floor(endSec * rate)));
  const len = end - start;
  const out = new OfflineAudioContext(1, 1, rate).createBuffer(input.numberOfChannels, len, rate);
  for (let ch = 0; ch < input.numberOfChannels; ch++) {
    out.getChannelData(ch).set(input.getChannelData(ch).subarray(start, end));
  }
  return out;
}

/**
 * Pro pitch-preserve pre-pass: time-stretch a buffer so it lasts
 * length/speed seconds while keeping the original pitch. A self-contained
 * WSOLA (the SoundTouch family algorithm): a fixed synthesis hop, an
 * analysis hop of hop×speed, and before each copied frame a short search
 * for the offset whose frame best continues the overlap tail already in
 * the output — that search is what keeps transients aligned and the pitch
 * unchanged. Chunked with yields so a full song keeps the page responsive
 * (P27) and a progress fraction can be shown.
 */
export async function stretchPreservePitch(
  input: AudioBuffer,
  speed: number,
  onProgress?: (fraction: number) => void,
): Promise<AudioBuffer> {
  const tempo = clamp(speed, 0.25, 2.5);
  const sr = input.sampleRate;
  const chans = Math.min(2, input.numberOfChannels);
  const frames = input.length;
  const outFrames = Math.max(1, Math.ceil(frames / tempo));
  const out = new OfflineAudioContext(1, 1, sr).createBuffer(chans, outFrames, sr);

  const N = Math.max(256, Math.round(0.046 * sr) & ~1); // ~46 ms analysis frame
  const Hs = N >> 1; // synthesis hop
  const Ha = Math.max(1, Math.round(Hs * tempo)); // analysis hop
  const dMax = Math.round(0.008 * sr); // ±8 ms similarity search
  const dStep = Math.max(2, Math.round(dMax / 22)); // ~44 candidates

  // A mono copy drives the similarity search; the windowed frame itself is
  // placed on every channel with the same offset.
  const a0 = input.getChannelData(0);
  const a1 = chans > 1 ? input.getChannelData(1) : null;
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) mono[i] = a1 ? (a0[i] + a1[i]) * 0.5 : a0[i];

  // Hann window, precomputed once.
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));

  const out0 = out.getChannelData(0);
  const out1 = chans > 1 ? out.getChannelData(1) : null;
  const tail = new Float32Array(Hs); // the overlap tail the next frame must continue
  let haveTail = false;
  let nominal = 0; // this synthesis frame's analysis position
  let outPos = 0;

  while (nominal + N + dMax < frames && outPos < outFrames) {
    // Search: the candidate whose first Hs samples best continue the tail.
    let bestDelta = 0;
    if (haveTail) {
      let bestScore = -Infinity;
      for (let d = -dMax; d <= dMax; d += dStep) {
        const s = nominal + d;
        if (s < 0 || s + Hs > frames) continue;
        let dot = 0;
        let e1 = 0;
        let e2 = 0;
        for (let i = 0; i < Hs; i += 2) {
          const x = mono[s + i];
          const y = tail[i];
          dot += x * y;
          e1 += x * x;
          e2 += y * y;
        }
        const score = dot / Math.sqrt(e1 * e2 + 1e-9);
        if (score > bestScore) {
          bestScore = score;
          bestDelta = d;
        }
      }
    }
    const start = Math.max(0, Math.min(frames - N, nominal + bestDelta));
    // Overlap-add the windowed frame at outPos; the final frame clips.
    const room = Math.min(N, outFrames - outPos);
    for (let ch = 0; ch < chans; ch++) {
      const src = ch === 0 ? a0 : a1!;
      const dst = ch === 0 ? out0 : out1!;
      for (let i = 0; i < room; i++) dst[outPos + i] += src[start + i] * win[i];
    }
    // Remember the tail the next candidate must continue: the second half
    // of what this frame just wrote.
    if (outPos + 2 * Hs <= outFrames) {
      for (let i = 0; i < Hs; i++) tail[i] = out0[outPos + Hs + i];
      haveTail = true;
    }
    outPos += Hs;
    nominal += Ha;
    if (outPos % (Hs * 48) < Hs) {
      if (onProgress) onProgress(Math.min(1, outPos / outFrames));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  if (onProgress) onProgress(1);
  return out;
}


function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Envelope 0..1 at an output position for fade-in/out seconds — the one
 * definition of the fade the live preview plays and the export renders. */
export function fadeGainAt(
  posOut: number,
  durOut: number,
  fadeInS: number,
  fadeOutS: number,
): number {
  let g = 1;
  if (fadeInS > 0.01 && posOut < fadeInS) g = Math.min(g, Math.max(0, posOut / fadeInS));
  if (fadeOutS > 0.01 && durOut - posOut < fadeOutS)
    g = Math.min(g, Math.max(0, (durOut - posOut) / fadeOutS));
  return g;
}

/**
 * The export render: the same graph as the live preview (speed, low-shelf
 * bass boost, convolution reverb) rendered offline, whole-take, so the
 * downloaded file is exactly what the preview approved. Exports are never
 * shorter than one second; a shorter input is padded with silence.
 */
export async function renderSlowed(
  input: AudioBuffer,
  settings: SlowedSettings,
  onProgress?: (fraction: number) => void,
): Promise<AudioBuffer> {
  const speed = clamp(settings.speed, 0.25, 2.5);
  const sampleRate = input.sampleRate;
  // A zero-length buffer, or a trim pushed hard against the end of the
  // file, must still render something: clamp against a floor the region
  // can never fall below, so source.start always gets a playable window
  // and the output keeps at least the MIN_EXPORT_SECONDS padded minimum.
  const maxStart = Math.max(0, input.duration - 0.05);
  const trimStart = clamp(settings.trimStart ?? 0, 0, maxStart);
  const floor = Math.max(0.05, input.duration);
  const trimEnd = clamp(settings.trimEnd ?? input.duration, Math.min(trimStart + 0.05, floor), floor);
  const region = Math.max(0.05, Math.min(trimEnd - trimStart, floor));
  // Pro passes: the pitch-true stretch and/or the Half-time Drop transition
  // — the intro plays at full speed up to the drop point, then the slowed
  // edit takes over from there.
  const advanced = !!(settings.pitchPreserve || settings.halfTimeDrop);
  const introSec =
    advanced && settings.halfTimeDrop ? clamp(settings.dropAtIn ?? 3, 0, region * 0.9) : 0;
  const outDuration = advanced
    ? introSec + (region - introSec) / speed
    : region / speed;
  const tailSeconds =
    settings.reverbPct > 0
      ? clamp(outDuration * 0.1, 1.2, IMPULSE_SECONDS)
      : 0.05;
  const length = Math.max(
    Math.ceil((outDuration + tailSeconds) * sampleRate),
    Math.ceil(MIN_EXPORT_SECONDS * sampleRate),
  );
  const ctx = new OfflineAudioContext({
    numberOfChannels: 2,
    length,
    sampleRate,
  });

  const source = ctx.createBufferSource();
  source.buffer = input;
  source.playbackRate.value = speed;

  // Bass shelf sits before both paths so it also colours the reverb tail.
  const shelf = ctx.createBiquadFilter();
  shelf.type = "lowshelf";
  shelf.frequency.value = 90;
  shelf.gain.value = clamp(settings.bassDb, 0, 15);

  const dry = ctx.createGain();
  dry.gain.value = 1;
  const out = ctx.createGain();
  out.gain.value = 1;

  source.connect(shelf);
  shelf.connect(dry);
  dry.connect(out);

  if (settings.reverbPct > 0) {
    const conv = ctx.createConvolver();
    conv.normalize = true;
    conv.buffer = makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = clamp(settings.reverbPct / 100, 0, 1);
    shelf.connect(conv);
    conv.connect(wet);
    wet.connect(out);
  }

  out.connect(ctx.destination);
  if (advanced) {
    if (introSec > 0.01) {
      // The intro at full speed — the original take up to the drop point.
      source.playbackRate.value = 1;
      source.start(0, trimStart, introSec);
    }
    const edit = ctx.createBufferSource();
    edit.connect(shelf);
    if (settings.pitchPreserve) {
      // Pitch-true: pre-stretch the post-drop region, play it at rate 1.
      const slice = sliceBuffer(input, trimStart + introSec, trimEnd);
      const stretched = await stretchPreservePitch(slice, speed, onProgress);
      edit.buffer = stretched;
      edit.playbackRate.value = 1;
      edit.start(introSec, 0);
    } else {
      edit.buffer = input;
      edit.playbackRate.value = speed;
      edit.start(introSec, trimStart + introSec, region - introSec);
    }
  } else {
    source.start(0, trimStart, region);
  }

  // Fade in/out on the render's master gain, in output seconds — the same
  // envelope fadeGainAt gives the live preview.
  const fi = Math.min(settings.fadeInS ?? 0, outDuration * 0.5);
  const fo = Math.min(settings.fadeOutS ?? 0, outDuration * 0.5);
  if (fi > 0.01) {
    out.gain.setValueAtTime(0, 0);
    out.gain.linearRampToValueAtTime(1, fi);
  }
  if (fo > 0.01) {
    out.gain.setValueAtTime(1, Math.max(0, outDuration - fo));
    out.gain.linearRampToValueAtTime(0, Math.max(0.01, outDuration));
  }
  return await ctx.startRendering();
}

/**
 * 16-bit PCM WAV encoder (RIFF header + interleaved samples). Chunked and
 * async with progress: each slice of frames yields to the event loop, so a
 * real-length song never blocks the page and the named "Encoding WAV…"
 * progress state can actually paint. (This answers the finding the old
 * synchronous encoder caused: it held the main thread for the whole encode
 * — no repaint, no progress, no error — on ~3-minute inputs.)
 */
export async function encodeWav(
  buffer: AudioBuffer,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const channels = Math.min(2, buffer.numberOfChannels);
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  const chData: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) chData.push(buffer.getChannelData(ch));
  // Typed-array writes instead of per-sample DataView calls — the same
  // bytes, much faster, so even a busy machine finishes well inside the
  // bounded wait. Int16Array wraps instead of clamping, so clamp by hand.
  const pcm = new Int16Array(arrayBuffer, 44, frames * channels);
  let offset = 0;
  const SLICE = 1 << 19; // ~524k frames (~12 s stereo) per slice
  for (let start = 0; start < frames; start += SLICE) {
    const end = Math.min(frames, start + SLICE);
    for (let i = start; i < end; i++) {
      for (let ch = 0; ch < channels; ch++) {
        const s = Math.max(-1, Math.min(1, chData[ch][i]));
        pcm[offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
    }
    onProgress?.(end / frames);
    // Yield between slices so React can paint the progress bar and the page
    // stays alive. A 5-minute song encodes in well under a second of CPU;
    // the yield exists for the visible progress state, not for speed.
    if (end < frames) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}

function toInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** MP3 encoder (lamejs), chunked with yields so the page stays responsive. */
export async function encodeMp3(
  buffer: AudioBuffer,
  kbps: number,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const lameModule = await import("@breezystack/lamejs");
  const lame =
    ((lameModule as unknown as { default?: typeof lameModule }).default ??
      lameModule) as unknown as {
      Mp3Encoder: new (
        channels: number,
        sampleRate: number,
        kbps: number,
      ) => {
        encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
        flush(): Int8Array;
      };
    };

  const channels = Math.min(2, buffer.numberOfChannels);
  const encoder = new lame.Mp3Encoder(channels, buffer.sampleRate, kbps);
  const left = buffer.getChannelData(0);
  const right = channels > 1 ? buffer.getChannelData(1) : null;
  const blockSize = 1152 * 40; // ~46k frames of audio per yield
  const parts: BlobPart[] = [];
  for (let i = 0; i < left.length; i += blockSize) {
    const l = toInt16(left.subarray(i, i + blockSize) as Float32Array);
    const r = right
      ? toInt16(right.subarray(i, i + blockSize) as Float32Array)
      : undefined;
    const chunk = channels > 1 ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
    if (chunk.length > 0) parts.push(new Uint8Array(chunk));
    onProgress?.(Math.min(1, (i + blockSize) / left.length));
    // yield to the event loop so the progress bar and page stay alive
    if ((i / blockSize) % 2 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  const end = encoder.flush();
  if (end.length > 0) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: "audio/mpeg" });
}

/** mm:ss (or h:mm:ss past an hour) for readouts. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "Night Drive.mp3" -> "night-drive<suffix>", "-slowed-reverb" by default. */
export function exportBaseName(fileName: string, suffix = "-slowed-reverb"): string {
  const stem = fileName.replace(/\.[^.]+$/, "").toLowerCase();
  const clean =
    stem
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "song";
  return `${clean}${suffix}`;
}
