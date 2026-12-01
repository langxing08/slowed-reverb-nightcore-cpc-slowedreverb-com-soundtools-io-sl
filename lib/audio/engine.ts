// The slowed + reverb engine. Everything here runs in the visitor's browser:
// decode via Web Audio, one offline render for the export, WAV/MP3 encode.
// No byte of audio ever leaves the device.

export type SlowedSettings = {
  speed: number; // 0.5 – 1.6, 1 = original
  reverbPct: number; // 0 – 100
  bassDb: number; // 0 – 15
  pitchSemitones: number; // -6 – 6, 0 = original pitch
  fadeIn: number; // seconds, 0 = none
  fadeOut: number; // seconds, 0 = none
  trimStart: number; // seconds into the take, 0 = from the top
  trimEnd: number; // seconds into the take, 0 = to the end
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

/** Cubic Hermite (Catmull-Rom) read at a fractional position; ends are held. */
function sampleAt(data: Float32Array, pos: number, len: number): number {
  const p = Math.min(Math.max(pos, 0), len - 1);
  const i = Math.floor(p);
  const t = p - i;
  const xm1 = data[i > 0 ? i - 1 : 0];
  const x0 = data[i];
  const x1 = data[i + 1 < len ? i + 1 : len - 1];
  const x2 = data[i + 2 < len ? i + 2 : len - 1];
  return (
    x0 +
    0.5 *
      t *
      (x1 - xm1 + t * (2 * xm1 - 5 * x0 + 4 * x1 - x2 + t * (3 * (x0 - x1) + x2 - xm1)))
  );
}

/**
 * Duration-preserving pitch shift, the same pass the export and the preview
 * both run: overlap-add granular resampling. Each output grain (4096 samples,
 * Hann window, 50% overlap — adjacent windows sum to exactly 1, so loudness
 * holds) reads ratio× its own length from the input with cubic interpolation,
 * which moves the pitch by ratio, while both timelines advance one hop per
 * frame, so the take keeps its length. ratio = 2^(semitones/12); at ~0
 * semitones the input comes back untouched.
 */
export function pitchShiftChannels(
  channels: Float32Array[],
  semitones: number,
  onProgress?: (fraction: number) => void,
): Float32Array[] {
  const st = clamp(semitones, -12, 12);
  if (Math.abs(st) < 0.01 || channels.length === 0) return channels;
  const ratio = Math.pow(2, st / 12);
  const grain = 4096;
  const hop = grain / 2;
  const len = channels[0].length;
  const out = channels.map((c) => new Float32Array(c.length));
  const win = new Float32Array(grain);
  for (let m = 0; m < grain; m++) win[m] = 0.5 - 0.5 * Math.cos((2 * Math.PI * m) / grain);
  const frames = Math.max(1, Math.ceil(len / hop));
  const progressStride = Math.max(1, Math.floor(frames / 60));
  let frame = 0;
  for (let start = 0; start < len; start += hop, frame++) {
    for (let m = 1; m < grain; m++) {
      const o = start + m;
      if (o >= len) break;
      const w = win[m];
      const pos = start + m * ratio;
      for (let ch = 0; ch < channels.length; ch++) {
        out[ch][o] += w * sampleAt(channels[ch], pos, len);
      }
    }
    if (onProgress && frame % progressStride === 0) {
      onProgress(Math.min(0.99, frame / frames));
    }
  }
  onProgress?.(1);
  return out;
}

function bufferFromChannels(channels: Float32Array[], sampleRate: number): AudioBuffer {
  const ctx = getAudioContext();
  const buffer = ctx.createBuffer(channels.length, Math.max(1, channels[0].length), sampleRate);
  for (let ch = 0; ch < channels.length; ch++) buffer.getChannelData(ch).set(channels[ch]);
  return buffer;
}

/** A standalone copy of a buffer (so fades can run in place on it). */
export function copyBuffer(input: AudioBuffer): AudioBuffer {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < input.numberOfChannels; ch++) channels.push(input.getChannelData(ch));
  return bufferFromChannels(channels, input.sampleRate);
}

