// Every word this site's own code writes for a visitor — chrome labels, tool
// states, errors, aria-labels — lives here by key, never as a literal in a
// component. Pages pick the language's object and pass it into client
// components as props; client components never import site config.

export type UiStrings = {
  // Chrome
  skipToContent: string;
  navLabel: string;
  menuLabel: string;
  openStudio: string;
  // Tool: load (srv-load)
  toolRegionLabel: string;
  dropTitle: string;
  dropOr: string;
  dropButton: string;
  replaceFile: string;
  removeFile: string;
  dropHint: string;
  dropAria: string;
  decoding: string;
  decodingHint: string;
  changeFile: string;
  fileInputAria: string;
  errorDecodeTitle: string;
  errorDecodeBody: string;
  errorTooLarge: string;
  // Tool: preset + sliders (srv-remix)
  presetLabel: string;
  presetSlowed: string;
  presetNightcore: string;
  presetSpedUp: string;
  presetDaycore: string;
  presetBassBoost: string;
  presetCustom: string;
  presetChipAria: string;
  exampleTry: string;
  exampleListen: string;
  exampleRender: string;
  exampleLoading: string;
  exampleTrack: string;
  exampleArtist: string;
  exampleLicence: string;
  exampleCreditLoad: string;
  exampleCreditRemix: string;
  exampleCreditExport: string;
  savePresetLabel: string;
  savePresetPlaceholder: string;
  savePreset: string;
  savedPresetsLabel: string;
  deletePresetAria: string; // "{name}" token
  reset: string;
  moreOptions: string;
  hideOptions: string;
  speedLabel: string;
  pitchLabel: string;
  reverbLabel: string;
  bassLabel: string;
  speedAria: string;
  pitchAria: string;
  reverbAria: string;
  bassAria: string;
  // Tool: transport
  playPreview: string;
  pause: string;
  playNeedsFile: string;
  waveAria: string;
  clockOf: string; // "{pos} of {dur}"
  // Tool: export (srv-export)
  fmtLabel: string;
  fmtMp3192: string;
  fmtWav16: string;
  fmtWav24: string;
  fmtMp3320: string;
  fmtProTag: string;
  renderReadyMp3: string;
  renderReadyWav: string;
  renderNotReadyFile: string;
  renderNotReadyPro: string; // "{fmt}" token
  renderWorking: string;
  downloadMp3: string;
  downloadWav: string;
  proNote: string;
  stageDecode: string;
  stageProcess: string;
  stageEncode: string;
  progressLabel: string;
  statusRendering: string; // "Rendering segment {i} of {n} — {pct}%"
  statusEncoding: string; // "Encoding — {pct}%"
  doneLine: string; // "{size} · {clock}, saved to your device"
  errorRender: string;
  privacyLine: string;
  secondsTag: string;
  // Shared page strings
  faqTitle: string;
  // Contact form (the site's own Worker stores the message in D1)
  formEmailLabel: string;
  formEmailPlaceholder: string;
  formMessageLabel: string;
  formMessagePlaceholder: string;
  formSendLabel: string;
  formSending: string;
  formSent: string;
  formError: string;
  // Pricing (sales paused this launch)
  salesPausedNote: string;
  perMonth: string;
  mostPopular: string;
  freeCardCta: string;
  lastUpdated: string;
  quotaUsed: string;
  quotaResets: string;
  quotaDone: string;
  freePrice: string;
};

