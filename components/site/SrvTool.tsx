"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_PRESET,
  FREE_MAX_FILE_BYTES,
  LiveGraph,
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chooseRef = useRef<HTMLButtonElement | null>(null);
  const fmtSelectRef = useRef<HTMLSelectElement | null>(null);
  const liveRef = useRef<LiveGraph | null>(null);
  const abortRef = useRef(false);
  const processStartRef = useRef(0);
  const encodeStartRef = useRef(0);
  const posRef = useRef(0);

  const dur = buffer ? buffer.duration / effectiveRate(values) : 0;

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
      if (file.size > FREE_MAX_FILE_BYTES) {
        setLoadState("error");
        setLoadError("large");
        return;
      }
      setBusy(true);
      setLoadState("working");
      try {
        const decoded = await decodeAudioFile(file);
        liveRef.current?.setBuffer(decoded.buffer);
        setBuffer(decoded.buffer);
        setPeaks(computePeaks(decoded.buffer, 640));
        setDecodeMs(decoded.ms);
        setFileName(file.name);
        setFileSize(file.size);
        setLoadState("success");
        setNeedFile(false);
        setMoreOpen(true);
        setPreview("idle");
        posRef.current = 0;
        setPos(0);
        invalidateExport();
      } catch {
        setLoadState("error");
        setLoadError("decode");
        setBuffer(null);
        setPeaks(null);
      } finally {
        setBusy(false);
      }
    },
    [invalidateExport],
  );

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
    if (fileInputRef.current) fileInputRef.current.value = "";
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

  const togglePlay = () => {
    const g = liveRef.current;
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
      const from = posRef.current >= dur - 0.05 ? 0 : posRef.current;
      g.play(from);
      setPreview("playing");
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
  const fmtPro: Record<ExportFormat, boolean> = {
    "mp3-192": false,
    "wav-16": false,
    "wav-24": true,
    "mp3-320": true,
  };
  const fmtLabel: Record<ExportFormat, string> = {
    "mp3-192": s.fmtMp3192,
    "wav-16": s.fmtWav16,
    "wav-24": s.fmtWav24,
    "mp3-320": s.fmtMp3320,
  };
  const proLocked = fmtPro[fmt] && !pro;

  const triggerDownload = () => {
    if (!download) return;
    const a = document.createElement("a");
    a.href = download.url;
    a.download = download.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const primaryClick = () => {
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

  async function startExport() {
    const g = liveRef.current;
    if (!buffer || proLocked) return;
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
    try {
      const outcome = await exportTrack(buffer, values, fmt, {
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
        fileName
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-z0-9-_ ]/gi, "")
          .trim()
          .replace(/\s+/g, "-")
          .toLowerCase() || "track";
      const clock = formatClock(buffer.duration / effectiveRate(values));
      setDownload({
        url: URL.createObjectURL(outcome.blob),
        name: `${base}-${preset === "custom" ? "custom" : preset}.${outcome.ext}`,
        bytes: outcome.bytes,
        clock,
      });
      setExportState("done");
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

  const exportRootState = proLocked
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

  const fmtOptions: ExportFormat[] = ["mp3-192", "wav-16", "wav-24", "mp3-320"];

  return (
    <section className="srv" data-instrument id="tool" aria-label={s.toolRegionLabel}>
      <div data-capability="srv-load" data-operation="tool-spec" data-state={needFile && !buffer ? "error" : loadState}>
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
              <span className="srv-drop-hint">{s.dropHint}</span>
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
          </p>
        ) : null}
        {loadError ? (
          <p className="srv-error" role="alert">
            {loadError === "large" ? s.errorTooLarge : `${s.errorDecodeTitle} — ${s.errorDecodeBody}`}
          </p>
        ) : null}
      </div>

      <div className="srv-remix" data-capability="srv-remix" data-operation="tool-spec" data-state={buffer ? "success" : "idle"}>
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
      </div>

      <div className="srv-export" data-capability="srv-export" data-operation="tool-spec" data-state={exportRootState}>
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
                {fmtPro[f] && !pro ? ` — ${s.fmtProTag}` : ""}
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
        {proLocked ? <p className="srv-pro-note" data-tool-error>{s.proNote}</p> : null}
        {exportState !== "idle" ? (
          <div className="srv-progress" data-export data-state={exportState === "done" ? "done" : exportState === "working" ? "working" : "error"}>
            <div className="srv-chips">
              <span className="srv-chip" data-done={decodeMs != null ? "true" : "false"}>
                {s.stageDecode}
                {decodeMs != null ? ` · ${(decodeMs / 1000).toFixed(1)}${s.secondsTag}` : ""}
              </span>
              <span className="srv-chip" data-done={processMs != null ? "true" : "false"}>
                {s.stageProcess}
                {processMs != null ? ` · ${(processMs / 1000).toFixed(1)}${s.secondsTag}` : ""}
              </span>
              <span className="srv-chip" data-done={encodeMs != null ? "true" : "false"}>
                {s.stageEncode}
                {encodeMs != null ? ` · ${(encodeMs / 1000).toFixed(1)}${s.secondsTag}` : ""}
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
      </div>

      <p className="srv-privacy">{s.privacyLine}</p>
    </section>
  );
}
