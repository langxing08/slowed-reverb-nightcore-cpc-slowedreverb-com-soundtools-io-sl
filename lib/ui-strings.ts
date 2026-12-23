// The words the site's own code writes for a visitor: tool labels, states,
// errors, aria-labels and the chrome's copy. A component never writes these
// inline — it takes uiStringsFor(language) as a prop or imports it on the
// server. Approved page copy lives in content/*.json, never here.

export type UiStrings = {
  // chrome
  skipLabel: string;
  navAria: string;
  mobileMenuLabel: string;
  navMoreLabel: string;
  brandAria: string;
  footerTagline: string;
  footerSmall: string;
  shipsiteCredit: string;
  // tool: sr-slowed-reverb
  toolTitle: string;
  toolCardAria: string;
  dropzoneAria: string;
  chooseFile: string;
  dropzoneText: string;
  dropzonePrivacy: string;
  trySampleLead: string;
  trySampleLink: string;
  sampleCredit: string;
  decodingLine: string;
  fileReadyLine: string;
  readyNextHint: string;
  readyPressPlay: string;
  preview: string;
  pause: string;
  stop: string;
  abGroupAria: string;
  abOriginal: string;
  abSlowed: string;
  seekAria: string;
  waveformAria: string;
  speedLabel: string;
  reverbLabel: string;
  bassLabel: string;
  fadeInLabel: string;
  fadeOutLabel: string;
  trimStartLabel: string;
  trimEndLabel: string;
  formatLabel: string;
  moreOptions: string;
  freeNote: string;
  closingLine: string;
  closingCta: string;
  progressAria: string;
  stageDecode: string;
  stageRender: string;
  stageEncode: string;
  stageDone: string;
  lineDecoding: string;
  lineRendering: string;
  lineEncoding: string;
  lineDone: string;
  primaryNotReady: string;
  primaryNeedFile: string;
  promptNeedFile: string;
  primaryWav: string;
  primaryMp3: string;
  primaryWorking: string;
  errorNoFile: string;
  errorTooLarge: string;
  errorDecode: string;
  errorEmpty: string;
  errorExport: string;
  switchFailed: string;
  retry: string;
  retryLabel: string;
  errorDecodeDetail: string;
  errorUnsupportedDetail: string;
  errorMemoryDetail: string;
  errorRenderDetail: string;
  errorPlaybackDetail: string;
  errorSampleDetail: string;
  retryingLine: string;
  retryingDecodeLine: string;
  allControlsFree: string;
  presetAria: string;
  resultLine: string;
  resultHint: string;
  signInExport: string;
  signInHint: string;
  signInResuming: string;
  resultLineSignedOut: string;
  // the paywall cards' words (lib/offers.ts builds the cards from these keys
  // plus the pricing contract's entry offer — no price typed in a component)
  offerButton: string;
  offerTerms: string;
  offerResultTitle: string;
  offerResultBullets: readonly string[];
  offerResultWorkaround: string;
  offerExportTitle: string;
  offerExportBullets: readonly string[];
  offerExportWorkaround: string;
  offerBatchTitle: string;
  offerBatchBullets: readonly string[];
  offerBatchWorkaround: string;
  // pro features: the pitch-preserve switch, Half-time Drop, batch, the export sign-in gate
  pitchPreserve: string;
  pitchPreserveHint: string;
  halfTimeDrop: string;
  halfTimeDropHint: string;
  dropPoint: string;
  batchEntry: string;
  batchHint: string;
  batchAdd: string;
  batchFreeLimit: string;
  batchRender: string;
  batchBusy: string;
  batchItemDone: string;
  batchItemError: string;
  batchZip: string;
  batchCancel: string;
  proBadge: string;
  signInGateTitle: string;
  signInGateLine: string;
  signInGateLinePlain: string;
  signInGateButton: string;
  signInGateDismiss: string;
  signInGateUnavailable: string;
  switchOn: string;
  switchOff: string;
  // contact form
  contactFormAria: string;
  contactNameLabel: string;
  contactEmailLabel: string;
  contactMessageLabel: string;
  contactMessagePlaceholder: string;
  contactSendReady: string;
  contactSendNotReady: string;
  contactSendNotReadyEmail: string;
  contactStatusWorking: string;
  contactStatusSuccess: string;
  contactStatusError: string;
  contactStatusEmpty: string;
  contactErrorEmail: string;
  contactNoteAttachments: string;
  // page furniture
  lastCheckedLabel: string;
  // home first screen
  kickerLine: string;
  factFormats: string;
  factWatermark: string;
  factFree: string;
  faqHeading: string;
  formatOptionWav: string;
  formatOptionMp3_320: string;
  formatOptionMp3_192: string;
  // home: where the work runs (process figure)
  stageSave: string;
  procCaption: string;
  // legal documents (privacy / terms)
  legalOnPage: string;
  legalBackToTool: string;
};