export const uiStringsEn: UiStrings = {
  skipToContent: "Skip to content",
  navLabel: "Main",
  menuLabel: "Menu",
  openStudio: "Open the studio",

  toolRegionLabel: "Slowed + reverb studio",
  dropTitle: "Drop a song here",
  dropOr: "or",
  dropButton: "Choose file",
  replaceFile: "Choose a different file",
  removeFile: "Remove",
  dropHint: "MP3, WAV, OGG, M4A or FLAC · up to {mb} MB · nothing is uploaded",
  dropAria: "Choose an audio file to slow down or speed up",
  decoding: "Decoding your song…",
  decodingHint: "Reading the file on your device — no upload happens.",
  changeFile: "Choose a different file",
  fileInputAria: "Choose an audio file",
  errorDecodeTitle: "This file could not be decoded",
  errorDecodeBody: "The browser could not read it as audio. Try an MP3 or WAV copy, or re-export the file and drop it here again.",
  errorTooLarge: "This file is over the {mb} MB upload limit. Trim it or save a smaller MP3 copy first.",

  presetLabel: "Preset",
  presetSlowed: "Slowed + reverb",
  presetNightcore: "Nightcore",
  presetSpedUp: "Sped up",
  presetDaycore: "Daycore",
  presetBassBoost: "Bass boost",
  presetCustom: "Custom",
  presetChipAria: "Preset styles",
  exampleTry: "Try the example track",
  exampleListen: "Load example & listen",
  exampleRender: "Load example & render",
  exampleLoading: "Loading example…",
  exampleTrack: "“Carefree”",
  exampleArtist: "Kevin MacLeod",
  exampleLicence: "CC BY 4.0",
  exampleCreditLoad: "Example track:",
  exampleCreditRemix: "Hear it on:",
  exampleCreditExport: "Render the example:",
  savePresetLabel: "Preset name",
  savePresetPlaceholder: "e.g. Late night drive",
  savePreset: "Save preset",
  savedPresetsLabel: "Your presets",
  deletePresetAria: "Delete preset {name}",
  reset: "Reset",
  moreOptions: "More options",
  hideOptions: "Hide options",
  speedLabel: "Speed",
  pitchLabel: "Pitch shift",
  reverbLabel: "Reverb mix",
  bassLabel: "Bass lift",
  speedAria: "Speed, from half to one and a half times",
  pitchAria: "Pitch shift in semitones",
  reverbAria: "Reverb mix percent",
  bassAria: "Bass lift in decibels",

  playPreview: "Play preview",
  pause: "Pause",
  playNeedsFile: "Load a song to hear the preview",
  waveAria: "Track waveform. Click, or press arrow keys, to seek.",
  clockOf: "{pos} of {dur}",

  fmtLabel: "Export format",
  fmtMp3192: "MP3 192 kbps",
  fmtWav16: "WAV 16-bit",
  fmtWav24: "WAV 24-bit",
  fmtMp3320: "MP3 320 kbps",
  fmtProTag: "Pro",
  renderReadyMp3: "Render & download MP3",
  renderReadyWav: "Render & download WAV",
  renderNotReadyFile: "Choose an audio file first",
  renderNotReadyPro: "Pro unlocks {fmt}",
  renderWorking: "Rendering…",
  downloadMp3: "Download MP3",
  downloadWav: "Download WAV",
  proNote: "WAV 24-bit and MP3 320 kbps are Pro exports. The free plan always exports MP3 192 kbps — the sound you preview is exactly what it saves.",
  stageDecode: "Decode",
  stageProcess: "Process",
  stageEncode: "Encode",
  progressLabel: "Rendering progress",
  statusRendering: "Rendering segment {i} of {n} — {pct}%",
  statusEncoding: "Encoding — {pct}%",
  doneLine: "{size} · {clock}, saved to your device",
  errorRender: "Something went wrong while rendering. Try again, or pick another export format.",
  privacyLine: "Runs entirely in your browser — your audio never leaves your device.",
  secondsTag: "s",

  faqTitle: "Questions, answered",

  formEmailLabel: "Your email",
  formEmailPlaceholder: "you@example.com",
  formMessageLabel: "Message",
  formMessagePlaceholder: "What do you need?",
  formSendLabel: "Send message",
  formSending: "Sending…",
  formSent: "Message sent — thank you. I read every message and reply by email.",
  formError: "That did not go through. Check your connection and try again in a moment.",

  salesPausedNote: "Pro checkout is not open right now. The free tool is complete on its own — every effect, live preview and the MP3 download included.",
  perMonth: "/month",
  freePrice: "Free",
  mostPopular: "Most popular",
  freeCardCta: "Open the free tool",
  lastUpdated: "Last updated",
  quotaUsed: "{n} of 20 free exports this month",
  quotaResets: "resets {date}",
  quotaDone: "That was export 21 of 20 this month — the free cap is 20. Pro raises it to 100 a month.",
};
