// In-browser audio engine for the Slowed + Reverb studio: decode a local
// file, run a live Web Audio preview graph, render the finished track
// offline in segments (so the progress bar is the real render), and encode
// WAV or MP3 on the visitor's device. Nothing here touches the network.

import type { Mp3Encoder } from "@breezystack/lamejs";

export type SrvValues = { speed: number; pitch: number; reverb: number; bass: number };

export type PresetId =
  | "slowed-reverb"
  | "nightcore"
  | "sped-up"
  | "daycore"
  | "bass-boost"
  | "custom";

export const PRESET_IDS: PresetId[] = [
  "slowed-reverb",
  "nightcore",
  "sped-up",
  "daycore",
  "bass-boost",
  "custom",
];

export const PRESET_VALUES: Record<Exclude<PresetId, "custom">, SrvValues> = {
  "slowed-reverb": { speed: 0.8, pitch: -2, reverb: 40, bass: 3 },
  nightcore: { speed: 1.25, pitch: 3, reverb: 0, bass: 0 },
  "sped-up": { speed: 1.2, pitch: 1, reverb: 0, bass: 0 },
  daycore: { speed: 0.85, pitch: -2, reverb: 25, bass: 0 },
  "bass-boost": { speed: 1.0, pitch: 0, reverb: 0, bass: 8 },
};

export const DEFAULT_PRESET: PresetId = "slowed-reverb";

export const SLIDER_RANGES = {
  speed: { min: 0.5, max: 1.5, step: 0.05 },
  pitch: { min: -6, max: 6, step: 1 },
  reverb: { min: 0, max: 100, step: 5 },
  bass: { min: 0, max: 12, step: 1 },
} as const;

export const FREE_MAX_FILE_BYTES = 50 * 1024 * 1024;
// Pro raises the per-file cap (pricing contract: "Files up to 200 MB").
export const PRO_MAX_FILE_BYTES = 200 * 1024 * 1024;
export function maxFileBytes(pro: boolean): number {
  return pro ? PRO_MAX_FILE_BYTES : FREE_MAX_FILE_BYTES;
}

export type ExportFormat = "mp3-192" | "wav-16" | "wav-24" | "mp3-320";

export function formatSpeed(v: number): string {
  return `${v.toFixed(2)}×`;
}

export function formatPitch(v: number): string {
  return `${v > 0 ? "+" : ""}${Math.round(v)} st`;
}

export function formatReverb(v: number): string {
  return `${Math.round(v)}%`;
}

export function formatBass(v: number): string {
  return `${v > 0 ? "+" : ""}${Math.round(v)} dB`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

type OfflineCtor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;

function offlineContext(channels: number, length: number, sampleRate: number): OfflineAudioContext {
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const Ctor = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Ctor) throw new Error("webaudio-unavailable");
  return new Ctor(channels, Math.max(1, length), sampleRate);
}

let sharedCtx: AudioContext | null = null;

function audioContext(): AudioContext {
  if (!sharedCtx) {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) throw new Error("webaudio-unavailable");
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function detuneSupported(): boolean {
  if (typeof AudioBufferSourceNode === "undefined") return false;
  return "detune" in AudioBufferSourceNode.prototype;
}

// The effective playback rate: with detune support (every modern browser) the
// speed slider is the rate and pitch is a separate detune in cents; without
// it (old Safari), the pitch folds into the rate so preview and export stay
// consistent.
export function effectiveRate(v: SrvValues): number {
  return v.speed * (detuneSupported() ? 1 : Math.pow(2, v.pitch / 12));
}

function makeIR(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(2.2 * rate));
  const ir = ctx.createBuffer(2, len, rate);
  const attack = Math.floor(rate * 0.008);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const decay = Math.pow(1 - i / len, 2.6);
      const gate = i < attack ? i / attack : 1;
      d[i] = (Math.random() * 2 - 1) * decay * gate;
    }
  }
  return ir;
}

let clipCurve: Float32Array<ArrayBuffer> | null = null;

function softClipCurve(): Float32Array<ArrayBuffer> {
  if (clipCurve) return clipCurve;
  const n = 2048;
  const c = new Float32Array(n);
  const k = Math.tanh(1.2);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(1.2 * x) / k;
  }
  clipCurve = c;
  return c;
}

type Chain = {
  input: AudioNode;
  output: AudioNode;
  bass: BiquadFilterNode;
  dry: GainNode;
  wet: GainNode;
  connected: boolean;
};

