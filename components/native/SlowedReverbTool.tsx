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
  decodeAudioFile,
  encodeMp3,
  encodeWav,
  exportBaseName,
  formatDuration,
  getAudioContext,
  makeImpulse,
  peaksOf,
  renderSlowed,
} from "@/lib/audio/engine";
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

export default function SlowedReverbTool({
  strings,
  variant = SLOWED_VARIANT,
}: {
  strings: UiStrings;
  variant?: ToolVariant;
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
  const fileDurationRef = useRef(0);
  const playingRef = useRef(false);

  const durationNow = useCallback(() => {
    const fd = fileDurationRef.current;
    return modeRef.current === "slowed" ? fd / speedRef.current : fd;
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

  const startAt = useCallback(
    (posOut: number) => {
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
    [durationNow, stopSource],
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
    [stopSource, t],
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
      const rendered = await renderSlowed(buffer, { speed, reverbPct: reverb, bassDb: bass });
      setStage("encode");
      let blob: Blob;
      let ext: string;
      let fmtLabel: string;
      if (format === "wav") {
        blob = encodeWav(rendered);
        ext = "wav";
        fmtLabel = "WAV";
      } else {
        const kbps = format === "mp3-192" ? 192 : 320;
        blob = await encodeMp3(rendered, kbps, (fraction) => setPct(Math.round(fraction * 100)));
        ext = "mp3";
        fmtLabel = `MP3 ${kbps} kbps`;
      }
      const name = `${exportBaseName(fileName, variant.suffix)}.${ext}`;
      if (downloadUrlRef.current) URL.revokeObjectURL(downloadUrlRef.current);
      const url = URL.createObjectURL(blob);
      downloadUrlRef.current = url;
      setDownload({ url, name, label: ext === "wav" ? t.primaryWav : t.primaryMp3 });
      setStale(false);
      // Best effort: where the browser still honours a programmatic click
      // after the async render, the file saves at once. Where it does not
      // (WebKit drops the expired activation), the success state below
      // offers the same file as a real link the visitor clicks.
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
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
      setPhase("success");
      trackEvent("sr-export", {
        format: ext,
        kbps: format === "wav" ? undefined : format === "mp3-192" ? 192 : 320,
        tool: variant.id,
        seconds: Math.round((performance.now() - startedAt) / 1000),
      });
    } catch {
      setStage(null);
      setPct(null);
      setPhase("error");
      setErrorLine(t.errorExport);
    }
  }, [bass, fileName, format, phase, reverb, speed, t, variant]);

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
  const duration = fileDuration > 0 ? (mode === "slowed" ? fileDuration / speed : fileDuration) : 0;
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
    <>
    <section
      className="card tool-card"
      id="tool"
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
          <div className="slider-row">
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
            <div className="slider-row">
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
            <div className="slider-row">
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
                setFormat(e.target.value as ExportFormat);
                setStale(true);
              }}
            >
              <option value="wav">{t.formatOptionWav}</option>
              <option value="mp3">{t.formatOptionMp3_320}</option>
              <option value="mp3-192">{t.formatOptionMp3_192}</option>
            </select>
          </label>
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
    </section>
    <div className="tool-under">
      <p className="sample-line">
        {t.trySampleLead}{" "}
        <button type="button" className="link-quiet" data-shipsite-example="" onClick={loadSample}>
          {t.trySampleLink}
        </button>
        <span className="sample-credit" data-shipsite-example-credit="">{t.sampleCredit}</span>
      </p>
      <p className="tool-privacy">{t.dropzonePrivacy}</p>
    </div>
    </>
  );
}