/** Pitch shift a whole AudioBuffer; ~0 semitones returns it untouched. */
export function pitchShiftBuffer(
  input: AudioBuffer,
  semitones: number,
  onProgress?: (fraction: number) => void,
): AudioBuffer {
  if (Math.abs(clamp(semitones, -12, 12)) < 0.01) return input;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < input.numberOfChannels; ch++) channels.push(input.getChannelData(ch));
  return bufferFromChannels(
    pitchShiftChannels(channels, semitones, onProgress),
    input.sampleRate,
  );
}

/** Cut a take to [startSec, endSec); endSec 0 means "to the end". */
export function trimBuffer(input: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const sr = input.sampleRate;
  const start = Math.max(0, Math.min(Math.floor(startSec * sr), input.length - 1));
  const end =
    endSec > 0
      ? Math.max(start + 1, Math.min(Math.floor(endSec * sr), input.length))
      : input.length;
  if (start <= 0 && end >= input.length) return input;
  const ctx = getAudioContext();
  const out = ctx.createBuffer(input.numberOfChannels, Math.max(1, end - start), sr);
  for (let ch = 0; ch < input.numberOfChannels; ch++) {
    out.getChannelData(ch).set(input.getChannelData(ch).subarray(start, end));
  }
  return out;
}

/** Linear fade in/out on plain channels, in place. */
export function fadeChannels(
  channels: Float32Array[],
  sampleRate: number,
  fadeInSec: number,
  fadeOutSec: number,
): void {
  const len = channels[0]?.length ?? 0;
  const nIn = Math.min(len, Math.max(0, Math.floor(fadeInSec * sampleRate)));
  const nOut = Math.min(len - nIn, Math.max(0, Math.floor(fadeOutSec * sampleRate)));
  if (nIn === 0 && nOut === 0) return;
  for (const data of channels) {
    for (let i = 0; i < nIn; i++) data[i] *= i / nIn;
    for (let i = 0; i < nOut; i++) data[len - 1 - i] *= i / nOut;
  }
}

/** Fade the start and end of a rendered take, in place. */
export function applyFades(buffer: AudioBuffer, fadeInSec: number, fadeOutSec: number): void {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  fadeChannels(channels, buffer.sampleRate, fadeInSec, fadeOutSec);
}

/**
 * The export render: the same graph as the live preview (speed, low-shelf
 * bass boost, convolution reverb) rendered offline, whole-take, so the
 * downloaded file is exactly what the preview approved. The fine-tune pass —
 * trim and pitch shift before the graph, fades on the rendered take — is part
 * of the same render, so the file carries exactly the settings the visitor
 * set. Exports are never shorter than one second; a shorter input is padded
 * with silence.
 */
export async function renderSlowed(
  input: AudioBuffer,
  settings: SlowedSettings,
  onProgress?: (fraction: number) => void,
): Promise<AudioBuffer> {
  const speed = clamp(settings.speed, 0.25, 2.5);
  const sampleRate = input.sampleRate;

  // Fine-tune pass on plain channels before the graph: trim, then pitch.
  // Pitch keeps the take's length and trim shortens it; the graph below
  // stays exactly the preview's.
  let work = input;
  const trimStart = Math.max(0, settings.trimStart || 0);
  const trimEnd = Math.max(0, settings.trimEnd || 0);
  if (trimStart > 0.01 || trimEnd > 0.01) work = trimBuffer(work, trimStart, trimEnd);
  const pitch = clamp(settings.pitchSemitones || 0, -12, 12);
  if (Math.abs(pitch) >= 0.01) {
    // The granular pass is the slow part of a render — report it, so the
    // progress bar moves while a long take is prepared.
    work = pitchShiftBuffer(work, pitch, (fraction) => onProgress?.(fraction * 0.9));
  }

  const outDuration = work.duration / speed;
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
  source.buffer = work;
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
  source.start(0);
  const rendered = await ctx.startRendering();
  onProgress?.(1);

  // Fades run last, on the rendered take, so they land exactly at the file's
  // own start and end — the reverb tail included.
  const fadeIn = Math.max(0, settings.fadeIn || 0);
  const fadeOut = Math.max(0, settings.fadeOut || 0);
  if (fadeIn > 0.01 || fadeOut > 0.01) applyFades(rendered, fadeIn, fadeOut);
  return rendered;
}

/** 16-bit PCM WAV encoder (RIFF header + interleaved samples). */
export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));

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
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const s = Math.max(-1, Math.min(1, chData[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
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