function buildChain(ctx: BaseAudioContext, v: SrvValues): Chain {
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 120;
  bass.gain.value = v.bass;

  const conv = ctx.createConvolver();
  conv.buffer = makeIR(ctx);

  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const master = ctx.createGain();

  const shaper = ctx.createWaveShaper();
  shaper.curve = softClipCurve();
  shaper.oversample = "2x";

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -6;
  comp.knee.value = 8;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;

  bass.connect(dry);
  dry.connect(master);
  bass.connect(conv);
  conv.connect(wet);
  wet.connect(master);
  master.connect(shaper);
  shaper.connect(comp);

  const mix = v.reverb / 100;
  dry.gain.value = 1 - mix * 0.2;
  wet.gain.value = mix * 0.85;

  return { input: bass, output: comp, bass, dry, wet, connected: false };
}

// Live preview graph: plays the decoded buffer with the current settings,
// updates every parameter without a restart, and reports the playhead in
// output (post-speed) time.
export class LiveGraph {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  private chain: Chain | null = null;
  private values: SrvValues = { ...PRESET_VALUES[DEFAULT_PRESET] };
  private startedAt = 0;
  private playFrom = 0;
  private srcOffset = 0;
  private playing = false;
  onEnded: (() => void) | null = null;

  get isPlaying(): boolean {
    return this.playing;
  }

  setBuffer(buffer: AudioBuffer | null): void {
    this.stopSource();
    this.buffer = buffer;
    this.playing = false;
    this.playFrom = 0;
    this.srcOffset = 0;
  }

