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
  /** Keep the original pitch across the speed change (OLA time-stretch). */
  preservePitch?: boolean;
  /** Independent pitch shift in semitones, on top of the speed-coupled one. */
  pitchSt?: number;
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
  return await new Promise<AudioBuffer>((resolve, reject) => {
    // callback form works everywhere; promise form rejects on Safari quirks
    ctx.decodeAudioData(
      bytes,
      (buffer) => resolve(buffer),
      (error) => reject(error ?? new Error("decode failed")),
    );
  });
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
 * OLA time-stretch (Hann window, 50% analysis overlap, COLA-exact): a factor
 * above 1 makes the take longer without moving its pitch. Preserve-pitch and
 * the pitch offset are built on it, and the live preview plays the same
 * stretch the export renders, so what was approved is what downloads.
 * A factor of 1 returns the input unchanged.
 */
export function stretchLinear(input: AudioBuffer, factor: number): AudioBuffer {
  if (Math.abs(factor - 1) < 0.005) return input;
  const n = 2048;
  const hopIn = n >> 1;
  const hopOut = Math.max(1, Math.round(hopIn * factor));
  const outLength = Math.max(n, Math.ceil(input.length * factor) + n);
  const out = (() => {
    try {
      return new AudioBuffer({
        length: outLength,
        numberOfChannels: input.numberOfChannels,
        sampleRate: input.sampleRate,
      });
    } catch {
      // Older Safari without the AudioBuffer constructor
      return getAudioContext().createBuffer(input.numberOfChannels, outLength, input.sampleRate);
    }
  })();
  const win = new Float32Array(n);
  for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  for (let ch = 0; ch < input.numberOfChannels; ch++) {
    const src = input.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let pos = 0, outPos = 0; pos + n <= input.length; pos += hopIn, outPos += hopOut) {
      for (let i = 0; i < n; i++) dst[outPos + i] += src[pos + i] * win[i];
    }
  }
  return out;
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
): Promise<AudioBuffer> {
  const speed = clamp(settings.speed, 0.25, 2.5);
  // The pitch lane: preserve-pitch cancels the speed-coupled shift and the
  // offset moves the key on top. Both come out of the same OLA stretch the
  // preview plays, so the downloaded file matches what was approved. With
  // both off this reduces to the plain playback-rate render (stretch === 1).
  const pitchFactor = Math.pow(2, clamp(settings.pitchSt ?? 0, -12, 12) / 12);
  const natural = settings.preservePitch ? 1 : speed;
  const playRate = clamp(natural * pitchFactor, 0.25, 4);
  const stretch = playRate / speed;
  const sourceBuffer = stretch === 1 ? input : stretchLinear(input, stretch);
  const sampleRate = input.sampleRate;
  const trimStart = clamp(settings.trimStart ?? 0, 0, input.duration);
  const trimEnd = clamp(settings.trimEnd ?? input.duration, trimStart + 0.05, input.duration);
  const region = Math.max(0.05, trimEnd - trimStart);
  const outDuration = region / speed;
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
  source.buffer = sourceBuffer;
  source.playbackRate.value = playRate;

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
  source.start(0, trimStart * stretch, region * stretch);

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

/** MP3 encoder: LAME 3.100 compiled to WebAssembly (@mediabunny/mp3-encoder —
 *  SIMD, running in its own worker, ~55x realtime). The previous pure-JS
 *  lamejs build encoded in about real time, so a full-length song blew the
 *  bounded wait and the MP3 download never appeared. Samples are fed in
 *  ~1 s chunks so the progress bar paints between them. */
export async function encodeMp3(
  buffer: AudioBuffer,
  kbps: number,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
  const { AudioSample, AudioSampleSource, BufferTarget, Mp3OutputFormat, Output } =
    await import("mediabunny");
  registerMp3Encoder();

  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const source = new AudioSampleSource({ codec: "mp3", bitrate: kbps * 1000 });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp3OutputFormat(), target });
  output.addAudioTrack(source);
  await output.start();

  const left = buffer.getChannelData(0);
  const right = channels > 1 ? buffer.getChannelData(1) : null;
  const CHUNK = 1152 * 40; // ~46k frames, about one second of audio per yield
  let timestampUs = 0;
  for (let i = 0; i < left.length; i += CHUNK) {
    const end = Math.min(left.length, i + CHUNK);
    const frames = end - i;
    // f32-planar: the channel planes laid end to end.
    const data = new Float32Array(frames * channels);
    data.set(left.subarray(i, end), 0);
    if (right) data.set(right.subarray(i, end), frames);
    await source.add(
      new AudioSample({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: frames,
        numberOfChannels: channels,
        timestamp: timestampUs,
        data,
      }),
    );
    timestampUs += Math.round((frames / sampleRate) * 1e6);
    onProgress?.(Math.min(1, end / left.length));
    // Encoding runs in the extension's worker; this yield only lets the
    // progress bar repaint.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  source.close();
  await output.finalize();
  return new Blob([target.buffer as ArrayBuffer], { type: "audio/mpeg" });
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
