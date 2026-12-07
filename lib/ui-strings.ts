// The words the site's own code writes for a visitor: tool labels, states,
// errors, aria-labels and the chrome's copy. A component never writes these
// inline — it takes uiStringsFor(language) as a prop or imports it on the
// server. Approved page copy lives in content/*.json, never here.

export type UiStrings = {
  // chrome
  skipLabel: string;
  navAria: string;
  mobileMenuLabel: string;
  brandAria: string;
  footerTagline: string;
  footerSmall: string;
  shipsiteCredit: string;
  // tool: sr-slowed-reverb
  toolTitle: string;
  toolCardAria: string;
  dropzoneAria: string;
  fileInputAria: string;
  dropzoneText: string;
  dropzoneChoose: string;
  dropzonePrivacy: string;
  pickerAskedLine: string;
  wechatNote: string;
  trySampleLead: string;
  trySampleLink: string;
  sampleCredit: string;
  decodingLine: string;
  fileReadyLine: string;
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
  primaryWav: string;
  primaryMp3: string;
  primaryWorking: string;
  errorTooLarge: string;
  errorDecode: string;
  errorEmpty: string;
  errorExport: string;
  errorTimeout: string;
  foregroundNotice: string;
  clearFile: string;
  trimHint: string;
  switchFailed: string;
  retry: string;
  allControlsFree: string;
  presetAria: string;
  resultLine: string;
  resultHint: string;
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
  brandAria: "{name} — back to the start",
  footerTagline: "Free browser audio tools. Nothing uploads, nothing signs in.",
  footerSmall: "© {year} {name}. Made for late-night listening.",
  shipsiteCredit: "Built with ShipSite",

  toolTitle: "Slowed + reverb maker",
  toolCardAria: "Slowed and reverb maker",
  dropzoneAria: "Choose an audio or video file",
  fileInputAria: "Audio or video file",
  dropzoneText: "Drop a song or video here — MP3, WAV, M4A, FLAC, OGG or video.",
  dropzoneChoose: "Choose an audio or video file",
  dropzonePrivacy: "Your audio never leaves your device.",
  pickerAskedLine: "Pick an audio or video file to start.",
  wechatNote:
    "WeChat's browser can't save files directly — tap the menu at the top right, choose Open in browser, then tap the download button.",
  trySampleLead: "Hear it first?",
  trySampleLink: "Load the sample song",
  sampleCredit:
    "Sample: “Maple Leaf Rag” (1907) by Vess L. Ossman’s Banjo Orchestra — public domain (Internet Archive).",
  closingLine: "Ready to slow a song of your own? The maker is waiting up top.",
  closingCta: "Choose an audio or video file",
  decodingLine: "Decoding your file…",
  fileReadyLine: "Ready to slow. Preview below, then download.",
  preview: "Preview",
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
  freeNote: "Free, no sign-up.",
  progressAria: "Export progress",
  stageDecode: "Decode",
  stageRender: "Render",
  stageEncode: "Encode",
  stageDone: "Done",
  lineDecoding: "Decoding your file…",
  lineRendering: "Rendering the slowed + reverb audio…",
  lineEncoding: "Encoding {format}…",
  lineDone: "Done — download started.",
  primaryNotReady: "Choose an audio or video file",
  primaryWav: "Download WAV",
  primaryMp3: "Download MP3",
  primaryWorking: "Processing…",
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
  switchFailed:
    "The {format} encode did not finish — your previous download still works. Try again or pick the other format.",
  retry: "Retry",
  foregroundNotice: "Keep this tab in the foreground while your file renders — background tabs are paused by the browser.",
  errorTimeout:
    "The export did not finish in time, most likely because this tab was in the background. Keep the page in the foreground and try again.",
  clearFile: "Choose another file",
  trimHint: "Load a file to set the trim — the sliders unlock once the length is known.",
  allControlsFree: "All controls are free — no account, no watermark, no export limit.",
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
    "Everything runs in this browser tab. Nothing uploads, nothing asks you to sign in.",
  factFormats: "MP3 and WAV exports",
  factWatermark: "No watermark",
  factFree: "Free, no sign-up",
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
