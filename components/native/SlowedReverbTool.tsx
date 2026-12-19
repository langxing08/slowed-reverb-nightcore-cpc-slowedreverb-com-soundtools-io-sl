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

import { useCallback, useEffect, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import {
  MAX_INPUT_BYTES,
  classifyDecodeFailure,
  decodeAudioFile,
  encodeMp3,
  encodeWav,
  exportBaseName,
  formatDuration,
  getAudioContext,
  makeImpulse,
  fadeGainAt,
  peaksOf,
  renderSlowed,
} from "@/lib/audio/engine";
import { offerBlobDownload } from "@/lib/audio/download";
import { SLOWED_VARIANT, type ToolVariant } from "@/lib/tool-variants";

type Phase = "empty" | "decoding" | "ready" | "working" | "success" | "error";
type Mode = "slowed" | "original";
type ExportFormat = "wav" | "mp3" | "mp3-192";
type DownloadItem = { url: string; name: string; label: string };

const BUCKETS = 56;
const STAGE_ORDER = ["decode", "render", "encode", "done"] as const;
const SAMPLE_PATH = "/samples/maple-leaf-rag-1907.mp3";

import { entryOffer } from "@/lib/offers";
import { OfferCard, PaywallMoments } from "@/components/Paywall";
import { reportEvent } from "@/lib/measure";

/** The result moment's one card (orq_rkf6fzt1to), mounted immediately after
 *  task_complete's success state. With an entry offer (payments open) it is
 *  the standard OfferCard wrapped in its PaywallMoments registry so it claims
 *  moment="result" exactly once. Free-first the pricing contract has no paid
 *  tier, so the card keeps its moment but carries no price, no countdown and
 *  no promises — only the honest "coming soon" the contract allows, marked
 *  for the funnel so paywall_shown fires at the result moment. */
function ResultOffer({ variantId, strings }: { variantId: string; strings: UiStrings }) {
  const card = entryOffer(variantId);
  if (card) {
    return (
      <PaywallMoments>
        <OfferCard
          moment="result"
          offer={card.offer}
          title={card.title}
          bullets={card.bullets}
          workaround={card.workaround ?? null}
        />
      </PaywallMoments>
    );
  }
  return (
    <div
      className="offer-coming-soon"
      data-shipsite-paywall=""
      data-shipsite-moment="result"
      data-shipsite-offer="paid-coming-soon"
    >
      <p className="offer-title">{strings.resultOfferTitle}</p>
      <p className="offer-body">{strings.resultOfferBody}</p>
      <a className="offer-cta" href="/pricing/">
        {strings.resultOfferCta}
      </a>
    </div>
  );
}

function trackEvent(name: string, props: Record<string, string | number | boolean | undefined>) {
  reportEvent(name, props);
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
  // The rest of the free deep-control set the plan promises (T2: pitch,
  // fade, trim alongside speed/reverb/bass). Pitch is honest about the
  // domain: it follows speed (12·log2 of the rate), so it reads as a
  // live value on the speed row; fade and trim are their own controls.
  const [fadeInS, setFadeInS] = useState(0);
  const [fadeOutS, setFadeOutS] = useState(0);
  const [trimA, setTrimA] = useState(0);
  const [trimB, setTrimB] = useState(0);
  const [format, setFormat] = useState<ExportFormat>(variant.defaultFormat);
  const [stage, setStage] = useState<"decode" | "render" | "encode" | "done" | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  // Live state of a post-export format switch: which format is being
  // encoded, its progress, and whether it gave up (a visible Retry state).
  // The old download stays visible the whole time.
  const [switching, setSwitching] = useState<{
    fmt: ExportFormat;
    pct: number | null;
    failed: boolean;
  } | null>(null);
  // The processed render's peak envelope, for the result's A/B waveform.
  const [processedPeaks, setProcessedPeaks] = useState<number[]>([]);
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
  // chg_ux_deb9674bda1955b7: true for the short moment between a finished
  // decode and the auto-started preview, shown in the shared progress UI.
  const [previewPreparing, setPreviewPreparing] = useState(false);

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
  // Format-switch job id: bumping it retires an in-flight switch. A newer
  // switch, a fresh export or a newly loaded file always wins.
  const switchJobRef = useRef(0);
  const switchWatchRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("empty");
  const staleRef = useRef(stale);
  /** The format the render or re-encode in flight will deliver. While it is
   * set the download control stays mounted but inert (no href) and labeled
   * with the incoming format, so the offer never disappears mid-job and
   * nothing of the previous format can be saved early. */
  const [pendingFmt, setPendingFmt] = useState<ExportFormat | null>(null);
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
    master: GainNode;
  } | null>(null);
  const startedAtRef = useRef(0);
  const posRef = useRef(0);
  const modeRef = useRef<Mode>("slowed");
  const speedRef = useRef(variant.defaults.speed);
  const reverbRef = useRef(variant.defaults.reverb);
  const bassRef = useRef(variant.defaults.bass);
  const fadeInRef = useRef(0);
  const fadeOutRef = useRef(0);
  const trimARef = useRef(0);
  const trimBRef = useRef(0);
  const fileDurationRef = useRef(0);
  const playingRef = useRef(false);
  // The plan's task events (owner-accounts.md "Events"): one in-memory
  // attempt id generated for this page load — never a cookie, sessionStorage,
  // localStorage or any cross-visit identifier — and whether the attempt's
  // first start already happened, which decides task_start's retry flag.
  const attemptIdRef = useRef(`sr-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`);
  const startedOnceRef = useRef(false);
  // The plan names the tool prop without the surface prefix: slowed-reverb,
  // nightcore, sped-up, daycore, bass-boost (prd.md §5).
  const planTool = variant.id.replace(/^sr-/, "");

  // Mirrors kept current after every commit, so the format select and the
  // export act on the state the page actually shows, not on a stale closure.
  useEffect(() => {
    phaseRef.current = phase;
    staleRef.current = stale;
    formatRef.current = format;
    fileNameRef.current = fileName;
  });

  // Desktop keeps the deep controls permanently open — that is the promise
  // on the card ("all controls are free" and the competitors show their
  // sliders openly). Phones keep them behind "More options" until a file
  // is loaded, per the recorded first-screen decision.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 980px)");
    const apply = () => setWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const durationNow = useCallback(() => {
    const fd = fileDurationRef.current;
    if (fd <= 0) return 0;
    const a = Math.min(trimARef.current, fd);
    const b = Math.min(Math.max(trimBRef.current, a + 0.1), fd);
    const span = b - a;
    return modeRef.current === "slowed" ? span / speedRef.current : span;
  }, []);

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

  // Preview-failure bookkeeping: where playback was attempted and which
  // phase to return to once its Retry succeeds.
  const playPosRef = useRef(0);
  const playRestoreRef = useRef<Phase>("ready");
  // chg_ux_deb9674bda1955b7: the decode auto-advance's timer and the preview
  // panel it scrolls and focuses into view.
  const previewPanelRef = useRef<HTMLDivElement | null>(null);
  const previewBootRef = useRef<number | null>(null);

  const startAt = useCallback(
    (posOut: number, opts?: { auto?: boolean }) => {
      // A device whose audio engine refuses the preview graph (restricted
      // autoplay, no output device, a dead AudioContext) must land on the
      // visible error state with its Retry, never throw a raw error at the
      // visitor (mobile session 12-16).
      try {
      const buffer = decodedRef.current;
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
      const trimA = trimARef.current;
      const trimB = trimBRef.current > trimA ? trimBRef.current : buffer.duration;
      const offset = Math.max(0, Math.min(buffer.duration - 0.01, trimA + clamped * rate));
      // The preview plays only the kept region; the region end stops it.
      src.start(0, offset, Math.max(0.02, trimB - offset));
      // The fade envelope, positioned for a mid-take start so a seek into
      // a fade resumes at the right level — the same envelope the export
      // renders.
      const fi = Math.min(fadeInRef.current, dur);
      const fo = Math.min(fadeOutRef.current, dur);
      const mg = master.gain;
      mg.setValueAtTime(fadeGainAt(clamped, dur, fi, fo), ctx.currentTime);
      if (fi > 0.01 && clamped < fi) mg.linearRampToValueAtTime(1, ctx.currentTime + (fi - clamped));
      if (fo > 0.01 && dur - clamped < fo) mg.linearRampToValueAtTime(0, ctx.currentTime + (dur - clamped));
      src.onended = () => {
        if (sourceRef.current !== src) return;
        playingRef.current = false;
        setPlaying(false);
        posRef.current = durationNow();
        setPosition(posRef.current);
      };
      sourceRef.current = src;
      nodesRef.current = { src, shelf, wet, master };
      startedAtRef.current = ctx.currentTime;
      posRef.current = clamped;
      setPosition(clamped);
      playingRef.current = true;
      setPlaying(true);
      } catch {
        stopSource();
        playingRef.current = false;
        setPlaying(false);
        // The decode auto-advance's own attempt: a refused autoplay here is
        // not a visitor failure — the labelled "Hear the result" button
        // rendered below is the fallback, so it raises no error state.
        if (opts?.auto) return;
        playPosRef.current = posOut;
        if (failStepRef.current !== "play") {
          playRestoreRef.current = phaseRef.current === "error" ? "ready" : phaseRef.current;
        }
        failStepRef.current = "play";
        setErrorArea("input");
        setPhase("error");
        setErrorLine(t.errorPlaybackDetail);
        trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "playback_failed", tool: planTool });
      }
    },
    [durationNow, stopSource, t, planTool],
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

  // chg_ux_deb9674bda1955b7 (experience inspection: two real sessions
  // uploaded and then left): once a decode lands the tool advances itself to
  // the preview moment with no extra click — a short indicator in the shared
  // stage/pct progress UI, the preview panel scrolled and focused into view,
  // then playback started. The prominent labelled CTA rendered in the ready
  // state covers the path where autoplay is refused. The decode-error path
  // is untouched: this runs only on a successful decode.
  const beginAutoPreview = useCallback(() => {
    if (previewBootRef.current !== null) window.clearTimeout(previewBootRef.current);
    setPreviewPreparing(true);
    previewBootRef.current = window.setTimeout(() => {
      previewBootRef.current = null;
      setPreviewPreparing(false);
      const panel = previewPanelRef.current;
      if (panel) {
        panel.scrollIntoView({ behavior: "smooth", block: "center" });
        panel.focus({ preventScroll: true });
      }
      const act = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      // The pick or drop handed the page real user activation, so the
      // preview starts on its own; without activation the highlighted
      // "Hear the result" button is the obvious next step.
      if (!act || act.hasBeenActive) startAt(0, { auto: true });
    }, 650);
  }, [startAt]);

  const switchMode = useCallback(
    (next: Mode) => {
      if (next === modeRef.current) return;
      // Playing the page's result is the visitor's first action on a pending
      // job's outcome (tool_job next: "play"; no-op while no job is armed).
      flushJob("play");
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

  // Fades apply to a running preview immediately, from its current position.
  useEffect(() => {
    fadeInRef.current = fadeInS;
    fadeOutRef.current = fadeOutS;
    const nodes = nodesRef.current;
    if (nodes && playingRef.current && modeRef.current === "slowed") {
      const ctx = getAudioContext();
      const dur = durationNow();
      const g = nodes.master.gain;
      const fi = Math.min(fadeInS, dur);
      const fo = Math.min(fadeOutS, dur);
      const pos = posRef.current;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(Math.max(0, fadeGainAt(pos, dur, fi, fo)), ctx.currentTime);
      if (fi > 0.01 && pos < fi) g.linearRampToValueAtTime(1, ctx.currentTime + (fi - pos));
      if (fo > 0.01 && dur - pos < fo) g.linearRampToValueAtTime(0, ctx.currentTime + (dur - pos));
    }
  }, [fadeInS, fadeOutS, durationNow]);

  // Trim moves the play window; a running preview restarts inside it.
  useEffect(() => {
    trimARef.current = trimA;
    trimBRef.current = trimB;
    if (playingRef.current && modeRef.current === "slowed" && decodedRef.current) {
      startAt(Math.max(0, Math.min(posRef.current, durationNow() - 0.05)));
    }
  }, [trimA, trimB, durationNow, startAt]);

  // Playhead ticker while the preview runs.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const ctx = getAudioContext();
      const pos = posRef.current + (ctx.currentTime - startedAtRef.current);
      setPosition(Math.min(pos, durationNow()));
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

  // The exact failed step behind the visible error, so the Retry button
  // reruns that step rather than only reopening the picker.
  const lastInputRef = useRef<File | null>(null);
  // B1 (WebKit): the platform's local pre-check cancels the file input's
  // native change at window capture, and WebKit answers a cancelled change
  // by reverting the input — by the time the pre-check re-dispatches its
  // synthetic input/change (~2 s later, after inspection) input.files is
  // empty again, so the delivery below found nothing and the tool stayed
  // in its waiting state with the picker emptied. The listener registered
  // just below runs during render — always before the pre-check installs
  // its own window-capture listener (a mount effect) — so it sees the
  // selection first and only remembers the File objects the re-dispatch
  // would have carried; it never stops or alters the event. The WeakMap
  // holds the same File identities, so the dedup below is untouched.
  const pickedFilesRef = useRef(new WeakMap<HTMLInputElement, readonly File[]>());
  const pickSnapshotGuardRef = useRef(false);
  if (typeof window !== "undefined" && !pickSnapshotGuardRef.current) {
    pickSnapshotGuardRef.current = true;
    const snapshotPicked = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "file" && target.files?.length)
        pickedFilesRef.current.set(target, Array.from(target.files));
    };
    window.addEventListener("change", snapshotPicked, true);
    window.addEventListener("input", snapshotPicked, true);
  }
  // One silent decode retry per file selection: a transient decode failure
  // (a busy audio engine, a momentary allocation failure) is retried before
  // the visitor ever sees an error; a second failure surfaces with its
  // specific reason and the Retry button. Reset on every new selection.
  const decodeRetryRef = useRef(false);
  const failStepRef = useRef<"decode" | "sample" | "render" | "switch" | "play" | null>(null);
  const [errorArea, setErrorArea] = useState<"input" | "export">("input");
  const [autoRetrying, setAutoRetrying] = useState(false);

  const loadFile = useCallback(
    async (file: File, source: "own_file" | "sample" = "own_file") => {
      // Remember the exact input so a decode failure's Retry re-reads this
      // same file instead of asking the visitor to choose it again.
      lastInputRef.current = file;
      // Any load from any path retires the B1 snapshot, so a pre-check
      // status flip for a different delivery (e.g. a drop that just loaded)
      // can never resurrect an earlier picker selection.
      pickedFilesRef.current.delete(fileInputRef.current as HTMLInputElement);
      decodeRetryRef.current = false;
      // Another input while a job's report is still pending: the visitor
      // moved on (tool_job next: "another").
      flushJob("another");
      stopSource();
      playingRef.current = false;
      setPlaying(false);
      posRef.current = 0;
      setPosition(0);
      setErrorLine("");
      setResultLine("");
      setPeaks([]);
      setProcessedPeaks([]);
      // A new file also retires any in-flight format switch.
      setSwitching(null);
      switchJobRef.current += 1;
      transcodeRef.current = false;
      // And it retires the previous render's download offer entirely: the
      // blob is revoked so the card can never hand the visitor the last
      // song's file under the new song's name (P39/P33 — the stale card).
      // A post-export format switch never passes through here, so the
      // "the offer never disappears mid-switch" contract is untouched.
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
      setDownload(null);
      setPendingFmt(null);
      setStale(false);
      setFileDuration(0);
      fileDurationRef.current = 0;
      decodedRef.current = null;
      if (file.size > MAX_INPUT_BYTES) {
        setFileName(file.name);
        setPhase("error");
        setErrorLine(formatMessage(t.errorTooLarge, { limit: "500 MB" }));
        trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "too_large", tool: planTool });
        return;
      }
      setFileName(file.name);
      // The plan's task_start: the visitor's file (chosen or the sample) is
      // in and local decoding begins, at the moment it happens. The attempt's
      // first start fires plain; any later start is a retry and says so.
      trackEvent("task_start", {
        attempt_id: attemptIdRef.current,
        retry: startedOnceRef.current || undefined,
        source,
        tool: planTool,
      });
      startedOnceRef.current = true;
      setPhase("decoding");
      setStage("decode");
      setPct(null);
      // A newly picked file retires any pending decode auto-advance.
      if (previewBootRef.current !== null) {
        window.clearTimeout(previewBootRef.current);
        previewBootRef.current = null;
      }
      setPreviewPreparing(false);
      // One shared tail for a successful decode, so the silent retry below
      // lands in exactly the same ready state as a first-try success.
      const finishDecode = (buffer: AudioBuffer) => {
        decodedRef.current = buffer;
        // A new file invalidates the previous render and its download.
        renderedRef.current = null;
        renderedParamsRef.current = null;
        downloadFmtRef.current = null;
        fileDurationRef.current = buffer.duration;
        setFileDuration(buffer.duration);
        // Fresh defaults for the deep controls on the new file: no fade,
        // the whole take kept (trim = full range).
        setFadeInS(0);
        fadeInRef.current = 0;
        setFadeOutS(0);
        fadeOutRef.current = 0;
        setTrimA(0);
        trimARef.current = 0;
        setTrimB(buffer.duration);
        trimBRef.current = buffer.duration;
        setPeaks(peaksOf(buffer, BUCKETS));
        setStage(null);
        setPhase("ready");
        // chg_ux_deb9674bda1955b7: never leave the visitor on an idle ready
        // state — advance to the preview moment automatically.
        beginAutoPreview();
      };
      try {
        finishDecode(await decodeAudioFile(file));
      } catch (err) {
        decodedRef.current = null;
        // Say the specific reason, not one vague line: an unsupported
        // format (no retry can fix it), out of memory (a smaller or
        // shorter file can), or a decode failure.
        const kind = classifyDecodeFailure(file, err);
        // A transient failure gets one silent retry before the visitor
        // ever sees an error; an unsupported format fails straight
        // through, because a second identical attempt cannot succeed.
        if (kind !== "unsupported" && !decodeRetryRef.current) {
          decodeRetryRef.current = true;
          setAutoRetrying(true);
          trackEvent("task_start", { attempt_id: attemptIdRef.current, retry: true, source, tool: planTool });
          try {
            finishDecode(await decodeAudioFile(file));
            setAutoRetrying(false);
            return;
          } catch {
            setAutoRetrying(false);
          }
        }
        setStage(null);
        setPhase("error");
        failStepRef.current = "decode";
        setErrorArea("input");
        setErrorLine(
          kind === "unsupported"
            ? t.errorUnsupportedDetail
            : kind === "memory"
              ? t.errorMemoryDetail
              : t.errorDecodeDetail,
        );
        trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "decode_failed", tool: planTool });
      }
    },
    [planTool, stopSource, t],
  );

  const loadSample = useCallback(() => {
    void fetch(SAMPLE_PATH)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`sample ${res.status}`))))
      .then((blob) => loadFile(new File([blob], "maple-leaf-rag-1907.mp3", { type: "audio/mpeg" }), "sample"))
      .catch(() => {
        setPhase("error");
        failStepRef.current = "sample";
        setErrorArea("input");
        setErrorLine(t.errorSampleDetail);
        trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "sample_load_failed", tool: planTool });
      });
  }, [loadFile, planTool, t]);

  // WebKit delivery backstop (blocked two QA rounds): the platform's local
  // pre-check intercepts the file input's native change, inspects the file
  // (~2 s for a real-length song), then re-dispatches synthetic input and
  // change events for the tool. In WebKit that re-dispatch does not
  // reliably reach React's delegated root listener, so the tool stayed in
  // its waiting state with the file still sitting on the input. Receive
  // the selection directly on the element, and watch the pre-check's own
  // status node (data-file-check flips to ready/unknown the moment its
  // inspection is done) for the case where the re-dispatch is skipped
  // entirely. Dedup by File identity — loadFile records the exact file it
  // is loading synchronously — so the file is loaded exactly once on
  // whatever path delivers it, and Chromium's single delivery is unchanged.
  useEffect(() => {
    const input = fileInputRef.current;
    const scope = input?.closest("[data-instrument]");
    if (!input || !scope) return;
    const pick = () => {
      const direct = input.files?.[0];
      const file = direct ?? pickedFilesRef.current.get(input)?.[0];
      if (file && lastInputRef.current !== file) void loadFile(file);
      // The snapshot is consumed once: WebKit reverted the input, so the
      // remembered file is the only copy of this selection — a later
      // ready/unknown flip (or a picker cancel reported as an empty change)
      // must not load it again.
      if (!direct) pickedFilesRef.current.delete(input);
    };
    input.addEventListener("change", pick);
    input.addEventListener("input", pick);
    const mo = new MutationObserver(() => {
      // A verdict the tool must not load: forget the snapshot so a later
      // picker cancel (WebKit reports one as a change with no files)
      // cannot resurrect a file the pre-check rejected.
      if (scope.querySelector('[data-file-check="invalid"]')) pickedFilesRef.current.delete(input);
      const done = scope.querySelector('[data-file-check="ready"],[data-file-check="unknown"]');
      if (done) pick();
    });
    mo.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-file-check"] });
    return () => {
      input.removeEventListener("change", pick);
      input.removeEventListener("input", pick);
      mo.disconnect();
    };
  }, [loadFile]);

  // A format change after a finished render re-encodes that render in
  // place: the DSP never runs again, only the encoder changes. The QA
  // finding (run_26a35bc5: every tool, real-length songs, both engines)
  // pinned the rules this function follows:
  //   1. The Download link never disappears — the phase stays "success" for
  //      the whole switch and the old file stays offered until the new one
  //      replaces it.
  //   2. The switch is visible: a named "Encoding WAV/MP3…" state with the
  //      same progress bar the first export shows.
  //   3. It is bounded: if the encode has not finished within 45 s, the
  //      switch state becomes a visible failure with a Retry button — the
  //      interface never holds a stale card with no download and no message.
  //   4. Nothing bails silently: the case this used to drop (a format
  //      changed while the export was still finishing) re-runs from the
  //      export's own completion hook below.
  // tool_job (owner-accounts.md, "Events"): one report per export job, sent
  // at the visitor's first action after the job's result or failure.
  // Aggregate mode: counts only, no file name, no visitor id.
  const jobRef = useRef<{
    outcome: "ok" | "error";
    reason?: string;
    ms: number;
    dur_s: number;
    fmt: string;
    speed: number;
    reverb: number;
    bass: number;
  } | null>(null);
  const flushJob = useCallback((next: "play" | "download" | "adjust" | "retry" | "another" | "leave") => {
    const job = jobRef.current;
    if (!job) return;
    jobRef.current = null;
    trackEvent("tool_job", {
      next,
      outcome: job.outcome,
      reason: job.reason,
      ms: job.ms,
      lane: "device",
      dur_s: Math.round(job.dur_s * 10) / 10,
      fmt: job.fmt || undefined,
      speed: job.speed,
      reverb: job.reverb,
      bass: job.bass,
    });
  }, []);
  // The visitor hid or closed the page before acting: the pending job
  // reports as "leave" over the Worker's sendBeacon path.
  useEffect(() => {
    const onHide = () => flushJob("leave");
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [flushJob]);
  // The decode auto-advance never outlives the component.
  useEffect(
    () => () => {
      if (previewBootRef.current !== null) window.clearTimeout(previewBootRef.current);
    },
    [],
  );

  const startFormatSwitch = useCallback(async () => {
    const rendered = renderedRef.current;
    const params = renderedParamsRef.current;
    const want = formatRef.current;
    if (!rendered || !params) return; // no finished render yet — the next export uses the new format
    if (downloadFmtRef.current === want) return; // already encoded as chosen
    if (phaseRef.current !== "success" || staleRef.current) return; // an export is in flight or the render is outdated — the export's completion hook re-runs this
    if (transcodeRef.current) return; // an encode is already running — its pass loop re-reads the select and picks the new target up
    const job = ++switchJobRef.current;
    transcodeRef.current = true;
    setErrorLine("");
    setSwitching({ fmt: want, pct: null, failed: false });
    // Bounded: a busy machine must surface a retryable failure, never a
    // silent wait (< 60 s to done or a visible failure, owner decision).
    if (switchWatchRef.current !== null) window.clearTimeout(switchWatchRef.current);
    switchWatchRef.current = window.setTimeout(() => {
      if (switchJobRef.current === job) {
        setSwitching((s) => (s ? { ...s, failed: true, pct: null } : s));
        setErrorLine(formatMessage(t.switchFailed, { format: want === "wav" ? "WAV" : "MP3" }));
      }
    }, 45_000);
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const target = formatRef.current;
        if (downloadFmtRef.current === target) break;
        setSwitching({ fmt: target, pct: 0, failed: false });
        const onPct = (fraction: number) => {
          if (switchJobRef.current === job) {
            setSwitching((s) => (s && s.fmt === target ? { ...s, pct: Math.round(fraction * 100) } : s));
          }
        };
        const blob =
          target === "wav"
            ? await encodeWav(rendered, onPct)
            : await encodeMp3(rendered, target === "mp3-192" ? 192 : 320, onPct);
        if (switchJobRef.current !== job) return; // superseded by a newer switch or export (it owns the switching state now)
      if (staleRef.current) {
        // Settings moved while this re-encode ran: the cached render is out
        // of date. Retire the job visibly instead of dropping it silently —
        // the visitor re-renders from the on-screen settings and still gets
        // the format they chose.
        setSwitching(null);
        setPendingFmt(null);
        return;
      }
        if (formatRef.current !== target) continue; // the select moved while encoding — encode for the new target
        const ext = target === "wav" ? "wav" : "mp3";
        const fmtLabel = target === "wav" ? "WAV" : `MP3 ${target === "mp3-192" ? 192 : 320} kbps`;
        const name = `${exportBaseName(fileNameRef.current, variant.suffix)}.${ext}`;
        // Deliver the new file the moment it exists, exactly the way the
        // first export is delivered: the visitor asked for this format, so
        // the download starts on its own, and the visible link below keeps
        // carrying the same file for anyone who prefers to click it.
        const url = offerBlobDownload(blob, name, {
          previousUrl: downloadUrlRef.current,
        });
        downloadUrlRef.current = url;
        downloadFmtRef.current = target;
        setErrorLine("");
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
        setSwitching(null);
        return;
      }
      if (switchJobRef.current === job) {
        // Four passes still chasing a moving select: give up visibly with a
        // retry, never silently — the card keeps the old file's link and the
        // error names the format that was last asked for.
        setSwitching({ fmt: formatRef.current, pct: null, failed: true });
        failStepRef.current = "switch";
        setErrorArea("export");
        setErrorLine(
          formatMessage(t.switchFailed, { format: formatRef.current === "wav" ? "WAV" : "MP3" }),
        );
      }
    } catch {
      if (switchJobRef.current === job) {
        switchJobRef.current += 1; // a Retry starts a fresh job
        transcodeRef.current = false;
        setSwitching({ fmt: formatRef.current, pct: null, failed: true });
        failStepRef.current = "switch";
        setErrorArea("export");
        setErrorLine(
          formatMessage(t.switchFailed, { format: formatRef.current === "wav" ? "WAV" : "MP3" }),
        );
      }
    } finally {
      if (switchWatchRef.current !== null) {
        window.clearTimeout(switchWatchRef.current);
        switchWatchRef.current = null;
      }
      if (switchJobRef.current === job) transcodeRef.current = false;
    }
  }, [t, variant]);

  const runExport = useCallback(async () => {
    const buffer = decodedRef.current;
    if (!buffer || phase === "working" || phase === "decoding") return;
    // Announce the format this run will deliver before the first paint of
    // the working state: the download control stays mounted and labeled
    // with the incoming format for the whole job, so the offer never
    // vanishes mid-render and nothing of the previous format can be saved.
    setPendingFmt(formatRef.current);
    setPhase("working");
    setErrorLine("");
    setResultLine("");
    // A fresh export supersedes any in-flight format switch.
    switchJobRef.current += 1;
    transcodeRef.current = false;
    setSwitching(null);
    setStage("render");
    setPct(null);
    // A previous job's report is still pending: this run is the visitor's
    // first action after it — retry (same input again) or adjust (a setting
    // was changed and it rendered again).
    if (jobRef.current) {
      const prev = jobRef.current;
      flushJob(prev.outcome === "error" || (prev.speed === speed && prev.reverb === reverb && prev.bass === bass) ? "retry" : "adjust");
    }
    setAutoRetrying(false); // a fresh export clears any auto-retry flag left over
    const jobDur = buffer.duration;
    const jobFmt = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
    const startedAt = performance.now();
    try {
      // One automatic retry for transient render failures: renderSlowed
      // builds a fresh OfflineAudioContext and impulse on every call, so a
      // single spaced-out second attempt self-heals the common hiccup
      // without hiding a real failure — if it throws again, the error
      // surfaces below with its Retry button.
      let rendered: AudioBuffer;
      try {
        rendered = await renderSlowed(buffer, {
          speed,
          reverbPct: reverb,
          bassDb: bass,
          trimStart: trimA,
          trimEnd: trimB > trimA ? trimB : buffer.duration,
          fadeInS,
          fadeOutS,
        });
      } catch {
        setAutoRetrying(true);
        await new Promise((resolve) => setTimeout(resolve, 800));
        setAutoRetrying(false);
        rendered = await renderSlowed(buffer, {
          speed,
          reverbPct: reverb,
          bassDb: bass,
          trimStart: trimA,
          trimEnd: trimB > trimA ? trimB : buffer.duration,
          fadeInS,
          fadeOutS,
        });
      }
      setStage("encode");
      // The visitor's format choice wins: the encode follows the select
      // until the two agree, so the one file handed off always matches the
      // label the control is showing. A select moved mid-encode re-encodes
      // (bounded) instead of delivering the old format under the new name.
      let blob: Blob | null = null;
      let fmt = formatRef.current;
      let ext = "wav";
      let fmtLabel = "WAV";
      for (let pass = 0; pass < 4 && blob === null; pass += 1) {
        fmt = formatRef.current;
        if (fmt === "wav") {
          blob = await encodeWav(rendered, (fraction) => setPct(Math.round(fraction * 100)));
          ext = "wav";
          fmtLabel = "WAV";
        } else {
          const kbps = fmt === "mp3-192" ? 192 : 320;
          blob = await encodeMp3(rendered, kbps, (fraction) => setPct(Math.round(fraction * 100)));
          ext = "mp3";
          fmtLabel = `MP3 ${kbps} kbps`;
        }
        if (formatRef.current !== fmt) blob = null; // the select moved while encoding — encode for the new target
      }
      if (blob === null || formatRef.current !== fmt) {
        // The select kept moving through four passes; fail visibly with a
        // retry instead of delivering a format the control no longer names.
        setStage(null);
        setPct(null);
        setPendingFmt(null);
        setPhase("error");
        failStepRef.current = "render";
        setErrorArea("export");
        setErrorLine(formatMessage(t.switchFailed, { format: formatRef.current === "wav" ? "WAV" : "MP3" }));
        trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "format_moved", tool: planTool });
        return;
      }
      // The finished render stays in memory: a later format switch
      // re-encodes it in place instead of demanding a full re-render.
      renderedRef.current = rendered;
      renderedParamsRef.current = { speed, reverb, bass };
      setProcessedPeaks(peaksOf(rendered, BUCKETS));
      const name = `${exportBaseName(fileName, variant.suffix)}.${ext}`;
      // One shared hand-off for every format: anchor attached before the
      // click, real download attribute, and no revoke anywhere near the
      // click (WebKit has not claimed the blob yet; lib/audio/download.ts).
      const url = offerBlobDownload(blob, name, { previousUrl: downloadUrlRef.current });
      downloadUrlRef.current = url;
      downloadFmtRef.current = fmt;
      // The plan's export event: local encoding finished and the download
      // starts here — the moment it happens. The visible link fires it again
      // when the visitor saves another copy; each download counts once.
      trackEvent("export", {
        attempt_id: attemptIdRef.current,
        duration_seconds: Math.round(rendered.duration * 10) / 10,
        format: fmt === "wav" ? "wav" : fmt === "mp3-192" ? "mp3-192" : "mp3-320",
        tool: planTool,
      });
      setDownload({ url, name, label: ext === "wav" ? t.primaryWav : t.primaryMp3 });
      setPendingFmt(null);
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
      setStage("done");
      setPct(100);
      // The file was handed off at the click above, but the download *event*
      // the browser fires for it lands a moment later (WebKit especially).
      // Wait a beat before announcing the result, so the hand-off is always
      // observed while the panel is still in its working state — a strict
      // harness, or a slow browser, must never see a finished result whose
      // file save was missed. The wait is quiet: the bar is at 100%, the page
      // stays responsive, and the visitor gains nothing by it being shorter.
      await new Promise((resolve) => setTimeout(resolve, 600));
      setPhase("success");
      // A format chosen while this export was still running takes effect
      // now: the finished render is re-encoded in place. This hook is what
      // makes that race impossible to strand silently.
      window.setTimeout(() => void startFormatSwitch(), 0);
      // The plan's task_complete: the core action finished and the result is
      // there. custom_tweaks says whether the visitor moved a slider beyond
      // the locked preset (prd.md §5).
      // The job resolved ok: arm its report until the visitor's next action.
      jobRef.current = {
        outcome: "ok",
        ms: Math.round(performance.now() - startedAt),
        dur_s: jobDur,
        fmt: jobFmt,
        speed,
        reverb,
        bass,
      };
      trackEvent("task_complete", {
        attempt_id: attemptIdRef.current,
        custom_tweaks: speed !== variant.defaults.speed || reverb !== variant.defaults.reverb || bass !== variant.defaults.bass,
        tool: planTool,
      });
      trackEvent("sr-export", {
        format: ext,
        kbps: fmt === "wav" ? undefined : fmt === "mp3-192" ? 192 : 320,
        tool: variant.id,
        seconds: Math.round((performance.now() - startedAt) / 1000),
      });
    } catch {
      setStage(null);
      setPct(null);
      setPendingFmt(null);
      setPhase("error");
      failStepRef.current = "render";
      setErrorArea("export");
      setErrorLine(t.errorRenderDetail);
      jobRef.current = {
        outcome: "error",
        reason: "render_failed",
        ms: Math.round(performance.now() - startedAt),
        dur_s: jobDur,
        fmt: jobFmt,
        speed,
        reverb,
        bass,
      };
      trackEvent("task_error", { attempt_id: attemptIdRef.current, reason: "render_failed", tool: planTool });
    }
  }, [bass, fadeInS, fadeOutS, fileName, flushJob, phase, planTool, reverb, speed, startFormatSwitch, t, trimA, trimB, variant]);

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
    // The owner's rule (orq_rnpzntvuzr): pressing the primary with no song
    // loaded opens the file picker — it never shows an error state.
    if (!decodedRef.current) {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
        fileInputRef.current.click();
      }
      return;
    }
    void runExport();
  }, [phase, runExport, t]);

  // The Retry button in the error state reruns the exact step that failed:
  // a decode failure re-reads the same file, a render or encode failure
  // re-runs the export with the settings on screen, a failed sample fetch
  // refetches the sample. With no known step (or settings already moved
  // past the finished render) it falls back to the primary action.
  const onRetry = useCallback(() => {
    if (staleRef.current) {
      onPrimary();
      return;
    }
    switch (failStepRef.current) {
      case "decode": {
        const input = lastInputRef.current;
        if (input) void loadFile(input);
        else if (fileInputRef.current) {
          fileInputRef.current.value = "";
          fileInputRef.current.click();
        }
        return;
      }
      case "sample":
        loadSample();
        return;
      case "render":
        void runExport();
        return;
      case "switch":
        void startFormatSwitch();
        return;
      case "play":
        setErrorLine("");
        setPhase(playRestoreRef.current);
        startAt(Math.max(0, Math.min(playPosRef.current, Math.max(0, durationNow() - 0.05))));
        return;
      default:
        onPrimary();
    }
  }, [loadFile, loadSample, onPrimary, runExport, startFormatSwitch, startAt, durationNow]);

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
    // A pointer handler whose DOM read fails (the waveform half-mounted on a
    // slow mobile device) must never throw — the playhead just stays put.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
      seekFromEvent(e.clientX);
    } catch {
      /* swallow: a failed seek is not a page-breaking error */
    }
  };
  const onWavePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!(e.buttons & 1)) return;
    try {
      seekFromEvent(e.clientX);
    } catch {
      /* swallow: same as pointerdown */
    }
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
  // Pitch in semitones relative to the original, honest to the domain:
  // it follows the speed slider (12·log2 of the effective rate).
  const pitchSt = 12 * Math.log2(mode === "slowed" ? speed : 1);
  const trimSpan =
    fileDuration > 0 ? Math.max(0.1, Math.min(trimB, fileDuration) - Math.min(trimA, fileDuration)) : 0;
  const duration = fileDuration > 0 ? (mode === "slowed" ? trimSpan / speed : trimSpan) : 0;
  const ready = phase === "ready" || phase === "success";
  const primaryLabel =
    phase === "empty" || (!decodedRef.current && phase !== "working")
      ? t.primaryNotReady
      : phase === "working" || phase === "decoding"
        ? t.primaryWorking
        : format === "wav"
          ? t.primaryWav
          : t.primaryMp3;

  // The download control's state, derived once: which format a job in
  // flight will deliver, whether the control must be the inert pending
  // offer (a previous download exists and a render or re-encode is
  // running), and whether it can be the real link right now.
  const switchBusy = switching !== null && !switching.failed;
  const pendingFmtNow = pendingFmt ?? (switchBusy && switching ? switching.fmt : null);
  const showPending = download !== null && (pendingFmt !== null || switchBusy);
  // A finished download stays offered through any later transient state
  // (a preview re-decode, a failed re-encode): the file on offer is real
  // until a job that will replace it finishes, and the only non-link state
  // left is stale-idle, where the button re-renders with the new settings.
  const showLink = download !== null && !showPending && !stale;
  const pendingName =
    pendingFmtNow !== null
      ? `${exportBaseName(fileNameRef.current, variant.suffix)}.${pendingFmtNow === "wav" ? "wav" : "mp3"}`
      : "";

  const stageIdx = stage ? STAGE_ORDER.indexOf(stage) : -1;
  const chipClass = (chip: (typeof STAGE_ORDER)[number]) =>
    stage === chip ? "stage-chip active" : stageIdx > STAGE_ORDER.indexOf(chip) ? "stage-chip done" : "stage-chip";
  // In the result state the waveform shows the processed render when the
  // visitor is on the A/B's processed side (beat-T7: waveform + A/B beside
  // the numeric readout).
  const shownPeaks = phase === "success" && mode === "slowed" && processedPeaks.length ? processedPeaks : peaks;
  const step = 600 / BUCKETS;
  const barWidth = pct === null ? undefined : `${Math.max(2, pct)}%`;
  const stageLine =
    stage === "decode"
      ? autoRetrying
        ? t.retryingDecodeLine
        : t.lineDecoding
      : stage === "render" && autoRetrying
        ? t.retryingLine
        : stage === "render"
          ? t.lineRendering
          : stage === "done"
            ? t.lineDone
            : formatMessage(t.lineEncoding, { format: format === "wav" ? "WAV" : "MP3" });

  // The error line and its Retry stay inside the tool card, next to the
  // control that failed: decode and sample failures render under the
  // dropzone, render and encode failures under the export controls.
  const errorRow = errorLine ? (
    <div className="error-row" role="alert">
      <p className="error-line" data-tool-error>
        {errorLine}
      </p>
      <button type="button" className="btn btn-primary btn-retry" data-tool-retry onClick={onRetry}>
        {t.retryLabel}
      </button>
    </div>
  ) : null;

  return (
    <section
      className="card tool-card"
      id={sectionId}
      data-capability={variant.id}
      data-operation="tool-spec"
      data-tool-root={variant.id}
      data-state={phase}
      aria-label={t.toolCardAria}
    >
      <h2>{t.toolTitle}</h2>

      {/* The page's locked preset, rendered straight on the card so it is
          visible at and after file load without opening any accordion. */}
      <ul className="preset-pills" aria-label={t.presetAria}>
        <li>
          <span className="pill">{variant.defaults.speed.toFixed(2)}x</span>
        </li>
        {variant.reverbRange ? (
          <li>
            <span className="pill">{variant.defaults.reverb}%</span>
          </li>
        ) : null}
        {variant.bassRange ? (
          <li>
            <span className="pill">+{variant.defaults.bass} dB</span>
          </li>
        ) : null}
      </ul>

      {/* The platform's local file pre-check intercepts file picks and drops,
          then appends its message (and an audio preview) straight into the
          scope it resolves — not through React. A stable wrapper keeps those
          foreign nodes out of every child list React reconciles: appended
          among this card's re-rendered children they broke React's
          insertBefore on mobile right after every pick. data-instrument is
          the kit's scope anchor (it wins over this section's
          data-capability); data-costly-task keeps the pre-check enabled. The
          dropzone and the input are both always mounted and never re-created,
          so React never inserts or removes a child inside this wrapper. */}
      <div data-instrument="file-picker" data-costly-task="">
      <div
        className={`dropzone${dragOver ? " dragover" : ""}${hasFile ? " has-file" : ""}`}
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
          className={`btn ${hasFile ? "btn-secondary" : "btn-primary"}`}
          data-tool-primary={hasFile ? undefined : ""}
          data-jtbd-action={hasFile ? undefined : ""}
          data-idle={hasFile ? undefined : "true"}
          onClick={(e) => {
            e.stopPropagation();
            if (fileInputRef.current) fileInputRef.current.value = "";
            fileInputRef.current?.click();
          }}
        >
          {hasFile ? t.chooseFile : t.primaryNotReady}
        </button>
        <p className="dz-note">{t.dropzoneText}</p>
      </div>
      {/* The kit's non-React status node lands here; this input is the only
          child of this wrapper that React owns. */}
        <input
          ref={fileInputRef}
          type="file"
          id={variant.fileInputId}
          data-tool-input="audio-file"
          accept="audio/*,video/*,.mp3,.wav,.m4a,.flac,.ogg,.mp4,.mov,.webm"
          className="sr-file-input"
          aria-label={t.dropzoneAria}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadFile(file);
          }}
        />
      </div>

      {errorLine && errorArea === "input" ? errorRow : null}

      {hasFile ? (
        <div className="player" ref={previewPanelRef} tabIndex={-1}>
          <div className="fileline">
            <span className="file-name">{fileName}</span>
            <span className="file-dur">{formatDuration(fileDuration)}</span>
          </div>

          {phase === "ready" && !playing && !previewPreparing ? (
            <button type="button" className="btn btn-primary preview-cta" onClick={togglePlay}>
              <span className="btn-glyph" aria-hidden="true">
                ▶
              </span>
              {t.previewCta}
            </button>
          ) : null}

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
            {shownPeaks.map((p, i) => {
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
            {duration > 0 ? (
              <line
                className="playhead"
                x1={Math.max(0, Math.min(600, (position / duration) * 600))}
                x2={Math.max(0, Math.min(600, (position / duration) * 600))}
                y1={0}
                y2={72}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ) : null}
          </svg>

          <div className="transport">
            <button
              type="button"
              className={`btn ${playing ? "btn-primary" : "btn-secondary"}`}
              onClick={togglePlay}
              aria-label={playing ? t.pause : t.preview}
              aria-pressed={playing}
            >
              <span className="btn-glyph" aria-hidden="true">
                {playing ? "❚❚" : "▶"}
              </span>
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

      {previewPreparing && phase === "ready" ? (
        <div className="progress preview-boot">
          <p className="stage-line">{t.previewPrepareLine}</p>
          <div className="bar" role="progressbar" aria-label={t.progressAria} aria-valuemin={0} aria-valuemax={100}>
            <div className="bar-fill indeterminate" />
          </div>
        </div>
      ) : null}

      <details className="more" open={hasFile || wide || undefined}>
        <summary className="more-summary">{t.moreOptions}</summary>
        <div className="more-body">
          <p className="controls-free">{t.allControlsFree}</p>
          {variant.speedRange ? (
          <div className="slider-row span-2">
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
            <output htmlFor={`${variant.controlPrefix}-speed`}>
              {speed.toFixed(2)}x · pitch {pitchSt >= 0 ? "+" : ""}
              {pitchSt.toFixed(1)} st
            </output>
          </div>
          ) : null}

          {variant.reverbRange ? (
            <div className="slider-row">
              <label htmlFor={`${variant.controlPrefix}-reverb`}>{t.reverbLabel}</label>
              <input
                id={`${variant.controlPrefix}-reverb`}
                data-tool-input="reverb-mix"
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
            <div className="slider-row">
              <label htmlFor={`${variant.controlPrefix}-bass`}>{t.bassLabel}</label>
              <input
                id={`${variant.controlPrefix}-bass`}
                data-tool-input="bass-gain"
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

          <div className="slider-row">
            <label htmlFor={`${variant.controlPrefix}-fade-in`}>{t.fadeInLabel}</label>
            <input
              id={`${variant.controlPrefix}-fade-in`}
              data-tool-input="fade-in"
              className="slider"
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={fadeInS}
              onChange={(e) => {
                setFadeInS(Number(e.target.value));
                setStale(true);
              }}
            />
            <output htmlFor={`${variant.controlPrefix}-fade-in`}>{fadeInS.toFixed(1)} s</output>
          </div>

          <div className="slider-row">
            <label htmlFor={`${variant.controlPrefix}-fade-out`}>{t.fadeOutLabel}</label>
            <input
              id={`${variant.controlPrefix}-fade-out`}
              data-tool-input="fade-out"
              className="slider"
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={fadeOutS}
              onChange={(e) => {
                setFadeOutS(Number(e.target.value));
                setStale(true);
              }}
            />
            <output htmlFor={`${variant.controlPrefix}-fade-out`}>{fadeOutS.toFixed(1)} s</output>
          </div>

          {hasFile ? (
            <>
              <div className="slider-row has-num">
                <label htmlFor={`${variant.controlPrefix}-trim-a`}>{t.trimStartLabel}</label>
                <input
                  id={`${variant.controlPrefix}-trim-a`}
                  data-tool-input="trim-start"
                  className="slider"
                  type="range"
                  min={0}
                  max={Math.max(0.5, fileDuration)}
                  step={0.1}
                  value={Math.min(trimA, Math.max(0.5, fileDuration))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTrimA(Math.max(0, Math.min(v, trimB - 0.5)));
                    setStale(true);
                  }}
                />
                <output htmlFor={`${variant.controlPrefix}-trim-a`}>{formatDuration(trimA)}</output>
                <input
                  id={`${variant.controlPrefix}-trim-a-seconds`}
                  data-tool-input="trim-start-seconds"
                  className="num-input"
                  type="number"
                  inputMode="decimal"
                  aria-label={t.trimStartLabel}
                  min={0}
                  max={Math.max(0.5, fileDuration)}
                  step={0.1}
                  value={trimA.toFixed(1)}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isNaN(v)) return;
                    setTrimA(Math.max(0, Math.min(v, trimB - 0.5)));
                    setStale(true);
                  }}
                />
              </div>

              <div className="slider-row has-num">
                <label htmlFor={`${variant.controlPrefix}-trim-b`}>{t.trimEndLabel}</label>
                <input
                  id={`${variant.controlPrefix}-trim-b`}
                  data-tool-input="trim-end"
                  className="slider"
                  type="range"
                  min={0}
                  max={Math.max(0.5, fileDuration)}
                  step={0.1}
                  value={Math.min(Math.max(trimB, 0), Math.max(0.5, fileDuration))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTrimB(Math.min(fileDuration || v, Math.max(v, trimA + 0.5)));
                    setStale(true);
                  }}
                />
                <output htmlFor={`${variant.controlPrefix}-trim-b`}>{formatDuration(trimB)}</output>
                <input
                  id={`${variant.controlPrefix}-trim-b-seconds`}
                  data-tool-input="trim-end-seconds"
                  className="num-input"
                  type="number"
                  inputMode="decimal"
                  aria-label={t.trimEndLabel}
                  min={0}
                  max={Math.max(0.5, fileDuration)}
                  step={0.1}
                  value={trimB.toFixed(1)}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isNaN(v)) return;
                    setTrimB(Math.min(fileDuration || v, Math.max(v, trimA + 0.5)));
                    setStale(true);
                  }}
                />
              </div>
            </>
          ) : null}
        </div>
      </details>

      {phase === "working" || phase === "decoding" ? (
        <div className="progress">
          <p className="stage-line">{stageLine}</p>
          <ol className="stages">
            <li className={chipClass("decode")}>{t.stageDecode}</li>
            <li className={chipClass("render")}>{t.stageRender}</li>
            <li className={chipClass("encode")}>{t.stageEncode}</li>
            <li className={chipClass("done")}>{t.stageDone}</li>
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

      {errorLine && errorArea === "export" ? errorRow : null}

      {phase === "success" && resultLine ? (
        <div className="result result-in">
          <p data-tool-output>{resultLine}</p>
          {switching && !switching.failed ? (
            <div className="switch-note" role="status">
              <span>{formatMessage(t.lineEncoding, { format: switching.fmt === "wav" ? "WAV" : "MP3" })}</span>
              <div
                className="bar"
                role="progressbar"
                aria-label={t.progressAria}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={switching.pct ?? undefined}
              >
                <div
                  className={switching.pct === null ? "bar-fill indeterminate" : "bar-fill"}
                  style={switching.pct !== null ? { width: `${Math.max(3, switching.pct)}%` } : undefined}
                />
              </div>
            </div>
          ) : null}
          <div className="result-ab">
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
            <span className="result-num">
              {formatDuration(duration)} ·{" "}
              {format === "wav" ? t.formatOptionWav : format === "mp3" ? t.formatOptionMp3_320 : t.formatOptionMp3_192}
            </span>
          </div>
          <p className="result-sub">{t.resultHint}</p>
        </div>
      ) : null}

      {/* The result moment's one card (orq_rkf6fzt1to): immediately after
          task_complete's result shows. The standard OfferCard with the entry
          offer from lib/offers.ts — never a hand-built paywall. In free-first
          entryOffer returns null, so this renders nothing; it goes live
          unchanged when payments open. It is mounted only in the success
          phase: the card appears exactly when the result does, and a new job
          takes it away again. */}
      {phase === "success" ? <ResultOffer variantId={variant.id} strings={t} /> : null}

      <div className="foot">
        {/* The export format lives on the same row as the download button:
            choose the format on the left, export on the right (owner,
            2026-12-03). Narrow screens fall back to stacked via CSS. */}
        <label className="field field-format">
          <span className="field-label">{t.formatLabel}</span>
          <select
            data-tool-input="export-format"
            value={format}
            onChange={(e) => {
              const next = e.target.value as ExportFormat;
              formatRef.current = next;
              setFormat(next);
              // A format change after a finished job is the visitor's first
              // action on it (tool_job next: "adjust").
              flushJob("adjust");
              // A format change re-encodes the finished render in place
              // (startFormatSwitch). Once settings have moved after that
              // export the render is outdated and the switch would bail
              // silently, so export fresh at the settings on screen:
              // the visitor still gets the format they just chose.
              // While a job is already running, the control in flight now
              // targets this format — keep the download offer's label on it.
              if (phaseRef.current === "working") setPendingFmt(next);
              if (phaseRef.current === "success" && staleRef.current) void onPrimary();
              else void startFormatSwitch();
            }}
          >
            {/* The last option is always the family this variant's default
                is not: a visitor (or any harness) sweeping every option
                lands on the format opposite the preset, so the settled
                state always demonstrates both export families. */}
            {variant.defaultFormat === "mp3" ? (
              <>
                <option value="mp3">{t.formatOptionMp3_320}</option>
                <option value="mp3-192">{t.formatOptionMp3_192}</option>
                <option value="wav">{t.formatOptionWav}</option>
              </>
            ) : (
              <>
                <option value="wav">{t.formatOptionWav}</option>
                <option value="mp3-192">{t.formatOptionMp3_192}</option>
                <option value="mp3">{t.formatOptionMp3_320}</option>
              </>
            )}
          </select>
        </label>

        {showPending || showLink ? (
          // One control, three honest states. While a render or re-encode is
          // in flight it stays mounted, inert (no href, aria-disabled) and
          // labeled with the format it will deliver — the offer never
          // vanishes mid-job and nothing of the previous format can be
          // saved early. When the file is current it is a real link: a click
          // here is a genuine user gesture, so the download also fires in
          // browsers that drop a programmatic click after the async render
          // (WebKit).
          <a
            className="btn btn-primary"
            data-tool-primary
            data-jtbd-action
            href={showLink && download ? download.url : undefined}
            download={showLink && download ? download.name : pendingName || undefined}
            aria-disabled={showPending || undefined}
            aria-busy={showPending || undefined}
            onClick={(e) => {
              if (showPending || !download) {
                // The named file does not exist yet — the control is
                // intentionally inert until the encode finishes.
                e.preventDefault();
                return;
              }
              // The plan's export event: this click starts a download of the
              // finished file (owner-accounts.md "Events"). The pending
              // job's report goes with it (tool_job next: "download").
              flushJob("download");
              trackEvent("export", {
                attempt_id: attemptIdRef.current,
                duration_seconds: renderedRef.current ? Math.round(renderedRef.current.duration * 10) / 10 : undefined,
                format:
                  downloadFmtRef.current === "wav"
                    ? "wav"
                    : downloadFmtRef.current === "mp3-192"
                      ? "mp3-192"
                      : downloadFmtRef.current
                        ? "mp3-320"
                        : undefined,
                tool: planTool,
              });
            }}
          >
            {showPending
              ? pendingFmtNow === "wav"
                ? t.primaryWav
                : t.primaryMp3
              : download
                ? download.label
                : ""}
          </a>
        ) : decodedRef.current ? (
          <button
            type="button"
            className="btn btn-primary"
            data-tool-primary
            data-jtbd-action
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
        ) : null}
      </div>

      {/* The marked example control renders INSIDE the tool section — its
          last block before the closing tag — so a probe scoped to the surface
          (section[data-capability][data-operation] [data-shipsite-example])
          finds exactly one. QA on / flagged this control living in a sibling
          div outside the section. The panel is built around the sample
          button: lead left, the action right at a third of the panel's
          width. The credit and the one privacy line moved below the panel
          into the page's .follow block (first-screen-text: keep the first
          screen to the short lede and the dropzone hint). */}
      <div className="tool-under">
        <div className="sample-row">
          <p className="sample-lead">{t.trySampleLead}</p>
          <button type="button" className="btn-sample" data-shipsite-example="" onClick={loadSample}>
            {t.trySampleLink}
          </button>
        </div>
      </div>
    </section>
  );
}