const en: UiStrings = {
  skipLabel: "Skip to content",
  navAria: "Site",
  mobileMenuLabel: "Menu",
  navMoreLabel: "More",
  brandAria: "{name} — back to the start",
  footerTagline: "Free browser audio tools. Nothing uploads — sign in only to export.",
  footerSmall: "© {year} {name}. Made for late-night listening.",
  shipsiteCredit: "Built with ShipSite",

  toolTitle: "Slowed + reverb maker",
  toolCardAria: "Slowed and reverb maker",
  dropzoneAria: "Choose an audio or video file",
  chooseFile: "Choose file",
  dropzoneText: "Drop a song or video here — MP3, WAV, M4A, FLAC, OGG or video.",
  dropzonePrivacy: "Your audio never leaves your device.",
  trySampleLead: "Hear it first?",
  trySampleLink: "Load the sample song",
  sampleCredit:
    "Sample: “Maple Leaf Rag” (1907) by Vess L. Ossman’s Banjo Orchestra — public domain (Internet Archive).",
  closingLine: "Ready to slow a song of your own? The maker is waiting up top.",
  closingCta: "Choose an audio file",
  decodingLine: "Decoding your file…",
  fileReadyLine: "Ready to slow. Preview below, then download.",
  readyNextHint: "Playing now — happy with the sound? Pick your format and press the export button below.",
  readyPressPlay: "Press play to hear your file — happy with the sound? Export below.",
  preview: "Play preview",
  pause: "Pause",
  stop: "Stop",
  abGroupAria: "Compare the original with the slowed version",
  abOriginal: "Original",
  abSlowed: "Slowed + reverb",
  seekAria: "Seek. Click the waveform or use the arrow keys.",
  waveformAria: "Waveform of the loaded song. Click or drag to seek.",
  speedLabel: "Speed",
  reverbLabel: "Reverb mix",
  bassLabel: "Bass boost",
  fadeInLabel: "Fade in",
  fadeOutLabel: "Fade out",
  trimStartLabel: "Trim start",
  trimEndLabel: "Trim end",
  formatLabel: "Export format",
  moreOptions: "More options",
  freeNote: "Free — sign in with Google only to export.",
  progressAria: "Export progress",
  stageDecode: "Decode",
  stageRender: "Render",
  stageEncode: "Encode",
  stageDone: "Done",
  lineDecoding: "Decoding your file…",
  lineRendering: "Rendering the slowed + reverb audio…",
  lineEncoding: "Encoding {format}…",
  lineDone: "Done — download started.",
  primaryNotReady: "Choose an audio file",
  primaryNeedFile: "Add a song to start",
  promptNeedFile: "Choose an audio or video file to start — drop a song or video, or pick one from your device.",
  primaryWav: "Download WAV",
  primaryMp3: "Download MP3",
  primaryWorking: "Rendering…",
  errorNoFile: "Choose an audio file to start — drop a song or video above.",
  errorTooLarge:
    "This file is bigger than {limit} — more than most devices can hold in memory. Trim it first, then load it here.",
  errorDecode:
    "That file could not be decoded. Try an MP3, WAV, M4A or FLAC file, or the audio track of a video.",
  errorEmpty: "That file contains no audio, so there is nothing to slow.",
  errorExport:
    "The export failed — your file is still loaded, so you can try again.",
  resultLine:
    "Saved {file} — {speed}x speed, {reverb}% reverb, {duration}, {format}.",
  resultHint:
    "If the download did not start on its own, the button above saves the file.",
  signInExport: "Sign in with Google",
  signInHint: "It's free — your song never uploads. Sign-in only marks the export as yours.",
  signInResuming: "Signed in — finishing your export…",
  resultLineSignedOut:
    "Rendered {file} — {speed}x speed, {reverb}% reverb, {duration}. Sign in with Google to save it as {format}.",
  offerButton: "Get Pro — $4/month",
  offerTerms: "Then $4/month. Cancel anytime.",
  offerResultTitle: "Keep the original pitch while it slows",
  offerResultBullets: [
    "Pitch-preserving slow — the voice stays at its recorded pitch",
    "Half-time Drop and batch: up to 20 files in one job",
    "Presets and history follow your account to every device",
  ],
  offerResultWorkaround: "Your download is already saved — the free path never blocks exports.",
  offerExportTitle: "Keep original pitch is a Pro feature",
  offerExportBullets: [
    "Slow to 0.8x while the voice keeps its recorded pitch",
    "Half-time Drop: start at full speed, drop into the slowed edit",
    "Batch up to 20 files with these same settings",
  ],
  offerExportWorkaround: "Free still slows and reverbs normally — exports stay open.",
  offerBatchTitle: "Batch 20 files into one job",
  offerBatchBullets: [
    "Each file renders with your current settings",
    "One ZIP with every export, named after its source",
    "Pitch-preserving slow and Half-time Drop included",
  ],
  offerBatchWorkaround: "Free: 1 file per job — run the rest one at a time.",
  pitchPreserve: "Keep original pitch",
  pitchPreserveHint: "Slows the tempo, keeps the pitch — part of Pro.",
  halfTimeDrop: "Half-time Drop",
  halfTimeDropHint: "Plays the intro at full speed, then drops into the slowed edit.",
  dropPoint: "Drop at",
  batchEntry: "Batch files",
  batchHint: "Pro: up to 20 files per job, one ZIP of every export.",
  batchAdd: "Add files",
  batchFreeLimit: "Free covers 1 file per job.",
  batchRender: "Render {n} files",
  batchBusy: "Rendering {done} of {n}…",
  batchItemDone: "Done",
  batchItemError: "Failed",
  batchZip: "Download ZIP",
  batchCancel: "Cancel batch",
  proBadge: "Pro",
  signInGateTitle: "Sign in to export",
  signInGateLine:
    "One Google click brings you straight back — your file and every setting are kept while you're away.",
  signInGateLinePlain: "Google sign-in takes one click — you come straight back to this page.",
  signInGateButton: "Sign in with Google",
  signInGateDismiss: "Not now",
  signInGateUnavailable:
    "Google sign-in isn't connected yet — your file stays loaded; try again shortly.",
  switchOn: "On",
  switchOff: "Off",
  switchFailed:
    "The {format} encode did not finish — your previous download still works. Try again or pick the other format.",
  retry: "Retry",
  retryLabel: "Retry",
  errorDecodeDetail:
    "That file could not be decoded — the format is likely unsupported or the file is damaged. Try an MP3, WAV or M4A file, or the audio track of a video.",
  errorRenderDetail:
    "The export failed — this device may have run out of memory. Try a shorter trim or a smaller file, then export again.",
  errorPlaybackDetail:
    "Playback could not start on this device — its audio engine refused the preview. Tap Retry to try again; exporting your file still works.",
  errorSampleDetail:
    "The sample song could not load — your connection may have dropped. Your own file works just as well: drop an audio or video file above.",
  errorUnsupportedDetail:
    "That file format isn't supported here — pick an MP3, WAV, M4A, FLAC or OGG file, or the audio track of a video, then try again.",
  errorMemoryDetail:
    "This device ran out of memory decoding that file — try a smaller or shorter file, then tap Retry.",
  retryingLine: "The render hit a hiccup — trying once more…",
  retryingDecodeLine: "The decode hit a hiccup — trying once more…",
  allControlsFree: "Everything runs in this browser — no watermark, no export limit. Google sign-in only at the export step.",
  presetAria: "This page's locked preset",

  contactFormAria: "Contact form",
  contactNameLabel: "Your name",
  contactEmailLabel: "Your email",
  contactMessageLabel: "Your message",
  contactMessagePlaceholder: "What went wrong, or what should change?",
  contactSendReady: "Send message",
  contactSendNotReady: "Add a message",
  contactSendNotReadyEmail: "Add your email",
  contactStatusWorking: "Sending…",
  contactStatusSuccess: "Message sent — a reply comes within a few days.",
  contactStatusError:
    "The message could not be sent — check your email address and try again.",
  contactStatusEmpty: "No message entered yet",
  contactErrorEmail: "Add a valid email so a reply can reach you.",
  contactNoteAttachments: "Plain text only; no attachments.",

  lastCheckedLabel: "Checked {date}",

  kickerLine:
    "Everything runs in this browser tab. Nothing uploads — Google sign-in only at the export step.",
  factFormats: "MP3 and WAV exports",
  factWatermark: "No watermark",
  factFree: "Free to use",
  faqHeading: "Questions, answered",
  formatOptionWav: "WAV",
  formatOptionMp3_320: "MP3 320 kbps",
  formatOptionMp3_192: "MP3 192 kbps",
  stageSave: "Save",
  procCaption:
    "The maker's four stages, left to right — every one of them runs inside this browser tab, and none touches a server.",
  // legal documents (privacy / terms)
  legalOnPage: "On this page",
  legalBackToTool: "Back to the slowed + reverb maker",
};

const locales: Record<string, UiStrings> = { en };

export function uiStringsFor(language: string): UiStrings {
  return locales[language] ?? en;
}

export function formatMessage(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  );
}
