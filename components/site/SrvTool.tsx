"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_PRESET,
  LiveGraph,
  maxFileBytes,
  PRESET_VALUES,
  SLIDER_RANGES,
  computePeaks,
  decodeAudioFile,
  effectiveRate,
  exportTrack,
  formatBass,
  formatBytes,
  formatClock,
  formatPitch,
  formatReverb,
  formatSpeed,
  waveBarHeights,
  type ExportFormat,
  type PresetId,
  type SrvValues,
} from "@/lib/audio/engine";
import type { UiStrings } from "@/lib/ui-strings";
import { trackEvent } from "@/lib/analytics";

// The studio: one bounded card carrying all three tool specs (srv-load,
// srv-remix, srv-export) as one instrument. Every visitor-facing word comes
// from UiStrings; every byte of audio stays in the browser.

type LoadState = "empty" | "working" | "success" | "error";
type PreviewState = "idle" | "playing" | "paused";
type ExportState = "idle" | "working" | "done" | "error";
type LoadError = "decode" | "large" | null;

const BAR_COUNT = 132;
const WAVE_W = 660;
const WAVE_H = 72;
const BAR_STEP = WAVE_W / BAR_COUNT;
const BAR_W = 3;

function tpl(t: string, vars: Record<string, string>): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

// Pro gates (the plan's numbers): free caps files at 50 MB, Pro at 200 MB —
// maxFileBytes(pro) picks the active one; Pro also unlocks saving presets.
const FMT_PRO: Record<ExportFormat, boolean> = {
  "mp3-192": false,
  "wav-16": false,
  "wav-24": true,
  "mp3-320": true,
};

type SavedPreset = { id: string; name: string; values: SrvValues };

const SAVED_PRESETS_KEY = "srv:saved-presets";

// Free export quota (mon-impl-1 / D16): the pricing contract's 20 exports a
// month are counted only in this browser — localStorage, reset when the
// calendar month changes. A render past the cap shows the honest upgrade
// prompt (quotaDone) instead of silently rendering.
const FREE_EXPORT_LIMIT = 20;
const QUOTA_KEY = "srv:free-export-count";

function quotaMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}`;
}

function readQuota(): number {
  try {
    const raw = window.localStorage.getItem(QUOTA_KEY);
    if (!raw) return 0;
    const saved = JSON.parse(raw) as { ym?: string; n?: number };
    if (saved.ym !== quotaMonthKey()) return 0;
    return typeof saved.n === "number" && Number.isFinite(saved.n) && saved.n > 0 ? Math.floor(saved.n) : 0;
  } catch {
    return 0;
  }
}

function writeQuota(n: number): void {
  try {
    window.localStorage.setItem(QUOTA_KEY, JSON.stringify({ ym: quotaMonthKey(), n }));
  } catch {
    // Storage unavailable (private mode): the count lives in state only.
  }
}

function quotaResetLabel(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

// Real visitor example: "Carefree" by Kevin MacLeod (incompetech.com),
// licensed CC BY 4.0 — commercial use and adaptation allowed; credited inline.
const EXAMPLE_URL = "/audio/srv-example-carefree.mp3";
const EXAMPLE_FILE_NAME = "carefree-kevin-macleod.mp3";
const EXAMPLE_SRC_URL = "https://incompetech.com/music/royalty-free/";
const EXAMPLE_LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";

export function SrvTool({ strings: s, pro = false }: { strings: UiStrings; pro?: boolean }) {
  const [loadState, setLoadState] = useState<LoadState>("empty");
  const [loadError, setLoadError] = useState<LoadError>(null);
  const [needFile, setNeedFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [decodeMs, setDecodeMs] = useState<number | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>([]);
  const [saveName, setSaveName] = useState("");
  const [exampleBusy, setExampleBusy] = useState(false);
  const [nowTs, setNowTs] = useState(0);

  const [values, setValues] = useState<SrvValues>({ ...PRESET_VALUES[DEFAULT_PRESET] });
  const [preset, setPreset] = useState<PresetId>(DEFAULT_PRESET);
  const [moreOpen, setMoreOpen] = useState(false);

  const [preview, setPreview] = useState<PreviewState>("idle");
  const [pos, setPos] = useState(0);

  const [fmt, setFmt] = useState<ExportFormat>("mp3-192");
  const [exportState, setExportState] = useState<ExportState>("idle");
  const [renderFrac, setRenderFrac] = useState(0);
  const [encodeFrac, setEncodeFrac] = useState(0);
  const [segDone, setSegDone] = useState(0);
  const [segTotal, setSegTotal] = useState(0);
  const [processMs, setProcessMs] = useState<number | null>(null);
  const [encodeMs, setEncodeMs] = useState<number | null>(null);
  const [download, setDownload] = useState<{ url: string; name: string; bytes: number; clock: string } | null>(null);
  const [quotaN, setQuotaN] = useState<number | null>(null);
  const [quotaBlocked, setQuotaBlocked] = useState(false);

  // The month's count reads from this browser after mount (SSR-safe).
  useEffect(() => {
    setQuotaN(readQuota());
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chooseRef = useRef<HTMLButtonElement | null>(null);
  const fmtSelectRef = useRef<HTMLSelectElement | null>(null);
  const liveRef = useRef<LiveGraph | null>(null);
  const abortRef = useRef(false);
  const processStartRef = useRef(0);
  const encodeStartRef = useRef(0);
  const posRef = useRef(0);
  const remixFileRef = useRef<HTMLInputElement | null>(null);
  const exportFileRef = useRef<HTMLInputElement | null>(null);
  const decodeStartRef = useRef(0);
  const pendingRef = useRef<"export" | "play" | null>(null);
  const exampleRef = useRef<"load" | "remix" | "export" | null>(null);
  const valuesRef = useRef(values);
  const fmtRef = useRef(fmt);
  const presetRef = useRef(preset);
  const nameRef = useRef(fileName);

  const dur = buffer ? buffer.duration / effectiveRate(values) : 0;

  // Refs mirror the latest render values so a queued action (pressed while a
  // decode is running) reads what the visitor actually set, not stale state.
  valuesRef.current = values;
  fmtRef.current = fmt;
  presetRef.current = preset;
  nameRef.current = fileName;

  useEffect(() => {
    const g = new LiveGraph();
    liveRef.current = g;
    g.onEnded = () => {
      setPreview("idle");
      posRef.current = 0;
      setPos(0);
    };
    return () => {
      g.setBuffer(null);
      liveRef.current = null;
    };
  }, []);

  // Saved presets are a Pro feature: the list persists in localStorage behind
  // the plan gate (free-first launch renders the save UI only when pro).
  useEffect(() => {
    if (!pro) return;
    try {
      const raw = window.localStorage.getItem(SAVED_PRESETS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedPresets(parsed as SavedPreset[]);
      }
    } catch {
      // malformed storage — start from an empty list
    }
  }, [pro]);

  // Live ticking for the decode seconds and the export stage chips.
  useEffect(() => {
    if (!busy && exportState !== "working") return;
    setNowTs(Date.now());
    const t = window.setInterval(() => setNowTs(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [busy, exportState]);

  const invalidateExport = useCallback(() => {
    setDownload((d) => {
      if (d) URL.revokeObjectURL(d.url);
      return null;
    });
    setExportState("idle");
    setRenderFrac(0);
    setEncodeFrac(0);
    setSegDone(0);
    setSegTotal(0);
    setProcessMs(null);
    setEncodeMs(null);
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      setLoadError(null);
      if (file.size > maxFileBytes(pro)) {
        setLoadState("error");
        setLoadError("large");
        return;
      }
      setBusy(true);
      setLoadState("working");
      decodeStartRef.current = performance.now();
      try {
        const decoded = await decodeAudioFile(file);
        liveRef.current?.setBuffer(decoded.buffer);
        setBuffer(decoded.buffer);
        setPeaks(computePeaks(decoded.buffer, 640));
        setDecodeMs(decoded.ms);
        setFileName(file.name);
        setFileSize(file.size);
        nameRef.current = file.name;
        setLoadState("success");
        setNeedFile(false);
        setMoreOpen(true);
        setPreview("idle");
        posRef.current = 0;
        setPos(0);
        invalidateExport();
        // An action pressed while decoding waited for this buffer — run it now.
        const pending = pendingRef.current;
        const example = exampleRef.current;
        pendingRef.current = null;
        exampleRef.current = null;
        if (pending === "export") void startExport(decoded.buffer);
        else if (pending === "play") startPreview();
        else if (example === "remix") startPreview();
        else if (example === "export") void startExport(decoded.buffer);
      } catch {
        pendingRef.current = null;
        exampleRef.current = null;
        setLoadState("error");
        setLoadError("decode");
        setBuffer(null);
        setPeaks(null);
      } finally {
        setBusy(false);
      }
    },
    [invalidateExport, pro],
  );

  // Real credited example (P18): fetches the bundled CC BY track and runs it
  // through the same pipeline as a visitor's own file.
  const loadExample = (section: "load" | "remix" | "export") => {
    if (busy || exampleBusy) return;
    setNeedFile(false);
    setExampleBusy(true);
    exampleRef.current = section;
    pendingRef.current = null;
    fetch(EXAMPLE_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`example fetch ${r.status}`);
        return r.blob();
      })
      .then((b) => handleFile(new File([b], EXAMPLE_FILE_NAME, { type: "audio/mpeg" })))
      .catch(() => {
        exampleRef.current = null;
        setLoadState("error");
        setLoadError("decode");
      })
      .finally(() => setExampleBusy(false));
  };

  const clearFile = useCallback(() => {
    liveRef.current?.setBuffer(null);
    liveRef.current?.pause();
    setBuffer(null);
    setPeaks(null);
    setFileName("");
    setFileSize(0);
    setDecodeMs(null);
    setLoadState("empty");
    setLoadError(null);
    setBusy(false);
    setPreview("idle");
    posRef.current = 0;
    setPos(0);
    invalidateExport();
    pendingRef.current = null;
    exampleRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (remixFileRef.current) remixFileRef.current.value = "";
    if (exportFileRef.current) exportFileRef.current.value = "";
  }, [invalidateExport]);

  const applyPreset = (id: PresetId) => {
    setPreset(id);
    if (id !== "custom") {
      const v: SrvValues = { ...PRESET_VALUES[id] };
      setValues(v);
      liveRef.current?.setValues(v);
      if (exportState === "done") invalidateExport();
    }
  };

  const setValue = (k: keyof SrvValues, raw: string) => {
    const v = { ...values, [k]: Number(raw) } as SrvValues;
    setValues(v);
    setPreset("custom");
    liveRef.current?.setValues(v);
    if (exportState === "done") invalidateExport();
  };

  const resetValues = () => {
    const base: PresetId = preset === "custom" ? DEFAULT_PRESET : preset;
    const v: SrvValues = { ...PRESET_VALUES[base] };
    setValues(v);
    setPreset(base);
    liveRef.current?.setValues(v);
    if (exportState === "done") invalidateExport();
  };

  const persistSaved = (list: SavedPreset[]) => {
    try {
      window.localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(list));
    } catch {
      // storage blocked — the list stays in memory for this visit
    }
  };

  const saveCurrentPreset = () => {
    const name = saveName.trim();
    if (!name) return;
    const entry: SavedPreset = { id: `saved-${Date.now().toString(36)}`, name, values: { ...values } };
    const next = [...savedPresets.filter((p) => p.name !== name), entry].slice(-12);
    setSavedPresets(next);
    persistSaved(next);
    setSaveName("");
  };

  const applySaved = (p: SavedPreset) => {
    const v: SrvValues = { ...p.values };
    setValues(v);
    setPreset("custom");
    liveRef.current?.setValues(v);
    if (exportState === "done") invalidateExport();
  };

  const deleteSaved = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    persistSaved(next);
  };

  const startPreview = () => {
    const g = liveRef.current;
    if (!g) return;
    const from = posRef.current >= dur - 0.05 ? 0 : posRef.current;
    g.play(from);
    setPreview("playing");
  };

  const togglePlay = () => {
    const g = liveRef.current;
    // While a file is decoding, wait for it instead of erroring (the visitor
    // already chose a file — the press plays the moment it is ready).
    if (busy) {
      pendingRef.current = pendingRef.current === "play" ? null : "play";
      return;
    }
    if (!g || !buffer) {
      setNeedFile(true);
      chooseRef.current?.focus();
      return;
    }
    if (preview === "playing") {
      g.pause();
      posRef.current = g.position();
      setPos(g.position());
      setPreview("paused");
    } else {
      startPreview();
    }
  };

  useEffect(() => {
    if (preview !== "playing") return;
    let raf = 0;
    let last = -1;
    const tick = () => {
      const g = liveRef.current;
      if (g) {
        const p = g.position();
        posRef.current = p;
        if (Math.abs(p - last) > 0.05) {
          last = p;
          setPos(p);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [preview]);

  const seekTo = useCallback(
    (clientX: number, el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      const p = frac * dur;
      posRef.current = p;
      setPos(p);
      liveRef.current?.seek(p);
      setPreview((st) => (st === "playing" ? "playing" : "paused"));
    },
    [dur],
  );

  const onWavePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!buffer) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekTo(e.clientX, e.currentTarget);
  };

  const onWavePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!buffer || e.buttons !== 1) return;
    seekTo(e.clientX, e.currentTarget);
  };

  const onWaveKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!buffer) return;
    let p = posRef.current;
    if (e.key === "ArrowLeft") p -= 5;
    else if (e.key === "ArrowRight") p += 5;
    else if (e.key === "Home") p = 0;
    else if (e.key === "End") p = Math.max(0, dur - 0.1);
    else return;
    e.preventDefault();
    p = Math.max(0, Math.min(p, Math.max(0, dur - 0.02)));
    posRef.current = p;
    setPos(p);
    liveRef.current?.seek(p);
  };

  const bars = useMemo(() => {
    if (!buffer || !peaks) return [];
    return waveBarHeights(peaks, buffer, effectiveRate(values), BAR_COUNT);
  }, [buffer, peaks, values]);

  const barEls = (fill: string) =>
    bars.map((h, i) => {
      const bh = 4 + h * (WAVE_H - 10);
      return <rect key={i} x={i * BAR_STEP} y={WAVE_H - bh} width={BAR_W} height={bh} rx={1.5} fill={fill} />;
    });

  // ---- export ----

  const isMp3 = fmt === "mp3-192" || fmt === "mp3-320";
  const fmtLabel: Record<ExportFormat, string> = {
    "mp3-192": s.fmtMp3192,
    "wav-16": s.fmtWav16,
    "wav-24": s.fmtWav24,
    "mp3-320": s.fmtMp3320,
  };
  const proLocked = FMT_PRO[fmt] && !pro;

  const triggerDownload = () => {
    if (!download) return;
    trackEvent("export", { format: fmtRef.current, bytes: download.bytes });
    const a = document.createElement("a");
    a.href = download.url;
    a.download = download.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const primaryClick = () => {
    // A press while a chosen file is still decoding waits for it (B-fix: the
    // run's file registers, decodes, then the queued export runs).
    if (busy) {
      pendingRef.current = "export";
      return;
    }
    if (!buffer) {
      setNeedFile(true);
      chooseRef.current?.focus();
      return;
    }
    if (proLocked) {
      fmtSelectRef.current?.focus();
      return;
    }
    if (exportState === "working") return;
    if (exportState === "done" && download) {
      triggerDownload();
      return;
    }
    void startExport();
  };

  async function startExport(buf?: AudioBuffer) {
    const b = buf ?? buffer;
    const curFmt = fmtRef.current;
    if (!b) return;
    if (FMT_PRO[curFmt] && !pro) return;
    // Free cap: a render past 20 this month shows the upgrade prompt instead
    // of silently rendering (mon-accept-1). Covers the button and the
    // queued/example render paths alike.
    if (!pro && readQuota() >= FREE_EXPORT_LIMIT) {
      setQuotaN(readQuota());
      setQuotaBlocked(true);
      return;
    }
    abortRef.current = false;
    setRenderFrac(0);
    setEncodeFrac(0);
    setSegDone(0);
    setSegTotal(0);
    setProcessMs(null);
    setEncodeMs(null);
    setDownload(null);
    processStartRef.current = performance.now();
    encodeStartRef.current = 0;
    setExportState("working");
    trackEvent("task_start", { format: curFmt });
    try {
      const outcome = await exportTrack(b, valuesRef.current, curFmt, {
        onProcess: (f) => {
          setRenderFrac(f);
          if (f >= 1) setProcessMs(performance.now() - processStartRef.current);
        },
        onEncode: (f) => {
          if (encodeStartRef.current === 0) encodeStartRef.current = performance.now();
          setEncodeFrac(f);
          if (f >= 1) setEncodeMs(performance.now() - encodeStartRef.current);
        },
        onSegment: (d, t) => {
          setSegDone(d);
          setSegTotal(t);
        },
        aborted: () => abortRef.current,
      });
      const base =
        nameRef.current
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-z0-9-_ ]/gi, "")
          .trim()
          .replace(/\s+/g, "-")
          .toLowerCase() || "track";
      const clock = formatClock(b.duration / effectiveRate(valuesRef.current));
      setDownload({
        url: URL.createObjectURL(outcome.blob),
        name: `${base}-${presetRef.current === "custom" ? "custom" : presetRef.current}.${outcome.ext}`,
        bytes: outcome.bytes,
        clock,
      });
      setExportState("done");
      trackEvent("task_complete", { format: curFmt, seconds: clock });
      // Count the month's free exports locally (D16): one per finished render.
      if (!pro) {
        const used = readQuota() + 1;
        writeQuota(used);
        setQuotaN(used);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setExportState("idle");
        return;
      }
      setExportState("error");
    }
  }

  const primaryReady = exportState !== "working" && buffer != null && !proLocked;
  const primaryLabel = !buffer
    ? s.renderNotReadyFile
    : proLocked
      ? tpl(s.renderNotReadyPro, { fmt: fmtLabel[fmt] })
      : exportState === "working"
        ? s.renderWorking
        : exportState === "done"
          ? isMp3
            ? s.downloadMp3
            : s.downloadWav
          : isMp3
            ? s.renderReadyMp3
            : s.renderReadyWav;

  const exportRootState = proLocked || (quotaBlocked && !pro)
    ? "error"
    : exportState === "done"
      ? "success"
      : exportState === "working"
        ? "working"
        : exportState === "error"
          ? "error"
          : "idle";

  const pctOverall = exportState === "done" ? 100 : Math.min(99, Math.round(renderFrac * 60 + encodeFrac * 40));
  const statusText =
    exportState === "done" && download
      ? tpl(s.doneLine, { size: formatBytes(download.bytes), clock: download.clock })
      : exportState === "error"
        ? s.errorRender
        : renderFrac < 1 && segTotal > 0
          ? tpl(s.statusRendering, {
              i: String(Math.min(segDone + 1, segTotal)),
              n: String(segTotal),
              pct: String(pctOverall),
            })
          : exportState === "working"
            ? tpl(s.statusEncoding, { pct: String(pctOverall) })
            : "";

  const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;
  const waveMax = Math.max(1, Math.round(dur));
  const clockText = tpl(s.clockOf, { pos: formatClock(pos), dur: formatClock(dur) });

  const capMb = String(Math.round(maxFileBytes(pro) / (1024 * 1024)));
  const fmtOptions: ExportFormat[] = ["mp3-192", "wav-16", "wav-24", "mp3-320"];

  return (
    <section className="srv" id="tool" aria-label={s.toolRegionLabel}>
      <div
        data-capability="srv-load"
        data-instrument
        data-operation="tool-spec"
        data-state={busy ? "working" : needFile && !buffer && !loadError ? "error" : loadState}
      >
        <label
          htmlFor="srv-file-input"
          className={buffer ? "srv-file" : "srv-drop"}
          data-drag={dragging || undefined}
          data-busy={busy || undefined}
          data-tool-output={buffer ? "loaded-file" : undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
        >
          <input
            ref={fileInputRef}
            className="srv-file-input"
            id="srv-file-input" type="file" tabIndex={-1}
            data-tool-input="audio-file"
            accept=".mp3,.wav,.ogg,.oga,.m4a,.mp4,.flac,audio/*"
            aria-label={s.fileInputAria}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              const input = e.target;
              setTimeout(() => { input.value = ""; }, 0);
            }}
          />
          {buffer ? (
            <>
              <span className="srv-file-body">
                <span className="srv-file-name">{fileName}</span>
                <span className="srv-file-sub">
                  {formatClock(buffer.duration)} · {formatBytes(fileSize)}
                </span>
              </span>
              <button
                type="button"
                className="srv-textlink srv-replace"
                aria-controls="srv-file-input"
                data-jtbd-action=""
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                {s.replaceFile}
              </button>
              <button
                type="button"
                className="srv-textlink srv-remove"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  clearFile();
                }}
              >
                {s.removeFile}
              </button>
            </>
          ) : (
            <span className="srv-drop-body">
              <svg className="srv-drop-icon" width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 3v12m0-12 4 4m-4-4-4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="srv-drop-title">{s.dropTitle}</span>
              <span className="srv-drop-hint">{tpl(s.dropHint, { mb: capMb })}</span>
              <span className="srv-drop-row">
                <span className="srv-drop-or">{s.dropOr}</span>
                <button
                  type="button"
                  className="srv-choose"
                  ref={chooseRef}
                  aria-controls="srv-file-input"
                  data-jtbd-action=""
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!buffer) setNeedFile(true);
                    fileInputRef.current?.click();
                  }}
                >
                  {s.dropButton}
                </button>
              </span>
            </span>
          )}
        </label>
        {needFile && !buffer && !busy && !loadError ? (
          <p className="srv-error" role="alert">
            {s.renderNotReadyFile}
          </p>
        ) : null}
        {busy ? (
          <p className="srv-loading" role="status">
            {s.decoding} {s.decodingHint}
            <span className="srv-loading-time" aria-hidden="true" data-decode-seconds>
              {" · "}
              {((nowTs - decodeStartRef.current) / 1000).toFixed(1)}
              {s.secondsTag}
            </span>
          </p>
        ) : null}
        {loadError ? (
          <p className="srv-error" role="alert">
            {loadError === "large" ? tpl(s.errorTooLarge, { mb: capMb }) : `${s.errorDecodeTitle} — ${s.errorDecodeBody}`}
          </p>
        ) : null}
        <div className="srv-example">
          <button
            type="button"
            className="srv-example-btn"
            data-shipsite-example
            onClick={() => loadExample("load")}
          >
            {exampleBusy ? s.exampleLoading : s.exampleTry}
          </button>
          <p className="srv-credit" data-shipsite-example-credit>
            {s.exampleCreditLoad}{" "}
            <a href={EXAMPLE_SRC_URL} target="_blank" rel="noreferrer">
              {s.exampleTrack}
            </a>
            {" — by "}
            {s.exampleArtist} ·{" "}
            <a href={EXAMPLE_LICENCE_URL} target="_blank" rel="noreferrer">
              {s.exampleLicence}
            </a>
          </p>
        </div>
      </div>

      <div className="srv-remix" data-capability="srv-remix" data-instrument data-operation="tool-spec" data-state={buffer ? "success" : "idle"}>
        <div className="srv-mini">
          <input
            ref={remixFileRef}
            className="srv-file-input"
            id="srv-file-remix"
            type="file"
            data-tool-input="audio-file"
            accept=".mp3,.wav,.ogg,.oga,.m4a,.mp4,.flac,audio/*"
            aria-label={s.fileInputAria}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              const input = e.target;
              setTimeout(() => {
                input.value = "";
              }, 0);
            }}
          />
          <button type="button" className="srv-textlink" onClick={() => remixFileRef.current?.click()}>
            {buffer ? s.replaceFile : s.dropButton}
          </button>
          <span className="srv-mini-name">{buffer ? `${fileName} · ${formatBytes(fileSize)}` : ""}</span>
        </div>
        <div className="srv-transport" data-transport data-state={preview}>
          <button
            type="button"
            className={preview === "playing" ? "srv-play is-playing" : "srv-play"}
            onClick={togglePlay}
            aria-label={preview === "playing" ? s.pause : s.playPreview}
            aria-disabled={!buffer || undefined}
          >
            {preview === "playing" ? (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <rect x="2" y="1.5" width="3.4" height="11" rx="1" fill="currentColor" />
                <rect x="8.6" y="1.5" width="3.4" height="11" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3 1.8v10.4L12 7 3 1.8Z" fill="currentColor" />
              </svg>
            )}
            {preview === "playing" ? s.pause : s.playPreview}
          </button>
          <div className="srv-wave-wrap">
            <div
              className="srv-wave"
              role="slider"
              tabIndex={buffer ? 0 : -1}
              aria-label={s.waveAria}
              aria-valuemin={0}
              aria-valuemax={waveMax}
              aria-valuenow={Math.round(pos)}
              aria-valuetext={clockText}
              onPointerDown={onWavePointerDown}
              onPointerMove={onWavePointerMove}
              onKeyDown={onWaveKeyDown}
            >
              <svg className="srv-wave-svg" viewBox={`0 0 ${WAVE_W} ${WAVE_H}`} preserveAspectRatio="none" aria-hidden="true">
                {barEls("var(--wave-rest)")}
              </svg>
              <div className="srv-wave-played" style={{ width: `${pct}%` }}>
                <svg className="srv-wave-svg" viewBox={`0 0 ${WAVE_W} ${WAVE_H}`} preserveAspectRatio="none" aria-hidden="true">
                  {barEls("var(--accent)")}
                </svg>
              </div>
              <div className="srv-wave-head" style={{ left: `${pct}%` }} aria-hidden="true" />
            </div>
            <p className="srv-time">
              <span>{formatClock(pos)}</span>
              <span aria-hidden="true">/</span>
              <span>{formatClock(dur)}</span>
            </p>
          </div>
        </div>
        <div className="srv-controls">
          <div className="srv-chiprow" role="group" aria-label={s.presetChipAria}>
            <button type="button" className="srv-chipbtn" data-preset-chip="slowed-reverb" aria-pressed={preset === "slowed-reverb"} onClick={() => applyPreset("slowed-reverb")}>
              {s.presetSlowed}
            </button>
            <button type="button" className="srv-chipbtn" data-preset-chip="nightcore" aria-pressed={preset === "nightcore"} onClick={() => applyPreset("nightcore")}>
              {s.presetNightcore}
            </button>
            <button type="button" className="srv-chipbtn" data-preset-chip="sped-up" aria-pressed={preset === "sped-up"} onClick={() => applyPreset("sped-up")}>
              {s.presetSpedUp}
            </button>
            <button type="button" className="srv-chipbtn" data-preset-chip="daycore" aria-pressed={preset === "daycore"} onClick={() => applyPreset("daycore")}>
              {s.presetDaycore}
            </button>
            <button type="button" className="srv-chipbtn" data-preset-chip="bass-boost" aria-pressed={preset === "bass-boost"} onClick={() => applyPreset("bass-boost")}>
              {s.presetBassBoost}
            </button>
          </div>
          {pro ? (
            <div className="srv-save">
              <div className="srv-save-row">
                <label className="srv-label" htmlFor="srv-save-name">
                  {s.savePresetLabel}
                </label>
                <input
                  id="srv-save-name"
                  className="srv-save-input"
                  type="text"
                  value={saveName}
                  maxLength={40}
                  placeholder={s.savePresetPlaceholder}
                  onChange={(e) => setSaveName(e.target.value)}
                />
                <button type="button" className="srv-choose" onClick={saveCurrentPreset} disabled={!saveName.trim()}>
                  {s.savePreset}
                </button>
              </div>
              {savedPresets.length > 0 ? (
                <div className="srv-chiprow" role="group" aria-label={s.savedPresetsLabel}>
                  {savedPresets.map((p) => (
                    <span key={p.id} className="srv-saved">
                      <button type="button" className="srv-chipbtn" data-saved-preset={p.id} onClick={() => applySaved(p)}>
                        {p.name}
                      </button>
                      <button
                        type="button"
                        className="srv-saved-del"
                        aria-label={tpl(s.deletePresetAria, { name: p.name })}
                        onClick={() => deleteSaved(p.id)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="srv-row">
            <label className="srv-label" htmlFor="srv-preset">
              {s.presetLabel}
            </label>
            <select
              id="srv-preset"
              data-tool-input="srv-preset"
              data-preset
              value={preset}
              onChange={(e) => applyPreset(e.target.value as PresetId)}
            >
              <option value="slowed-reverb">{s.presetSlowed}</option>
              <option value="nightcore">{s.presetNightcore}</option>
              <option value="sped-up">{s.presetSpedUp}</option>
              <option value="daycore">{s.presetDaycore}</option>
              <option value="bass-boost">{s.presetBassBoost}</option>
              <option value="custom">{s.presetCustom}</option>
            </select>
          </div>
          <button
            type="button"
            className="srv-more-toggle"
            aria-expanded={moreOpen}
            aria-controls="srv-more"
            onClick={() => setMoreOpen((v) => !v)}
          >
            {moreOpen ? s.hideOptions : s.moreOptions}
          </button>
          <div className="srv-more" id="srv-more" hidden={!moreOpen}>
            <div className="srv-more-head">
              <button type="button" className="srv-reset" onClick={resetValues}>
                {s.reset}
              </button>
            </div>
            <div className="srv-slider">
              <label htmlFor="srv-speed">{s.speedLabel}</label>
              <input
                id="srv-speed"
                type="range"
                data-tool-input="srv-speed"
                min={SLIDER_RANGES.speed.min}
                max={SLIDER_RANGES.speed.max}
                step={SLIDER_RANGES.speed.step}
                value={values.speed}
                onChange={(e) => setValue("speed", e.target.value)}
              />
              <output data-value-speed>{formatSpeed(values.speed)}</output>
            </div>
            <div className="srv-slider">
              <label htmlFor="srv-pitch">{s.pitchLabel}</label>
              <input
                id="srv-pitch"
                type="range"
                data-tool-input="srv-pitch"
                min={SLIDER_RANGES.pitch.min}
                max={SLIDER_RANGES.pitch.max}
                step={SLIDER_RANGES.pitch.step}
                value={values.pitch}
                onChange={(e) => setValue("pitch", e.target.value)}
              />
              <output data-value-pitch>{formatPitch(values.pitch)}</output>
            </div>
            <div className="srv-slider">
              <label htmlFor="srv-reverb">{s.reverbLabel}</label>
              <input
                id="srv-reverb"
                type="range"
                data-tool-input="srv-reverb"
                min={SLIDER_RANGES.reverb.min}
                max={SLIDER_RANGES.reverb.max}
                step={SLIDER_RANGES.reverb.step}
                value={values.reverb}
                onChange={(e) => setValue("reverb", e.target.value)}
              />
              <output data-value-reverb>{formatReverb(values.reverb)}</output>
            </div>
            <div className="srv-slider">
              <label htmlFor="srv-bass">{s.bassLabel}</label>
              <input
                id="srv-bass"
                type="range"
                data-tool-input="srv-bass"
                min={SLIDER_RANGES.bass.min}
                max={SLIDER_RANGES.bass.max}
                step={SLIDER_RANGES.bass.step}
                value={values.bass}
                onChange={(e) => setValue("bass", e.target.value)}
              />
              <output data-value-bass>{formatBass(values.bass)}</output>
            </div>
          </div>
        </div>
        <div className="srv-example">
          <button type="button" className="srv-example-btn" data-shipsite-example onClick={() => loadExample("remix")}>
            {exampleBusy ? s.exampleLoading : s.exampleListen}
          </button>
          <p className="srv-credit" data-shipsite-example-credit>
            {s.exampleCreditRemix}{" "}
            <a href={EXAMPLE_SRC_URL} target="_blank" rel="noreferrer">
              {s.exampleTrack}
            </a>
            {" — by "}
            {s.exampleArtist} ·{" "}
            <a href={EXAMPLE_LICENCE_URL} target="_blank" rel="noreferrer">
              {s.exampleLicence}
            </a>
          </p>
        </div>
      </div>

      <div className="srv-export" data-capability="srv-export" data-instrument data-operation="tool-spec" data-state={exportRootState}>
        <div className="srv-mini">
          <input
            ref={exportFileRef}
            className="srv-file-input"
            id="srv-file-export"
            type="file"
            data-tool-input="audio-file"
            accept=".mp3,.wav,.ogg,.oga,.m4a,.mp4,.flac,audio/*"
            aria-label={s.fileInputAria}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              const input = e.target;
              setTimeout(() => {
                input.value = "";
              }, 0);
            }}
          />
          <button type="button" className="srv-textlink" onClick={() => exportFileRef.current?.click()}>
            {buffer ? s.replaceFile : s.dropButton}
          </button>
          <span className="srv-mini-name">{buffer ? `${fileName} · ${formatBytes(fileSize)}` : ""}</span>
        </div>
        <div className="srv-export-row">
          <>
                <label className="srv-label" htmlFor="srv-fmt">
            {s.fmtLabel}
          </label>
          <select
            ref={fmtSelectRef}
            id="srv-fmt"
            data-tool-input="srv-fmt"
            data-fmt
            value={fmt}
            onChange={(e) => {
              setFmt(e.target.value as ExportFormat);
              if (exportState === "done" || exportState === "error") invalidateExport();
            }}
          >
            {fmtOptions.map((f) => (
              <option key={f} value={f}>
                {fmtLabel[f]}
                {FMT_PRO[f] && !pro ? ` — ${s.fmtProTag}` : ""}
              </option>
            ))}
          </select>
          </>
          <button
            type="button"
            data-jtbd-action
            className="btn-primary srv-primary"
            data-notready={!primaryReady || undefined}
            onClick={primaryClick}
          >
            {primaryLabel}
          </button>
        </div>
        {!pro && quotaN != null ? (
          <p className="srv-quota">
            {tpl(s.quotaUsed, { n: String(quotaN) })} · {tpl(s.quotaResets, { date: quotaResetLabel() })}
          </p>
        ) : null}
        {proLocked ? <p className="srv-pro-note" data-tool-error>{s.proNote}</p> : null}
        {!proLocked && quotaBlocked && !pro ? (
          <p className="srv-pro-note" data-tool-error>{s.quotaDone}</p>
        ) : null}
        {exportState !== "idle" ? (
          <div className="srv-progress" data-export data-state={exportState === "done" ? "done" : exportState === "working" ? "working" : "error"}>
            <div className="srv-chips">
              <span className="srv-chip" data-done={decodeMs != null ? "true" : "false"}>
                {s.stageDecode}
                {decodeMs != null ? ` · ${(decodeMs / 1000).toFixed(1)}${s.secondsTag}` : ""}
              </span>
              <span
                className="srv-chip"
                data-done={processMs != null ? "true" : "false"}
                data-live={exportState === "working" && processMs == null ? "true" : undefined}
              >
                {s.stageProcess}
                {processMs != null
                  ? ` · ${(processMs / 1000).toFixed(1)}${s.secondsTag}`
                  : exportState === "working"
                    ? ` · ${((nowTs - processStartRef.current) / 1000).toFixed(1)}${s.secondsTag}`
                    : ""}
              </span>
              <span
                className="srv-chip"
                data-done={encodeMs != null ? "true" : "false"}
                data-live={exportState === "working" && processMs != null && encodeMs == null && encodeStartRef.current > 0 ? "true" : undefined}
              >
                {s.stageEncode}
                {encodeMs != null
                  ? ` · ${(encodeMs / 1000).toFixed(1)}${s.secondsTag}`
                  : encodeStartRef.current > 0
                    ? ` · ${((nowTs - encodeStartRef.current) / 1000).toFixed(1)}${s.secondsTag}`
                    : ""}
              </span>
            </div>
            <div className="srv-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctOverall} aria-label={s.progressLabel}>
              <div className="srv-bar-fill" style={{ width: `${pctOverall}%` }} />
            </div>
            <p className="srv-status" aria-live="polite">
              {statusText}
            </p>
          </div>
        ) : null}
        <div className="srv-example">
          <button type="button" className="srv-example-btn" data-shipsite-example onClick={() => loadExample("export")}>
            {exampleBusy ? s.exampleLoading : s.exampleRender}
          </button>
          <p className="srv-credit" data-shipsite-example-credit>
            {s.exampleCreditExport}{" "}
            <a href={EXAMPLE_SRC_URL} target="_blank" rel="noreferrer">
              {s.exampleTrack}
            </a>
            {" — by "}
            {s.exampleArtist} ·{" "}
            <a href={EXAMPLE_LICENCE_URL} target="_blank" rel="noreferrer">
              {s.exampleLicence}
            </a>
          </p>
        </div>
      </div>

      <p className="srv-privacy">{s.privacyLine}</p>
    </section>
  );
}