  private context(): AudioContext {
    if (!this.ctx) this.ctx = audioContext();
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  play(fromOut: number): void {
    const buffer = this.buffer;
    if (!buffer) return;
    const ctx = this.context();
    if (!this.chain) this.chain = buildChain(ctx, this.values);
    this.applyValues(this.values);
    if (!this.chain.connected) {
      this.chain.output.connect(ctx.destination);
      this.chain.connected = true;
    }
    this.stopSource();
    const dur = this.outputDuration();
    const from = Math.max(0, Math.min(fromOut, Math.max(0, dur - 0.03)));
    const rate = effectiveRate(this.values);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    if (detuneSupported()) src.detune.value = this.values.pitch * 100;
    src.connect(this.chain.input);
    this.playFrom = from;
    this.startedAt = ctx.currentTime;
    this.srcOffset = from * rate;
    src.onended = () => {
      if (this.playing) {
        this.playing = false;
        this.playFrom = 0;
        this.srcOffset = 0;
        this.onEnded?.();
      }
    };
    this.src = src;
    this.playing = true;
    src.start(0, Math.min(this.srcOffset, Math.max(0, buffer.duration - 0.02)));
  }

  pause(): void {
    if (!this.playing) return;
    this.playFrom = this.position();
    this.stopSource();
    this.playing = false;
  }

  position(): number {
    if (this.playing && this.ctx) return this.playFrom + (this.ctx.currentTime - this.startedAt);
    return this.playFrom;
  }

  outputDuration(): number {
    return this.buffer ? this.buffer.duration / effectiveRate(this.values) : 0;
  }

  seek(outPos: number): void {
    const dur = this.outputDuration();
    const p = Math.max(0, Math.min(outPos, Math.max(0, dur - 0.02)));
    if (this.playing) {
      this.play(p);
    } else {
      this.playFrom = p;
      this.srcOffset = p * effectiveRate(this.values);
    }
  }

  setValues(v: SrvValues): void {
    const now = this.ctx?.currentTime ?? 0;
    if (this.playing && this.ctx) {
      const elapsed = now - this.startedAt;
      this.playFrom += elapsed;
      this.srcOffset += elapsed * effectiveRate(this.values);
      this.startedAt = now;
    }
    this.values = { ...v };
    if (this.src) {
      this.src.playbackRate.value = effectiveRate(v);
      if (detuneSupported()) this.src.detune.value = v.pitch * 100;
    }
    if (this.chain) this.applyValues(v);
  }

  private applyValues(v: SrvValues): void {
    if (!this.chain) return;
    this.chain.bass.gain.value = v.bass;
    const mix = v.reverb / 100;
    this.chain.dry.gain.value = 1 - mix * 0.2;
    this.chain.wet.gain.value = mix * 0.85;
  }

  private stopSource(): void {
    if (this.src) {
      this.src.onended = null;
      try {
        this.src.stop();
      } catch {
        // already stopped
      }
      this.src.disconnect();
      this.src = null;
    }
  }
}

// Peak envelope of the source buffer (used to draw the waveform; the bars are
// mapped into output time by waveBarHeights so the strip always shows the
// timeline you hear).
export function computePeaks(buffer: AudioBuffer, buckets: number): Float32Array {
  const out = new Float32Array(buckets);
  const chans: Float32Array[] = [];
  for (let c = 0; c < Math.min(buffer.numberOfChannels, 2); c++) chans.push(buffer.getChannelData(c));
  const per = Math.max(1, Math.floor(buffer.length / buckets));
  const stride = Math.max(1, Math.floor(per / 600));
  for (let i = 0; i < buckets; i++) {
    const s = i * per;
    const e = Math.min(buffer.length, s + per);
    let m = 0;
    for (const ch of chans) {
      for (let j = s; j < e; j += stride) {
        const v = Math.abs(ch[j] || 0);
        if (v > m) m = v;
      }
    }
    out[i] = m;
  }
  return out;
}

export function waveBarHeights(peaks: Float32Array, buffer: AudioBuffer, rate: number, bars: number): number[] {
  const srcDur = buffer.duration;
  const outDur = srcDur / rate;
  const res: number[] = [];
  for (let i = 0; i < bars; i++) {
    const s0 = Math.floor(((i / bars) * outDur * rate) / srcDur * peaks.length);
    const s1 = Math.max(s0 + 1, Math.floor((((i + 1) / bars) * outDur * rate) / srcDur * peaks.length));
    let m = 0;
    for (let j = s0; j < Math.min(s1, peaks.length); j++) m = Math.max(m, peaks[j]);
    res.push(m);
  }
  const mx = Math.max(...res, 0.001);
  return res.map((v) => Math.max(0.08, Math.min(1, v / mx)));
}

export async function decodeAudioFile(file: File): Promise<{ buffer: AudioBuffer; ms: number }> {
  const t0 = performance.now();
  const data = await file.arrayBuffer();
  const ctx = offlineContext(2, 1, 44100);
  const buffer = await ctx.decodeAudioData(data);
  return { buffer, ms: performance.now() - t0 };
}

// ---- Export pipeline -------------------------------------------------------
// The finished track renders in ~30 s offline segments, each with a short
// pre-roll so the reverb tail and filter state carry across segment edges.
// Every segment encodes right after it renders, so memory stays flat and the
// progress bar tracks real work.

export type ExportFormatId = ExportFormat;

export type ExportHooks = {
  onProcess: (frac: number) => void;
  onEncode: (frac: number) => void;
  onSegment: (done: number, total: number) => void;
  aborted: () => boolean;
};

export type ExportOutcome = {
  blob: Blob;
  ext: "mp3" | "wav";
  mime: string;
  bytes: number;
};

const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

function targetRate(src: number, isMp3: boolean): number {
  if (!isMp3) return src > 48000 ? 48000 : src;
  if (MP3_RATES.includes(src)) return src;
  return src > 48000 ? 48000 : 44100;
}

function wavHeader(dataBytes: number, channels: number, rate: number, bits: number): Uint8Array<ArrayBuffer> {
  const blockAlign = channels * (bits / 8);
  const byteRate = rate * blockAlign;
  const b = new Uint8Array(44);
  const dv = new DataView(b.buffer);
  const str = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  dv.setUint32(4, 36 + dataBytes, true);
  str(8, "WAVE");
  str(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, channels, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, byteRate, true);
  dv.setUint16(32, blockAlign, true);
  dv.setUint16(34, bits, true);
  str(36, "data");
  dv.setUint32(40, dataBytes, true);
  return b;
}

function toInt16(f: Float32Array, start: number, len: number): Int16Array {
  const out = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    const v = Math.max(-1, Math.min(1, f[start + i] || 0));
    out[i] = Math.round(v * 32767);
  }
  return out;
}

