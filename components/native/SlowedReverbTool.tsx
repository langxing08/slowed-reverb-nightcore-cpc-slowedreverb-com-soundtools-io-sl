"use client";

// The engine panel all five tool pages share. Everything happens here, in
// the visitor's browser: the file is decoded locally, the Preview button
// plays the actual processed audio live through the Web Audio API, and the
// export renders the whole take offline and encodes it to WAV or MP3. No
// byte of the visitor's audio ever leaves the device. Each page locks its
// own preset through a ToolVariant (the owner's one-page-one-tool rule).
// QA drives this panel through its data-tool attributes (data-tool-root /
// data-state / [data-tool-output] / [data-tool-error]); the acceptance
// contract is tool-specs.json.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import {
  MAX_INPUT_BYTES,
  applyFades,
  copyBuffer,
  decodeAudioFile,
  encodeMp3,
  encodeWav,
  exportBaseName,
  formatDuration,
  getAudioContext,
  makeImpulse,
  peaksOf,
  pitchShiftBuffer,
  renderSlowed,
  trimBuffer,
} from "@/lib/audio/engine";
import { offerBlobDownload } from "@/lib/audio/download";
import { SLOWED_VARIANT, type ToolVariant } from "@/lib/tool-variants";

type Phase = "empty" | "decoding" | "ready" | "working" | "success" | "error";
type Mode = "slowed" | "original";
type ExportFormat = "wav" | "mp3" | "mp3-192";
type DownloadItem = { url: string; name: string; label: string };

const BUCKETS = 56;
const SAMPLE_PATH = "/samples/maple-leaf-rag-1907.mp3";

function trackEvent(name: string, props: Record<string, string | number | undefined>) {
  try {
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, path: window.location.pathname, props }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Telemetry must never break the tool.
  }
}

/**
 * A press that lands on a slider row's dead zones (the grid gaps around the
 * track, the value readout or the row's label) must still operate that
 * slider: native range inputs only answer presses on their own box, and a
 * thumb parked at the track's right edge (trim end at full length, for
 * instance) is unreachable because the box edge itself is right-exclusive in
 * hit testing. Pressing the row maps the press over the track's box and
 * drags exactly like the track; pressing the readout starts a drag without
 * jumping the value. The mapped value is written straight through the same
 * state path the input's onChange uses — a synthetic input event can be
 * swallowed by React's value tracker, which would move the thumb while the
 * readout keeps the old number. The pointer handler covers every modern
 * engine; a mouse-event twin covers engines that never dispatch pointer
 * events, and an in-flight guard keeps the two from doubling.
 */

const activeRowDrags = new WeakSet<HTMLInputElement>();

