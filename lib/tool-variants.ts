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
  defaults: { speed: number; reverb: number; bass: number };
  /** Null when the variant does not change speed (bass boost), so the speed slider is not rendered. */
  speedRange: Range | null;
  /** null hides the control for this tool. */
  reverbRange: Range | null;
  bassRange: Range | null;
  defaultFormat: "wav" | "mp3";
  /** Overrides of the shared tool strings for this page's tool. */
  strings: Partial<UiStrings>;
};

export const SLOWED_VARIANT: ToolVariant = {
  id: "slowed-reverb-maker",
  fileInputId: "srfile",
  controlPrefix: "sr",
  suffix: "-slowed-reverb",
  defaults: { speed: 0.8, reverb: 40, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {},
};

export const NIGHTCORE_VARIANT: ToolVariant = {
  id: "nightcore-maker",
  fileInputId: "ncfile",
  controlPrefix: "nc",
  suffix: "-nightcore",
  defaults: { speed: 1.25, reverb: 0, bass: 0 },
  speedRange: { min: 1, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: null,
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
  id: "sped-up-maker",
  fileInputId: "sufile",
  controlPrefix: "su",
  suffix: "-sped-up",
  defaults: { speed: 1.2, reverb: 0, bass: 0 },
  speedRange: { min: 1, max: 1.5, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: null,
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
  id: "daycore-maker",
  fileInputId: "dcfile",
  controlPrefix: "dc",
  suffix: "-daycore",
  defaults: { speed: 0.75, reverb: 20, bass: 0 },
  speedRange: { min: 0.5, max: 1, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: null,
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
  id: "bass-boost-maker",
  fileInputId: "bbfile",
  controlPrefix: "bb",
  suffix: "-bass-boost",
  defaults: { speed: 1, reverb: 0, bass: 6 },
  speedRange: null,
  reverbRange: null,
  bassRange: { min: 0, max: 15, step: 1 },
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

/** The /slowed-and-reverb-studio/ page's variant: the studio combination —
 *  around 0.8x speed with 35% reverb — locked as the preset, the same engine
 *  under its studio name, with its own control prefix and file suffix. */
export const SLOWED_STUDIO_VARIANT: ToolVariant = {
  id: "slowed-reverb-studio",
  fileInputId: "stfile",
  controlPrefix: "st",
  suffix: "-slowed-reverb-studio",
  defaults: { speed: 0.8, reverb: 35, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {
    toolTitle: "Slowed and reverb studio",
    toolCardAria: "Slowed and reverb studio",
    abSlowed: "Studio",
    abGroupAria: "Compare the original with the studio version",
    fileReadyLine: "Playing through the studio preset. Adjust below, then download.",
    lineRendering: "Rendering the studio audio…",
    resultLine:
      "Saved {file} — {speed}x speed, {reverb}% reverb, {duration}, {format}.",
  },
};

/** The /slow-reverb-generator/ page's variant: the same slowed + reverb maker
 *  under its generator name, with its own control prefix and file suffix. */
export const SLOW_REVERB_VARIANT: ToolVariant = {
  id: "slow-reverb-generator",
  fileInputId: "grfile",
  controlPrefix: "gr",
  suffix: "-slow-reverb",
  defaults: { speed: 0.8, reverb: 40, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {},
};

/** The /slowed-and-reverbed/ page's variant: the adjective-form query ("make
 *  a slowed and reverbed version") — the same locked 0.8x + reverb preset as
 *  the slowed + reverb maker, under its own name, control prefix and file
 *  suffix. */
export const SLOWED_REVERBED_VARIANT: ToolVariant = {
  id: "slowed-and-reverbed-maker",
  fileInputId: "rvfile",
  controlPrefix: "rv",
  suffix: "-slowed-and-reverbed",
  defaults: { speed: 0.8, reverb: 40, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {
    toolTitle: "Slowed and reverbed song maker",
    toolCardAria: "Slowed and reverbed song maker",
    abSlowed: "Slowed and reverbed",
    abGroupAria: "Compare the original with the slowed and reverbed version",
    fileReadyLine: "Playing the slowed and reverbed preset. Adjust below, then download.",
    lineRendering: "Rendering the slowed and reverbed audio…",
    resultLine:
      "Saved {file} — {speed}x speed, {reverb}% reverb, {duration}, {format}.",
  },
};

/** The /slowed-and-reverb-converter/ page's variant: the converter-phrased
 *  query ("turn my MP3 into slowed and reverb") — the same locked 0.8x +
 *  reverb preset as the maker, under the converter's name, control prefix and
 *  file suffix. */
export const SLOWED_CONVERTER_VARIANT: ToolVariant = {
  id: "slowed-reverb-converter",
  fileInputId: "cvfile",
  controlPrefix: "cv",
  suffix: "-slowed-reverb-converter",
  defaults: { speed: 0.8, reverb: 40, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {
    toolTitle: "Slowed and reverb converter",
    toolCardAria: "Slowed and reverb converter",
    abSlowed: "Slowed and reverb",
    abGroupAria: "Compare the original with the slowed and reverb version",
    fileReadyLine: "Playing the slowed and reverb preset. Adjust below, then download.",
    lineRendering: "Converting to slowed and reverb…",
    resultLine:
      "Saved {file} — {speed}x speed, {reverb}% reverb, {duration}, {format}.",
  },
};

/** The /slowed-plus-reverb/ page's variant: the "slowed plus reverb" spelling
 *  of the same query — the same locked 0.8x + 40% reverb preset as the maker,
 *  under its own name, control prefix and file suffix. */
export const SLOWED_PLUS_REVERB_VARIANT: ToolVariant = {
  id: "slowed-plus-reverb-maker",
  fileInputId: "prfile",
  controlPrefix: "pr",
  suffix: "-slowed-plus-reverb",
  defaults: { speed: 0.8, reverb: 40, bass: 0 },
  speedRange: { min: 0.5, max: 1.6, step: 0.01 },
  reverbRange: { min: 0, max: 100, step: 1 },
  bassRange: { min: 0, max: 15, step: 1 },
  defaultFormat: "wav",
  strings: {
    toolTitle: "Slowed plus reverb maker",
    toolCardAria: "Slowed plus reverb maker",
    abSlowed: "Slowed plus reverb",
    abGroupAria: "Compare the original with the slowed plus reverb version",
    fileReadyLine: "Playing the slowed plus reverb preset. Adjust below, then download.",
    lineRendering: "Rendering the slowed plus reverb audio…",
    resultLine:
      "Saved {file} — {speed}x speed, {reverb}% reverb, {duration}, {format}.",
  },
};