function concat16(a: Int16Array, b: Int16Array): Int16Array {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const out = new Int16Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

function yieldTick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

export async function exportTrack(
  buffer: AudioBuffer,
  values: SrvValues,
  fmt: ExportFormat,
  hooks: ExportHooks,
): Promise<ExportOutcome> {
  const isMp3 = fmt === "mp3-192" || fmt === "mp3-320";
  const kbps = fmt === "mp3-320" ? 320 : 192;
  const bits = fmt === "wav-24" ? 24 : 16;
  const rate = targetRate(buffer.sampleRate, isMp3);
  const channels = Math.min(2, buffer.numberOfChannels);
  const eff = effectiveRate(values);
  const outDur = buffer.duration / eff;
  const totalFrames = Math.max(1, Math.ceil(outDur * rate));
  const SEG = 30;
  const PRE = 3;
  const segCount = Math.max(1, Math.ceil(outDur / SEG));
  const chunks: BlobPart[] = [];

  if (!isMp3) chunks.push(wavHeader(totalFrames * channels * (bits / 8), channels, rate, bits));

  const lame = isMp3 ? await import("@breezystack/lamejs") : null;
  let encoder: Mp3Encoder | null = null;
  let carryL = new Int16Array(0);
  let carryR: Int16Array | null = null;
  let lastYield = performance.now();
  let procDone = 0;
  let encDone = 0;

  for (let i = 0; i < segCount; i++) {
    if (hooks.aborted()) throw new DOMException("Aborted", "AbortError");

    const segStart = i * SEG;
    const segEnd = Math.min(outDur, segStart + SEG);
    const ctxStart = i === 0 ? 0 : Math.max(0, segStart - PRE);

    const oac = offlineContext(channels, Math.ceil((segEnd - ctxStart) * rate), rate);
    const chain = buildChain(oac, values);
    chain.output.connect(oac.destination);
    const src = oac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = eff;
    if (detuneSupported()) src.detune.value = values.pitch * 100;
    src.connect(chain.input);
    src.start(0, Math.min(ctxStart * eff, Math.max(0, buffer.duration - 0.01)));
    const rendered = await oac.startRendering();

    procDone += 1;
    hooks.onProcess(procDone / segCount);
    hooks.onSegment(procDone, segCount);

    const trim = i === 0 ? 0 : Math.floor((segStart - ctxStart) * rate);
    const frames = Math.min(rendered.length - trim, Math.max(1, Math.ceil((segEnd - segStart) * rate)));

    if (isMp3 && lame) {
      if (!encoder) encoder = new lame.Mp3Encoder(channels, rate, kbps);
      const left = rendered.getChannelData(0);
      const right = channels > 1 ? rendered.getChannelData(1) : null;
      const lAll = concat16(carryL, toInt16(left, trim, frames));
      const rAll = right ? concat16(carryR ?? new Int16Array(0), toInt16(right, trim, frames)) : null;
      carryL = new Int16Array(0);
      carryR = null;
      const BLOCK = 1152;
      const blocks = Math.floor(lAll.length / BLOCK);
      for (let b = 0; b < blocks; b++) {
        if (hooks.aborted()) throw new DOMException("Aborted", "AbortError");
        const off = b * BLOCK;
        const out = encoder.encodeBuffer(lAll.subarray(off, off + BLOCK), rAll ? rAll.subarray(off, off + BLOCK) : undefined);
        if (out.length > 0) chunks.push(new Uint8Array(out as unknown as Uint8Array));
        if (performance.now() - lastYield > 60) {
          await yieldTick();
          lastYield = performance.now();
        }
      }
      const rem = lAll.length - blocks * BLOCK;
      if (rem > 0) {
        carryL = lAll.slice(blocks * BLOCK);
        carryR = rAll ? rAll.slice(blocks * BLOCK) : null;
      }
    } else {
      const bytesPer = bits / 8;
      const data = new Uint8Array(frames * channels * bytesPer);
      const chans: Float32Array[] = [];
      for (let c = 0; c < channels; c++) chans.push(rendered.getChannelData(c));
      let o = 0;
      for (let f = 0; f < frames; f++) {
        for (let c = 0; c < channels; c++) {
          const v = Math.max(-1, Math.min(1, chans[c][trim + f] || 0));
          const s = Math.round(v * (bits === 16 ? 32767 : 8388607));
          data[o++] = s & 0xff;
          data[o++] = (s >> 8) & 0xff;
          if (bits === 24) data[o++] = (s >> 16) & 0xff;
        }
      }
      chunks.push(data);
    }

    encDone += 1;
    hooks.onEncode(encDone / segCount);
  }

  if (encoder) {
    if (carryL.length > 0) {
      const padL = new Int16Array(1152);
      padL.set(carryL);
      let padR: Int16Array | undefined;
      if (carryR) {
        padR = new Int16Array(1152);
        padR.set(carryR);
      }
      const out = encoder.encodeBuffer(padL, padR);
      if (out.length > 0) chunks.push(new Uint8Array(out as unknown as Uint8Array));
    }
    const tail = encoder.flush();
    if (tail.length > 0) chunks.push(new Uint8Array(tail as unknown as Uint8Array));
  }

  const mime = isMp3 ? "audio/mpeg" : "audio/wav";
  const blob = new Blob(chunks, { type: mime });
  return { blob, ext: isMp3 ? "mp3" : "wav", mime, bytes: blob.size };
}
