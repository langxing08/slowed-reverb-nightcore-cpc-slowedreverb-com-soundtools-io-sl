// Per-page tool presets. The site's five tools share one in-browser engine
// (components/native/SlowedReverbTool.tsx); a variant locks the preset a
// page sells — the owner's rule is one page, one tool — and renames the
// tool's own words. The slowed + reverb maker is the default variant, so the
// home page's tool keeps its exact behaviour. The ids, file inputs and
// expected readouts mirror tool-specs.json, which QA replays.

import type { UiStrings } from "@/lib/ui-strings";

export type Range = { min: number; max: number; step: number };

export type ToolVariant = {
  /** data-capability / data-tool-root — the id QA's acceptance replays against. */
  id: string;
  /** The file input's id and data-tool-input ("ncfile" in tool-specs.json). */
  fileInputId: string;
  /** Prefix for this page's control ids, so pages never share DOM ids. */
  controlPrefix: string;
  /** Suffix for exported filenames ("song-nightcore.mp3"). */
  suffix: string;
  defaults: {
    speed: number;
    reverb: number;
    bass: number;
    pitch: number;
    fadeIn: number;
    fadeOut: number;
    trimStart: number;
    trimEnd: number;
  };
  speedRange: Range;
  /** null hides the control for this tool. */
  reverbRange: Range | null;
  bassRange: Range | null;
  /** The fine-tune families (parity T2): free and open on every tool. */
  pitchRange: Range;
  fadeRange: Range;
  defaultFormat: "wav" | "mp3";
  /** Overrides of the shared tool strings for this page's tool. */
  strings: Partial<UiStrings>;
};

const PITCH_RANGE: Range = { min: -6, max: 6, step: 1 };
const FADE_RANGE: Range = { min: 0, max: 15, step: 0.5 };

export const SLOWED_VARIANT: ToolVariant = {
  id: "sr-slowed-reverb",
  fileInputId: "srfile",
  controlPrefix: "sr",
  suffix: "-slowed-reverb",
  defaults: { speed: 0.8, reverb: 40, bass: 0, pitch: 0, fadeIn: 0, fadeOut: 0, trimStart: 0, trimEnd: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  pitchRange: PITCH_RANGE,
  fadeRange: FADE_RANGE,
  defaultFormat: "wav",
  strings: {},
};

export const NIGHTCORE_VARIANT: ToolVariant = {
  id: "sr-nightcore",
  fileInputId: "ncfile",
  controlPrefix: "nc",
  suffix: "-nightcore",
  defaults: { speed: 1.25, reverb: 0, bass: 0, pitch: 0, fadeIn: 0, fadeOut: 0, trimStart: 0, trimEnd: 0 },
  speedRange: { min: 1, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: null,
  pitchRange: PITCH_RANGE,
  fadeRange: FADE_RANGE,
  defaultFormat: "mp3",
  strings: {
    toolTitle: "Nightcore maker",
    toolCardAria: "Nightcore maker",
    abSlowed: "Nightcore",
    abGroupAria: "Compare the original with the nightcore version",
    fileReadyLine: "Ready to speed up. Preview below, then download.",
    lineRendering: "Rendering the nightcore audio…",
    resultLine:
      "Saved {file} — {speed}x nightcore speed, {reverb}% reverb, {duration}, {format}.",
  },
};

export const SPED_UP_VARIANT: ToolVariant = {
  id: "sr-sped-up",
  fileInputId: "sufile",
  controlPrefix: "su",
  suffix: "-sped-up",
  defaults: { speed: 1.2, reverb: 0, bass: 0, pitch: 0, fadeIn: 0, fadeOut: 0, trimStart: 0, trimEnd: 0 },
  speedRange: { min: 1, max: 1.5, step: 0.01 },
  reverbRange: null,
  bassRange: null,
  pitchRange: PITCH_RANGE,
  fadeRange: FADE_RANGE,
  defaultFormat: "mp3",
  strings: {
    toolTitle: "Sped up song maker",
    toolCardAria: "Sped up song maker",
    abSlowed: "Sped up",
    abGroupAria: "Compare the original with the sped up version",
    fileReadyLine: "Ready to speed up. Preview below, then download.",
    lineRendering: "Rendering the sped up audio…",
    resultLine: "Saved {file} — {speed}x speed, {duration}, {format}.",
  },
};

export const DAYCORE_VARIANT: ToolVariant = {
  id: "sr-daycore",
  fileInputId: "dcfile",
  controlPrefix: "dc",
  suffix: "-daycore",
  defaults: { speed: 0.75, reverb: 0, bass: 0, pitch: 0, fadeIn: 0, fadeOut: 0, trimStart: 0, trimEnd: 0 },
  speedRange: { min: 0.5, max: 1, step: 0.01 },
  reverbRange: null,
  bassRange: null,
  pitchRange: PITCH_RANGE,
  fadeRange: FADE_RANGE,
  defaultFormat: "wav",
  strings: {
    toolTitle: "Daycore maker",
    toolCardAria: "Daycore maker",
    abSlowed: "Daycore",
    abGroupAria: "Compare the original with the daycore version",
    fileReadyLine: "Ready to slow. Preview below, then download.",
    lineRendering: "Rendering the daycore audio…",
    resultLine: "Saved {file} — {speed}x daycore speed, {duration}, {format}.",
  },
};

export const BASS_BOOST_VARIANT: ToolVariant = {
  id: "sr-bass-boost",
  fileInputId: "bbfile",
  controlPrefix: "bb",
  suffix: "-bass-boost",
  defaults: { speed: 1, reverb: 0, bass: 6, pitch: 0, fadeIn: 0, fadeOut: 0, trimStart: 0, trimEnd: 0 },
  speedRange: { min: 0.5, max: 1.5, step: 0.01 },
  reverbRange: null,
  bassRange: { min: 0, max: 15, step: 1 },
  pitchRange: PITCH_RANGE,
  fadeRange: FADE_RANGE,
  defaultFormat: "mp3",
  strings: {
    toolTitle: "Bass booster",
    toolCardAria: "Bass booster",
    abSlowed: "Bass boost",
    abGroupAria: "Compare the original with the bass boost version",
    fileReadyLine: "Ready to boost. Preview below, then download.",
    lineRendering: "Rendering the bass boosted audio…",
    resultLine: "Saved {file} — {bass}, {speed}x speed, {duration}, {format}.",
  },
};