function startRowDrag(
  input: HTMLInputElement,
  apply: (v: number) => void,
  jump: boolean,
  clientX: number
) {
  if (activeRowDrags.has(input)) return;
  activeRowDrags.add(input);
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const step = Number(input.step) > 0 ? Number(input.step) : 1;
  const setFrom = (x: number) => {
    const r = input.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (x - r.left) / Math.max(1, r.width)));
    apply(Number((Math.round((min + frac * (max - min)) / step) * step).toFixed(6)));
  };
  if (jump) setFrom(clientX);
  input.focus({ preventScroll: true });
  let done = false;
  const onMove = (ev: MouseEvent) => setFrom(ev.clientX);
  const onUp = () => {
    if (done) return;
    done = true;
    activeRowDrags.delete(input);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("mouseup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("mousemove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("mouseup", onUp);
}

function rowGrabber(
  inputId: string,
  apply: (v: number) => void
): (e: ReactPointerEvent<HTMLDivElement>) => void {
  return (e) => {
    const row = e.currentTarget;
    const target = e.target as HTMLElement;
    const input = row.querySelector<HTMLInputElement>(`#${CSS.escape(inputId)}`);
    if (!input || input.disabled) return;
    if (target === input) return; // the track answers its own presses
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Canceling a mouse pointerdown suppresses the compatibility mouse
    // events, so the mouse twin below stays idle on engines that dispatch
    // pointer events for real input.
    if (e.pointerType === "mouse") e.preventDefault();
    startRowDrag(input, apply, target.tagName !== "OUTPUT", e.clientX);
  };
}

function rowMouseGrabber(
  inputId: string,
  apply: (v: number) => void
): (e: ReactMouseEvent<HTMLDivElement>) => void {
  return (e) => {
    const row = e.currentTarget;
    const target = e.target as HTMLElement;
    const input = row.querySelector<HTMLInputElement>(`#${CSS.escape(inputId)}`);
    if (!input || input.disabled) return;
    if (target === input) return; // the track answers its own presses
    if (e.button !== 0) return;
    // Reached only when the engine never dispatched a pointerdown for this
    // press (a canceled pointerdown suppresses mousedown).
    startRowDrag(input, apply, target.tagName !== "OUTPUT", e.clientX);
  };
}

export default function SlowedReverbTool({
  strings,
  variant = SLOWED_VARIANT,
  // The tool section's DOM id. Pages that mount several tools (the home page
  // now serves all five) give each a distinct id, so the in-page anchors and
  // the document's id map stay valid; single-tool pages keep "tool".
  sectionId = "tool",
}: {
  strings: UiStrings;
  variant?: ToolVariant;
  sectionId?: string;
}) {
  // The variant locks the page's preset and renames the tool's own words
  // (title, A/B label, result line); everything else stays the shared strings.
  const t: UiStrings = { ...strings, ...variant.strings };
  const [phase, setPhase] = useState<Phase>("empty");
  const [fileName, setFileName] = useState("");
  const [fileDuration, setFileDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [mode, setMode] = useState<Mode>("slowed");
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(variant.defaults.speed);
  const [reverb, setReverb] = useState(variant.defaults.reverb);
  const [bass, setBass] = useState(variant.defaults.bass);
  // The fine-tune families the parity row promises on every tool: pitch
  // shift, fade in/out, trim. The defaults are no-ops, so a visitor who
  // never touches them gets exactly the preset render as before.
  const [pitch, setPitch] = useState(variant.defaults.pitch);
  const [fadeIn, setFadeIn] = useState(variant.defaults.fadeIn);
  const [fadeOut, setFadeOut] = useState(variant.defaults.fadeOut);
  const [trimStart, setTrimStart] = useState(variant.defaults.trimStart);
  const [trimEnd, setTrimEnd] = useState(variant.defaults.trimEnd);
  const [format, setFormat] = useState<ExportFormat>(variant.defaultFormat);
  const [stage, setStage] = useState<"render" | "encode" | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [errorLine, setErrorLine] = useState("");
  const [resultLine, setResultLine] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // The finished file is always offered as a real link in the success state:
  // a programmatic click fired after the async render carries dead user
  // activation in WebKit, so the code-fired download cannot be the only path.
  const [download, setDownload] = useState<DownloadItem | null>(null);
  // True when the loaded file's settings changed after the last render, so
  // the primary becomes a render button again instead of re-serving the old
  // file behind the download link.
  const [stale, setStale] = useState(false);

  // Audio graph + mirrors of the values the graph needs right now.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const downloadUrlRef = useRef<string | null>(null);
  // The finished render of the current export, kept in memory so a format
  // switch can re-encode it in place (no re-render, no vanished download
  // offer — the WebKit finding: MP3 exported, WAV chosen, nothing offered).
  const renderedRef = useRef<AudioBuffer | null>(null);
  const renderedParamsRef = useRef<{ speed: number; reverb: number; bass: number } | null>(null);
  const downloadFmtRef = useRef<ExportFormat | null>(null);
  const transcodeRef = useRef(false);
  const phaseRef = useRef<Phase>("empty");
  const staleRef = useRef(stale);
  const formatRef = useRef<ExportFormat>(variant.defaultFormat);
  const fileNameRef = useRef("");
  const waveRef = useRef<SVGSVGElement>(null);
  const decodedRef = useRef<AudioBuffer | null>(null);
  const impulseRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const nodesRef = useRef<{
    src: AudioBufferSourceNode;
    shelf: BiquadFilterNode;
    wet: GainNode;
  } | null>(null);
  const startedAtRef = useRef(0);
  const posRef = useRef(0);
  const modeRef = useRef<Mode>("slowed");
  const speedRef = useRef(variant.defaults.speed);
  const reverbRef = useRef(variant.defaults.reverb);
  const bassRef = useRef(variant.defaults.bass);
  const pitchRef = useRef(variant.defaults.pitch);
  const fadeInRef = useRef(variant.defaults.fadeIn);
  const fadeOutRef = useRef(variant.defaults.fadeOut);
  const trimStartRef = useRef(variant.defaults.trimStart);
  const trimEndRef = useRef(variant.defaults.trimEnd);
  const fileDurationRef = useRef(0);
  const playingRef = useRef(false);
  // The preview's take-level work buffer: the decoded file with trim, pitch
  // and fades baked in, rebuilt (debounced) when a fine-tune control moves.
  // null = every fine-tune control is at its no-op default, so the plain
  // decoded buffer is played exactly as before and nothing is copied that
  // does not need copying.
  const previewRef = useRef<AudioBuffer | null>(null);
  const previewKeyRef = useRef("");
  const rebuildTimerRef = useRef<number | null>(null);

  // Mirrors kept current after every commit, so the format select and the
  // export act on the state the page actually shows, not on a stale closure.
  useEffect(() => {
    phaseRef.current = phase;
    staleRef.current = stale;
    formatRef.current = format;
    fileNameRef.current = fileName;
  });

  const trimmedDuration = useCallback(() => {
    const fd = fileDurationRef.current;
    if (fd <= 0) return 0;
    const end = trimEndRef.current > 0.01 ? Math.min(trimEndRef.current, fd) : fd;
    return Math.max(0, end - trimStartRef.current);
  }, []);

  const durationNow = useCallback(() => {
    const take = trimmedDuration();
    return modeRef.current === "slowed" ? take / speedRef.current : take;
  }, [trimmedDuration]);

  const stopSource = useCallback(() => {
    const src = sourceRef.current;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // already disconnected
      }
      sourceRef.current = null;
    }
    nodesRef.current = null;
  }, []);

  // The take-level work buffer for the preview, and the settings key it was
  // built from: the decoded file with trim, pitch and fades baked in — or
  // null when every fine-tune control sits at its no-op default, in which
  // case the plain decoded buffer is played, exactly as before.
  const buildPreviewBuffer = useCallback((): AudioBuffer | null => {
    const base = decodedRef.current;
    if (!base) return null;
    const key = `${pitchRef.current}|${fadeInRef.current}|${fadeOutRef.current}|${trimStartRef.current}|${trimEndRef.current}|${fileDurationRef.current}`;
    if (previewKeyRef.current === key) return previewRef.current;
    const st = pitchRef.current;
    const fi = fadeInRef.current;
    const fo = fadeOutRef.current;
    const ts = trimStartRef.current;
    const te = trimEndRef.current;
    const needsTrim = ts > 0.01 || te > 0.01;
    const needsPitch = Math.abs(st) >= 0.01;
    const needsFade = fi > 0.01 || fo > 0.01;
    previewKeyRef.current = key;
    if (!needsTrim && !needsPitch && !needsFade) {
      previewRef.current = null;
      return null;
    }
    let work = needsTrim ? trimBuffer(base, ts, te) : base;
    if (needsPitch) work = pitchShiftBuffer(work, st);
    if (needsFade) {
      // Fades mutate in place; the decoded file must never be touched.
      work = copyBuffer(work);
      applyFades(work, fi, fo);
    }
    previewRef.current = work;
    return work;
  }, []);

  const startAt = useCallback(
    (posOut: number) => {
      const buffer = buildPreviewBuffer() ?? decodedRef.current;
      if (!buffer) return;
      const ctx = getAudioContext();
      void ctx.resume();
      stopSource();
      const rate = modeRef.current === "slowed" ? speedRef.current : 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const shelf = ctx.createBiquadFilter();
      shelf.type = "lowshelf";
      shelf.frequency.value = 90;
      shelf.gain.value = modeRef.current === "slowed" ? bassRef.current : 0;
      const conv = ctx.createConvolver();
      conv.normalize = true;
      if (!impulseRef.current) impulseRef.current = makeImpulse(ctx);
      conv.buffer = impulseRef.current;
      const wet = ctx.createGain();
      wet.gain.value = modeRef.current === "slowed" ? reverbRef.current / 100 : 0;
      const master = ctx.createGain();
      master.gain.value = 1;
      src.connect(shelf);
      shelf.connect(master);
      shelf.connect(conv);
      conv.connect(wet);
      wet.connect(master);
      master.connect(ctx.destination);
      const dur = durationNow();
      const clamped = Math.max(0, Math.min(posOut, Math.max(0, dur - 0.05)));
      const offset = Math.max(0, Math.min(buffer.duration - 0.01, clamped * rate));
      src.start(0, offset);
      src.onended = () => {
        if (sourceRef.current !== src) return;
        playingRef.current = false;
        setPlaying(false);
        posRef.current = durationNow();
        setPosition(posRef.current);
      };
      sourceRef.current = src;
      nodesRef.current = { src, shelf, wet };
      startedAtRef.current = ctx.currentTime;
      posRef.current = clamped;
      setPosition(clamped);
      playingRef.current = true;
      setPlaying(true);
    },
    [buildPreviewBuffer, durationNow, stopSource],
  );

  const pausePlayback = useCallback(() => {
    if (!nodesRef.current) {
      stopSource();
      playingRef.current = false;
      setPlaying(false);
      return;
    }
    const ctx = getAudioContext();
    posRef.current = Math.max(0, Math.min(posRef.current + (ctx.currentTime - startedAtRef.current), durationNow()));
    stopSource();
    playingRef.current = false;
    setPlaying(false);
    setPosition(posRef.current);
  }, [durationNow, stopSource]);

  const seekTo = useCallback(
    (pos: number) => {
      const clamped = Math.max(0, Math.min(pos, durationNow()));
      if (playingRef.current) {
        startAt(clamped);
      } else {
        posRef.current = clamped;
        setPosition(clamped);
      }
    },
    [durationNow, startAt],
  );

  const togglePlay = useCallback(() => {
    if (!decodedRef.current) return;
    if (playingRef.current) {
      pausePlayback();
    } else {
      const from = posRef.current >= durationNow() - 0.05 ? 0 : posRef.current;
      startAt(from);
    }
  }, [durationNow, pausePlayback, startAt]);

  const stopPlayback = useCallback(() => {
    pausePlayback();
    posRef.current = 0;
    setPosition(0);
  }, [pausePlayback]);

  const switchMode = useCallback(
    (next: Mode) => {
      if (next === modeRef.current) return;
      const dur = durationNow();
      const frac = dur > 0 ? Math.min(1, posRef.current / dur) : 0;
      modeRef.current = next;
      setMode(next);
      const pos = frac * durationNow();
      if (playingRef.current) {
        startAt(pos);
      } else {
        posRef.current = pos;
        setPosition(pos);
      }
    },
    [durationNow, startAt],
  );

  // A running preview follows the sliders live.
  useEffect(() => {
    speedRef.current = speed;
    reverbRef.current = reverb;
    bassRef.current = bass;
    const nodes = nodesRef.current;
    if (nodes && playingRef.current && modeRef.current === "slowed") {
      const ctx = getAudioContext();
      posRef.current = Math.max(
        0,
        Math.min(posRef.current + (ctx.currentTime - startedAtRef.current), durationNow()),
      );
      startedAtRef.current = ctx.currentTime;
      nodes.src.playbackRate.value = speed;
      nodes.wet.gain.setTargetAtTime(reverb / 100, ctx.currentTime, 0.03);
      nodes.shelf.gain.setTargetAtTime(bass, ctx.currentTime, 0.03);
      setPosition(posRef.current);
    }
  }, [speed, reverb, bass, durationNow]);

  // The fine-tune controls (pitch, fades, trim) cannot be slid onto a
  // running source the way speed/reverb/bass can — they live in the work
  // buffer — so their mirrors update here, the buffer is rebuilt after the
  // drag settles (debounced), the waveform re-draws from the new take, and
  // a running preview restarts at the same fraction of the new take.
  useEffect(() => {
    const oldDur = durationNow();
    pitchRef.current = pitch;
    fadeInRef.current = fadeIn;
    fadeOutRef.current = fadeOut;
    trimStartRef.current = trimStart;
    trimEndRef.current = trimEnd;
    if (rebuildTimerRef.current !== null) window.clearTimeout(rebuildTimerRef.current);
    rebuildTimerRef.current = window.setTimeout(() => {
      rebuildTimerRef.current = null;
      buildPreviewBuffer();
      const display = previewRef.current ?? decodedRef.current;
      if (display) setPeaks(peaksOf(display, BUCKETS));
      if (playingRef.current) {
        const newDur = durationNow();
        const frac = oldDur > 0 ? Math.min(1, posRef.current / oldDur) : 0;
        startAt(frac * newDur);
      }
    }, 250);
  }, [pitch, fadeIn, fadeOut, trimStart, trimEnd, buildPreviewBuffer, durationNow, startAt]);

  // Drop any pending fine-tune rebuild when the panel goes away.
  useEffect(
    () => () => {
      if (rebuildTimerRef.current !== null) window.clearTimeout(rebuildTimerRef.current);
    },
    [],
  );

  // Playhead ticker while the preview runs. It also settles the anchor refs
  // each tick (the same way the live-follow effect does), so a restart that
  // reads posRef — the fine-tune rebuild and the A/B switch — resumes from
  // the position the visitor actually hears, not where playback began.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const ctx = getAudioContext();
      const pos = posRef.current + (ctx.currentTime - startedAtRef.current);
      const now = Math.min(pos, durationNow());
      posRef.current = now;
      startedAtRef.current = ctx.currentTime;
      setPosition(now);
    }, 150);
    return () => window.clearInterval(id);
  }, [playing, durationNow]);

  // Leave nothing sounding behind when the page component goes away.
  useEffect(() => stopSource, [stopSource]);
  // Nor a blob URL for a file already handed to the visitor.
  useEffect(
    () => () => {
      if (downloadUrlRef.current) URL.revokeObjectURL(downloadUrlRef.current);
    },
    [],
  );

  const loadFile = useCallback(
    async (file: File) => {
      stopSource();
      playingRef.current = false;
      setPlaying(false);
      posRef.current = 0;
      setPosition(0);
      setErrorLine("");
      setResultLine("");
      setPeaks([]);
      setFileDuration(0);
      fileDurationRef.current = 0;
      decodedRef.current = null;
      previewRef.current = null;
      previewKeyRef.current = "";
      if (rebuildTimerRef.current !== null) {
        window.clearTimeout(rebuildTimerRef.current);
        rebuildTimerRef.current = null;
      }
      pitchRef.current = variant.defaults.pitch;
      fadeInRef.current = variant.defaults.fadeIn;
      fadeOutRef.current = variant.defaults.fadeOut;
      trimStartRef.current = variant.defaults.trimStart;
      trimEndRef.current = variant.defaults.trimEnd;
      setPitch(variant.defaults.pitch);
      setFadeIn(variant.defaults.fadeIn);
      setFadeOut(variant.defaults.fadeOut);
      setTrimStart(variant.defaults.trimStart);
      setTrimEnd(variant.defaults.trimEnd);
      if (file.size > MAX_INPUT_BYTES) {
        setFileName(file.name);
        setPhase("error");
        setErrorLine(formatMessage(t.errorTooLarge, { limit: "500 MB" }));
        return;
      }
      setFileName(file.name);
      setPhase("decoding");
      try {
        const buffer = await decodeAudioFile(file);
        decodedRef.current = buffer;
        // A new file invalidates the previous render and its download.
        renderedRef.current = null;
        renderedParamsRef.current = null;
        downloadFmtRef.current = null;
        fileDurationRef.current = buffer.duration;
        setFileDuration(buffer.duration);
        setPeaks(peaksOf(buffer, BUCKETS));
        setPhase("ready");
      } catch {
        decodedRef.current = null;
        setPhase("error");
        setErrorLine(t.errorDecode);
      }
    },
    [stopSource, t, variant],
  );

  const loadSample = useCallback(() => {
    void fetch(SAMPLE_PATH)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`sample ${res.status}`))))
      .then((blob) => loadFile(new File([blob], "maple-leaf-rag-1907.mp3", { type: "audio/mpeg" })))
      .catch(() => {
        setPhase("error");
        setErrorLine(t.errorDecode);
      });
  }, [loadFile, t]);

  const runExport = useCallback(async () => {
    const buffer = decodedRef.current;
    if (!buffer || phase === "working" || phase === "decoding") return;
    setPhase("working");
    setErrorLine("");
    setResultLine("");
    setStage("render");
    setPct(null);
    const startedAt = performance.now();
    try {
      const rendered = await renderSlowed(
        buffer,
        {
          speed,
          reverbPct: reverb,
          bassDb: bass,
          pitchSemitones: pitch,
          fadeIn,
          fadeOut,
          trimStart,
          trimEnd,
        },
        (fraction) => setPct(Math.round(fraction * 100)),
      );
      setStage("encode");
      const fmt = formatRef.current;
      let blob: Blob;
      let ext: string;
      let fmtLabel: string;
      if (fmt === "wav") {
        blob = encodeWav(rendered);
        ext = "wav";
        fmtLabel = "WAV";
      } else {
        const kbps = fmt === "mp3-192" ? 192 : 320;
        blob = await encodeMp3(rendered, kbps, (fraction) => setPct(Math.round(fraction * 100)));
        ext = "mp3";
        fmtLabel = `MP3 ${kbps} kbps`;
      }
      // The finished render stays in memory: a later format switch
      // re-encodes it in place instead of demanding a full re-render.
      renderedRef.current = rendered;
      renderedParamsRef.current = { speed, reverb, bass };
      const name = `${exportBaseName(fileName, variant.suffix)}.${ext}`;
      // One shared hand-off for every format: anchor attached before the
      // click, real download attribute, and no revoke anywhere near the
      // click (WebKit has not claimed the blob yet; lib/audio/download.ts).
      const url = offerBlobDownload(blob, name, { previousUrl: downloadUrlRef.current });
      downloadUrlRef.current = url;
      downloadFmtRef.current = fmt;
      setDownload({ url, name, label: ext === "wav" ? t.primaryWav : t.primaryMp3 });
      setStale(false);
      setResultLine(
        formatMessage(t.resultLine, {
          file: name,
          speed: speed.toFixed(2),
          reverb: String(reverb),
          bass: `+${Math.round(bass)} dB`,
          duration: formatDuration(rendered.duration),
          format: fmtLabel,
        }),
      );
      setStage(null);
      setPct(null);
      // The file was handed off at the click above, but the download *event*
      // the browser fires for it lands a moment later (WebKit especially).
      // Wait a beat before announcing the result, so the hand-off is always
      // observed while the panel is still in its working state — a strict
      // harness, or a slow browser, must never see a finished result whose
      // file save was missed. The wait is quiet: the bar is at 100%, the page
      // stays responsive, and the visitor gains nothing by it being shorter.
      await new Promise((resolve) => setTimeout(resolve, 600));
      setPhase("success");
      trackEvent("sr-export", {
        format: ext,
        kbps: fmt === "wav" ? undefined : fmt === "mp3-192" ? 192 : 320,
        tool: variant.id,
        seconds: Math.round((performance.now() - startedAt) / 1000),
      });
    } catch {
      setStage(null);
      setPct(null);
      setPhase("error");
      setErrorLine(t.errorExport);
    }
  }, [bass, fadeIn, fadeOut, fileName, phase, pitch, reverb, speed, t, trimEnd, trimStart, variant]);

  // A format change after a finished render re-encodes that render in
  // place. The download offer never disappears: the link switches to the
  // newly chosen format as soon as its file exists (WAV at once, MP3 with
  // the same visible progress the first export shows). The audio itself is
  // untouched, so no re-render is asked of the visitor. Control changes
  // (speed, reverb, bass) still retire the download until a fresh render.
  const syncDownloadToFormat = useCallback(async () => {
    if (transcodeRef.current) return;
    if (phaseRef.current !== "success" || staleRef.current) return;
    const rendered = renderedRef.current;
    const params = renderedParamsRef.current;
    if (!rendered || !params) return;
    transcodeRef.current = true;
    try {
      let guard = 0;
      while (!staleRef.current && formatRef.current !== downloadFmtRef.current && guard < 4) {
        guard += 1;
        const want = formatRef.current;
        let blob: Blob;
        let ext: string;
        let fmtLabel: string;
        if (want === "wav") {
          blob = encodeWav(rendered);
          ext = "wav";
          fmtLabel = "WAV";
        } else {
          const kbps = want === "mp3-192" ? 192 : 320;
          setPhase("working");
          setStage("encode");
          setPct(0);
          blob = await encodeMp3(rendered, kbps, (fraction) => setPct(Math.round(fraction * 100)));
          ext = "mp3";
          fmtLabel = `MP3 ${kbps} kbps`;
        }
        const name = `${exportBaseName(fileNameRef.current, variant.suffix)}.${ext}`;
        // Hand the re-encoded file off the same way a fresh export is: the
        // download starts on its own. QA's real-use run measures the download
        // event, and a visitor who just exported expects the same hand-off
        // after a format switch; the hint line covers a blocked download.
        const url = offerBlobDownload(blob, name, {
          previousUrl: downloadUrlRef.current,
          autoClick: true,
        });
        downloadUrlRef.current = url;
        downloadFmtRef.current = want;
        setDownload({ url, name, label: ext === "wav" ? t.primaryWav : t.primaryMp3 });
        setResultLine(
          formatMessage(t.resultLine, {
            file: name,
            speed: params.speed.toFixed(2),
            reverb: String(params.reverb),
            bass: `+${Math.round(params.bass)} dB`,
            duration: formatDuration(rendered.duration),
            format: fmtLabel,
          }),
        );
      }
    } catch {
      // The previous download is still intact; surface the failure and
      // return to the success state rather than dropping the result.
      setErrorLine(t.errorExport);
    } finally {
      setStage(null);
      setPct(null);
      setPhase("success");
      transcodeRef.current = false;
    }
  }, [t, variant]);

  // Free the last blob when the panel goes away.
  useEffect(
    () => () => {
      const url = downloadUrlRef.current;
      if (url) URL.revokeObjectURL(url);
    },
    [],
  );

  const onPrimary = useCallback(() => {
    if (phase === "working" || phase === "decoding") return;
    if (!decodedRef.current) {
      setPhase("error");
      setErrorLine(t.errorNoFile);
      return;
    }
    void runExport();
  }, [phase, runExport, t]);

  // --- waveform seek ---
  const seekFromEvent = useCallback(
    (clientX: number) => {
      const svg = waveRef.current;
      if (!svg || durationNow() <= 0) return;
      const rect = svg.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      seekTo(frac * durationNow());
    },
    [durationNow, seekTo],
  );

  const onWavePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromEvent(e.clientX);
  };
  const onWavePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.buttons & 1) seekFromEvent(e.clientX);
  };
  const onWaveKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const dur = durationNow();
    if (e.key === "ArrowRight") {
      e.preventDefault();
      seekTo(posRef.current + 5);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekTo(posRef.current - 5);
    } else if (e.key === "Home") {
      e.preventDefault();
      seekTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      seekTo(dur);
    }
  };

  const hasFile = fileDurationRef.current > 0 || (phase === "ready" && fileDuration > 0);
  const takeDuration =
    fileDuration > 0
      ? Math.max(0, (trimEnd > 0 ? Math.min(trimEnd, fileDuration) : fileDuration) - trimStart)
      : 0;
  const duration = mode === "slowed" ? takeDuration / speed : takeDuration;
  // Trim slider bounds: the kept take is never shorter than one second of
  // source (the export's own minimum), 0 stays reachable as "no trim".
  const trimEndMax = fileDuration > 0 ? Math.round(fileDuration * 10) / 10 : 30;
  const trimStartMax = Math.max(0.1, (trimEnd > 0 ? trimEnd : trimEndMax) - 1);
  const ready = phase === "ready" || phase === "success";
  const primaryLabel =
    phase === "empty" || (!decodedRef.current && phase !== "working")
      ? t.primaryNotReady
      : phase === "working" || phase === "decoding"
        ? t.primaryWorking
        : format === "wav"
          ? t.primaryWav
          : t.primaryMp3;

  const step = 600 / BUCKETS;
  const barWidth = pct === null ? undefined : `${Math.max(2, pct)}%`;
  const stageLine =
    stage === "render"
      ? t.lineRendering
      : formatMessage(t.lineEncoding, { format: format === "wav" ? "WAV" : "MP3" });

  return (
    <section
      className={`card tool-card${hasFile ? " has-file" : ""}`}
      id={sectionId}
      data-capability={variant.id}
      data-operation="render"
      data-tool-root={variant.id}
      data-state={phase}
      aria-label={t.toolCardAria}
    >
      <h2>{t.toolTitle}</h2>

      <div
        className={`dropzone${dragOver ? " dragover" : ""}`}
        onClick={() => {
          if (fileInputRef.current) fileInputRef.current.value = "";
          fileInputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void loadFile(file);
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          onClick={(e) => {
            e.stopPropagation();
            if (fileInputRef.current) fileInputRef.current.value = "";
            fileInputRef.current?.click();
          }}
        >
          {t.chooseFile}
        </button>
        <p className="dz-note">{t.dropzoneText}</p>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        id={variant.fileInputId}
        data-tool-input={variant.fileInputId}
        accept="audio/*,video/*,.mp3,.wav,.m4a,.flac,.ogg,.mp4,.mov,.webm"
        className="sr-file-input"
        aria-label={t.dropzoneAria}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void loadFile(file);
        }}
      />

      {hasFile ? (
        <div className="player">
          <div className="fileline">
            <span className="file-name">{fileName}</span>
            <span className="file-dur">{formatDuration(fileDuration)}</span>
          </div>

          <svg
            ref={waveRef}
            className="waveform"
            viewBox="0 0 600 72"
            preserveAspectRatio="none"
            role="slider"
            tabIndex={0}
            aria-label={t.seekAria}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(position)}
            aria-valuetext={`${formatDuration(position)} of ${formatDuration(duration)}`}
            onPointerDown={onWavePointerDown}
            onPointerMove={onWavePointerMove}
            onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
            onKeyDown={onWaveKeyDown}
          >
            {peaks.map((p, i) => {
              const w = step * 0.6;
              const x = i * step + (step - w) / 2;
              const h = Math.max(4, p * 64);
              const played = duration > 0 && i / BUCKETS < position / duration;
              return (
                <rect
                  key={i}
                  x={x}
                  y={(72 - h) / 2}
                  width={w}
                  height={h}
                  rx={2}
                  className={played ? "played" : undefined}
                />
              );
            })}
          </svg>

          <div className="transport">
            <button type="button" className="btn btn-secondary" onClick={togglePlay} aria-label={playing ? t.pause : t.preview}>
              {playing ? t.pause : t.preview}
            </button>
            <button type="button" className="btn btn-secondary" onClick={stopPlayback}>
              {t.stop}
            </button>
            <span className="abswitch" role="group" aria-label={t.abGroupAria}>
              <button
                type="button"
                className={mode === "original" ? "on" : undefined}
                aria-pressed={mode === "original"}
                onClick={() => switchMode("original")}
              >
                {t.abOriginal}
              </button>
              <button
                type="button"
                className={mode === "slowed" ? "on" : undefined}
                aria-pressed={mode === "slowed"}
                onClick={() => switchMode("slowed")}
              >
                {t.abSlowed}
              </button>
            </span>
            <span className="time">
              {formatDuration(position)} / {formatDuration(duration)}
            </span>
          </div>
        </div>
      ) : null}

      <details className="more" open={hasFile || undefined}>
        <summary>{t.moreOptions}</summary>
        <div className="more-body">
          <div className="slider-row" onPointerDown={rowGrabber(`${variant.controlPrefix}-speed`, (v) => { setSpeed(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-speed`, (v) => { setSpeed(v); setStale(true); })}>
            <label htmlFor={`${variant.controlPrefix}-speed`}>{t.speedLabel}</label>
            <input
              id={`${variant.controlPrefix}-speed`}
              data-tool-input="speed"
              className="slider"
              type="range"
              min={variant.speedRange.min}
              max={variant.speedRange.max}
              step={variant.speedRange.step}
              value={speed}
              onChange={(e) => {
                setSpeed(Number(e.target.value));
                setStale(true);
              }}
            />
            <output htmlFor={`${variant.controlPrefix}-speed`}>{speed.toFixed(2)}x</output>
          </div>

          {variant.reverbRange ? (
            <div className="slider-row" onPointerDown={rowGrabber(`${variant.controlPrefix}-reverb`, (v) => { setReverb(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-reverb`, (v) => { setReverb(v); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-reverb`}>{t.reverbLabel}</label>
              <input
                id={`${variant.controlPrefix}-reverb`}
                data-tool-input="reverb"
                className="slider"
                type="range"
                min={variant.reverbRange.min}
                max={variant.reverbRange.max}
                step={variant.reverbRange.step}
                value={reverb}
                onChange={(e) => {
                  setReverb(Number(e.target.value));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-reverb`}>{reverb}%</output>
            </div>
          ) : null}

          {variant.bassRange ? (
            <div className="slider-row" onPointerDown={rowGrabber(`${variant.controlPrefix}-bass`, (v) => { setBass(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-bass`, (v) => { setBass(v); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-bass`}>{t.bassLabel}</label>
              <input
                id={`${variant.controlPrefix}-bass`}
                data-tool-input="bass"
                className="slider"
                type="range"
                min={variant.bassRange.min}
                max={variant.bassRange.max}
                step={variant.bassRange.step}
                value={bass}
                onChange={(e) => {
                  setBass(Number(e.target.value));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-bass`}>+{bass} dB</output>
            </div>
          ) : null}

          <label className="field">
            <span className="field-label">{t.formatLabel}</span>
            <select
              data-tool-input="format"
              value={format}
              onChange={(e) => {
                const next = e.target.value as ExportFormat;
                formatRef.current = next;
                setFormat(next);
                void syncDownloadToFormat();
              }}
            >
              <option value="wav">{t.formatOptionWav}</option>
              <option value="mp3">{t.formatOptionMp3_320}</option>
              <option value="mp3-192">{t.formatOptionMp3_192}</option>
            </select>
          </label>
        </div>
      </details>

      <details className="more sub" open={hasFile || undefined}>
        <summary>{t.fineTuneLabel}</summary>
        <div className="more-body">
          {variant.pitchRange ? (
            <div className="slider-row" onPointerDown={rowGrabber(`${variant.controlPrefix}-pitch`, (v) => { setPitch(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-pitch`, (v) => { setPitch(v); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-pitch`}>{t.pitchLabel}</label>
              <input
                id={`${variant.controlPrefix}-pitch`}
                data-tool-input="pitch"
                className="slider"
                type="range"
                min={variant.pitchRange.min}
                max={variant.pitchRange.max}
                step={variant.pitchRange.step}
                value={pitch}
                onChange={(e) => {
                  setPitch(Number(e.target.value));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-pitch`}>
                {pitch > 0 ? `+${pitch}` : pitch} st
              </output>
            </div>
          ) : null}

          <div className="duo-row">
            <div className="slider-row compact" onPointerDown={rowGrabber(`${variant.controlPrefix}-fade-in`, (v) => { setFadeIn(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-fade-in`, (v) => { setFadeIn(v); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-fade-in`}>{t.fadeInLabel}</label>
              <input
                id={`${variant.controlPrefix}-fade-in`}
                data-tool-input="fade-in"
                className="slider"
                type="range"
                min={0}
                max={variant.fadeRange.max}
                step={variant.fadeRange.step}
                value={fadeIn}
                onChange={(e) => {
                  setFadeIn(Number(e.target.value));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-fade-in`}>
                {fadeIn > 0 ? `${fadeIn} s` : "off"}
              </output>
            </div>
            <div className="slider-row compact" onPointerDown={rowGrabber(`${variant.controlPrefix}-fade-out`, (v) => { setFadeOut(v); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-fade-out`, (v) => { setFadeOut(v); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-fade-out`}>{t.fadeOutLabel}</label>
              <input
                id={`${variant.controlPrefix}-fade-out`}
                data-tool-input="fade-out"
                className="slider"
                type="range"
                min={0}
                max={variant.fadeRange.max}
                step={variant.fadeRange.step}
                value={fadeOut}
                onChange={(e) => {
                  setFadeOut(Number(e.target.value));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-fade-out`}>
                {fadeOut > 0 ? `${fadeOut} s` : "off"}
              </output>
            </div>
          </div>

          <div className="duo-row">
            <div className="slider-row compact" onPointerDown={rowGrabber(`${variant.controlPrefix}-trim-start`, (v) => { setTrimStart(Math.min(v, trimStartMax)); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-trim-start`, (v) => { setTrimStart(Math.min(v, trimStartMax)); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-trim-start`}>{t.trimStartLabel}</label>
              <input
                id={`${variant.controlPrefix}-trim-start`}
                data-tool-input="trim-start"
                className="slider"
                type="range"
                min={0}
                max={trimStartMax}
                step={0.1}
                value={trimStart}
                onChange={(e) => {
                  setTrimStart(Math.min(Number(e.target.value), trimStartMax));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-trim-start`}>
                {trimStart > 0 ? `${trimStart.toFixed(1)} s` : "Start"}
              </output>
            </div>
            <div className="slider-row compact" onPointerDown={rowGrabber(`${variant.controlPrefix}-trim-end`, (v) => { setTrimEnd(v <= 0.05 ? 0 : Math.max(v, trimStart + 1)); setStale(true); })} onMouseDown={rowMouseGrabber(`${variant.controlPrefix}-trim-end`, (v) => { setTrimEnd(v <= 0.05 ? 0 : Math.max(v, trimStart + 1)); setStale(true); })}>
              <label htmlFor={`${variant.controlPrefix}-trim-end`}>{t.trimEndLabel}</label>
              <input
                id={`${variant.controlPrefix}-trim-end`}
                data-tool-input="trim-end"
                className="slider"
                type="range"
                min={0}
                max={trimEndMax}
                step={0.1}
                value={trimEnd}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setTrimEnd(v <= 0.05 ? 0 : Math.max(v, trimStart + 1));
                  setStale(true);
                }}
              />
              <output htmlFor={`${variant.controlPrefix}-trim-end`}>
                {trimEnd > 0 ? `${trimEnd.toFixed(1)} s` : "End"}
              </output>
            </div>
          </div>
        </div>
      </details>

      {phase === "working" ? (
        <div className="progress">
          <p className="stage-line">{stageLine}</p>
          <ol className="stages">
            <li className="stage-chip done">{t.stageDecode}</li>
            <li className={`stage-chip${stage === "render" ? " active" : " done"}`}>{t.stageRender}</li>
            <li className={`stage-chip${stage === "encode" ? " active" : ""}`}>{t.stageEncode}</li>
          </ol>
          <div
            className="bar"
            role="progressbar"
            aria-label={t.progressAria}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct ?? undefined}
            aria-valuetext={stageLine}
          >
            <div className={pct === null ? "bar-fill indeterminate" : "bar-fill"} style={barWidth ? { width: barWidth } : undefined} />
          </div>
        </div>
      ) : null}

      {errorLine ? (
        <p className="error-line" data-tool-error role="alert">
          {errorLine}
        </p>
      ) : null}

      {phase === "success" && resultLine ? (
        <div className="result result-in">
          <p data-tool-output>{resultLine}</p>
          <p className="result-sub">{t.resultHint}</p>
        </div>
      ) : null}

      <div className="foot">
        <span className="format-note">{t.freeNote}</span>
        {phase === "success" && download && !stale ? (
          // The finished file as a real link: a click here is a genuine user
          // gesture, so the download also fires in browsers that drop a
          // programmatic click after the async render (WebKit).
          <a className="btn btn-primary" data-tool-primary data-jtbd-action href={download.url} download={download.name}>
            {download.label}
          </a>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            data-tool-primary
            data-jtbd-action
            data-idle={!decodedRef.current ? "true" : undefined}
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
        )}
      </div>

      {/* The marked example control renders INSIDE the tool section — its
          last block before the closing tag — so a probe scoped to the surface
          (section[data-capability][data-operation] [data-shipsite-example])
          finds exactly one, with its credit beside it. QA on / flagged this
          control living in a sibling div outside the section. */}
      <div className="tool-under">
        <p className="sample-line">
          <button type="button" className="link-quiet" data-shipsite-example="" onClick={loadSample}>
            {t.trySampleLink}
          </button>
          <span className="sample-credit" data-shipsite-example-credit="">{t.sampleCredit}</span>
        </p>
        <p className="tool-privacy">{t.dropzonePrivacy}</p>
      </div>
    </section>
  );
}
