// The site's page-level styles, written by the engineer on top of the design
// recipe (recipe-styles.ts holds the tokens, the buttons, the dropzone, the
// select and the waveform states). recipe-styles.ts appends this string to its
// own, so PageRenderer ships one sheet on every page. No rules here fetch,
// execute or cover anything.

export const siteStyles: string = `

/* ---------- brand extension + text hygiene ---------- */

.container { max-width: var(--container); margin-inline: auto; padding-inline: clamp(16px, 4vw, 32px); }
.btn { min-height: 44px; padding: 0 20px; border-radius: var(--r-ctl); border: 1px solid transparent; font: inherit; font-weight: 600; cursor: pointer; transition: background-color .15s cubic-bezier(.3, 0, .2, 1), transform .1s; }
.btn, a.btn.btn { background: var(--surface-alt); color: var(--text); text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
.btn:hover { background: #232d3f; }
.btn:active { transform: translateY(1px); }
.btn-primary, a.btn.btn-primary { background: var(--accent); color: var(--on-accent); }
.btn-primary:hover { background: var(--accent-bright); }
.btn-primary:active { background: #d69622; }
/* .is-idle stays a solid accent fill: the opacity dim measured 4.03:1
   against the page background at 390px (platform re-check 2026-12). */
/* Pre-hydration waiting state (.is-waiting with aria-disabled): the control's
   handlers are not attached yet, so it reads as waiting instead of answering
   a dead click; the state drops off the moment hydration binds the handlers.
   Quiet controls dim; the solid accent fill never does (the 4.03:1 dim above
   is why .is-idle keeps its full fill) — waiting only changes its cursor. */
.btn.is-waiting:not(.btn-primary), .tool-card .dropzone.is-waiting, .more.is-waiting .more-summary, .btn-sample.is-waiting, .switch.is-waiting { opacity: .6; }
.btn.is-waiting, .dropzone.is-waiting, .more.is-waiting .more-summary, .btn-sample.is-waiting, .switch.is-waiting { cursor: progress; }
.result-line { margin: 0; }
.result-prompt { opacity: 0.75; }
.btn-secondary, a.btn.btn-secondary { background: transparent; border-color: var(--line); color: var(--text); }
.btn-secondary:hover, a.btn.btn-secondary:hover { background: transparent; border-color: var(--accent-bright); color: var(--accent-bright); }
a { color: var(--link); }
:root { --accent-bright: #e6a632; --danger: #ff9f96; --link: #e8a34c; --container: 1180px; --measure: 640px; --r-ctl: var(--radius); --r-card: var(--radius-lg); --surface-2: #12171f; --quiet: var(--text-dim); --space-related: 10px; --space-group: 28px; --space-section: 64px; }
h1, h2, h3 { text-wrap: balance; }
p, li, figcaption, dd { text-wrap: pretty; }

/* ---------- chrome ---------- */
.skip-link { position: absolute; left: 16px; top: -64px; z-index: 80; background: var(--accent); color: #1c1204; padding: 10px 16px; border-radius: var(--r-ctl); font-weight: 600; text-decoration: none; transition: top 120ms ease; }
.skip-link:focus { top: 12px; }

.site-header { background: var(--surface); }
.header-row { display: flex; align-items: center; flex-wrap: nowrap; min-width: 0; gap: 4px 10px; min-height: 64px; }
.brand { display: inline-flex; align-items: center; gap: 10px; flex: 0 1 auto; min-width: 0; color: var(--text); text-decoration: none; font-family: 'Schibsted Grotesk', 'Avenir Next', 'Segoe UI', sans-serif; font-weight: 600; font-size: 1.06rem; padding: 8px 0; }
.brand img { width: 28px; height: 28px; display: block; }
.brand span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Phone: the row holds brand + account + Menu; the account pill compacts so
   the brand name keeps its room instead of ellipsising to nothing. */
@media (max-width: 520px) {
  .brand { font-size: 0.95rem; }
  [data-shipsite-account] { padding: 6px 10px !important; font-size: 0.85rem !important; }
}
.site-nav { margin-left: auto; display: flex; flex-wrap: wrap; gap: 4px; }
/* Base link look FIRST: the desktop block below must be able to override the
   padding and font size (same specificity, so source order decides). With the
   base rule after it, the desktop sizing was cancelled and the row's content
   outgrew the nav box, which clipped the right-hand links. */
.site-nav a { display: inline-flex; align-items: center; padding: 10px 14px; min-height: 44px; border-radius: 8px; color: var(--quiet); text-decoration: none; font-size: 0.95rem; }
.site-nav a:hover { color: var(--text); background: #1e2531; }
.site-nav a:active { background: #12171f; }
.site-nav a[aria-current="page"] { color: var(--accent); font-weight: 700; }
/* Desktop: every nav item plus the account control on ONE line. The row and
   the nav never wrap; the links sit at their tighter desktop size so the
   content fits the nav box instead of being clipped by it. */
@media (min-width: 981px) {
  .site-nav { flex-wrap: nowrap; min-width: 0; flex: 0 1 auto; gap: 0 11px; }
  .site-nav a { padding: 8px 8px; min-height: 44px; font-size: 0.9rem; white-space: nowrap; letter-spacing: -0.01em; }
  /* Hover: underline under the label plus the existing hover background.
     The padding around the label keeps the whole 44px block the target. */
  .site-nav a:hover { text-decoration: underline; text-underline-offset: 4px; }
  /* 6px column gap: at the 1024px breakpoint the row's content needs its
     last 2px back, and this is the shared rule that gives it without
     shrinking the nav below its content. */
  .header-row { gap: 4px 6px; }
  /* The secondary destinations (niche tool routes + Contact) fold into a
     "More" dropdown: every nav item still sits in the one 64px row, and the
     row's content fits its box instead of being clipped by it (the owner's
     rule: all items on one line when the width holds them, secondary items
     in a dropdown when it does not). No overflow clipping here — the open
     panel escapes the row. */
  .nav-more { display: block; position: relative; min-width: 0; }
  .nav-more summary { list-style: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 8px 8px; min-height: 44px; border-radius: 8px; color: var(--quiet); font-size: 0.9rem; white-space: nowrap; letter-spacing: -0.01em; }
  .nav-more summary::-webkit-details-marker { display: none; }
  .nav-more summary::after { content: ""; width: 7px; height: 7px; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg); transition: transform 140ms ease; }
  .nav-more[open] summary::after { transform: rotate(225deg); }
  .nav-more summary:hover, .nav-more[open] summary { color: var(--text); background: #1e2531; text-decoration: underline; text-underline-offset: 4px; }
  .nav-more.has-current summary { color: var(--accent); font-weight: 700; }
  .nav-more-panel { position: absolute; right: 0; top: calc(100% + 6px); z-index: 70; min-width: 230px; display: grid; padding: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-card); box-shadow: 0 16px 34px rgba(3, 6, 11, 0.6); }
  .nav-more-panel a { display: flex; align-items: center; min-height: 44px; padding: 8px 12px; border-radius: 8px; color: var(--quiet); text-decoration: none; font-size: 0.95rem; white-space: nowrap; }
  .nav-more-panel a:hover { color: var(--text); background: #1e2531; }
  .nav-more-panel a[aria-current="page"] { color: var(--accent); font-weight: 700; }
}
/* Phones: the same links behind one Menu toggle (a native <details>, no JS).
   The toggle is hidden on desktop, where the inline row above shows. */
.mobile-nav { display: none; }
/* The dropdown is a desktop-only control: phones carry every link in the
   Menu panel instead, so below the 980px breakpoint it hides. */
@media (max-width: 980px) {
  .nav-more { display: none; }
}

.site-footer { background: #0e1119; margin-top: var(--space-section); }
.footer-grid { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-group); padding-block: 42px 26px; }
.footer-name { display: inline-flex; align-items: center; gap: 10px; font-family: 'Schibsted Grotesk', 'Avenir Next', 'Segoe UI', sans-serif; font-weight: 600; font-size: 1rem; color: var(--text); margin: 0 0 10px; }
.footer-name img { width: 26px; height: 26px; display: block; }
.footer-tagline { color: var(--quiet); font-size: 0.92rem; max-width: 32em; margin: 0; }
.footer-group h3 { font-size: 0.95rem; margin: 0 0 8px; color: var(--text); }
.footer-group a { display: flex; align-items: center; padding: 8px 0; min-height: 44px; color: var(--quiet); text-decoration: none; }
.footer-group a:hover { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
.footer-smallprint { display: flex; flex-wrap: wrap; gap: 6px 20px; padding-block: 18px 22px; font-size: 0.85rem; color: var(--quiet); }
.footer-smallprint a { color: var(--quiet); }
.footer-smallprint a:hover { color: var(--accent); }

/* ---------- self-service order lookup (footer row, /pricing chrome) ----------
   components/SiteChrome.tsx renders this row straight after the shared
   <footer>, painting the footer's own #0e1119 so it reads as one more footer
   line. The entry opens /api/pay/portal, where a buyer sees their orders and
   licence key; it needs no session, so it renders on public and signed-in
   paths alike. */
.footer-lookup { background: #0e1119; padding-block: 0 26px; }
.footer-lookup-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; }
.footer-lookup-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--quiet); font-size: 0.92rem; text-decoration: underline; text-underline-offset: 3px; }
.footer-lookup-link:hover { color: var(--accent); }
.footer-lookup-hint { color: var(--quiet); font-size: 0.85rem; }
.order-lookup-line { margin: 14px 0 0; color: var(--quiet); font-size: 0.92rem; max-width: var(--measure); }

main { display: block; padding-bottom: 8px; }

/* ---------- home first screen ---------- */
/* First screen at every width: one compact centred headline line, then the
   working tool panel spanning the container — the intro lede, facts, badges
   and calls to action read below the panel in .follow. Nothing but the h1
   sits above the tool, so the panel is the page's subject on load. */
.home-first { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; padding-top: 12px; }
.home-title { grid-column: 1; grid-row: 1; text-align: center; margin: 6px 0 0; }
.card-col { grid-column: 1; grid-row: 2; min-width: 0; width: 100%; margin-inline: auto; }
.follow { grid-column: 1; grid-row: 3; width: min(100%, 920px); margin-inline: auto; }
.follow-lede { margin-bottom: 12px; }
.tool-under { padding: 12px 0 0; margin-top: 14px; border-top: 1px solid rgba(154, 164, 181, 0.18); }
.tool-card { scroll-margin-top: 16px; }

/* Anchor row under the hero + the four companion tool sections it points
   to. Pills wrap onto more rows on phones (never sideways scroll); each
   companion tool keeps a readable measure centered in the container. */
/* The switcher is the hero grid's own bottom row (inside the hero section, so
   the hero and the first section below it keep the one shared section-space
   token); it paints its own tray (the pills' inset tone) across the full
   content width, so its left edge is the page's shared content edge. */
.tool-switcher { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px 10px; padding-block: 10px; background: #12171f; border-radius: var(--r-card); }
.tool-switch-link { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--text); text-decoration: none; font-weight: 600; font-size: 0.95rem; }
.tool-switch-link:hover { border-color: var(--accent); color: var(--accent); }
.tool-switch-link:active { background: #12171f; }
.home-tools { display: grid; gap: 44px; margin-top: 28px; }
.home-tools .tool-card { max-width: 720px; width: 100%; margin-inline: auto; }
@media (max-width: 560px) {
  .home-tools { gap: 34px; margin-top: 22px; }
}
.display { font-size: clamp(2.05rem, 3.1vw, 2.85rem); line-height: 1.07; letter-spacing: -0.015em; margin: 0 0 16px; text-wrap: balance; }
.lede { font-size: 1.02rem; color: var(--text); max-width: var(--measure); margin: 0 0 14px; }
.facts { display: flex; flex-wrap: wrap; gap: 4px 18px; color: var(--quiet); font-size: 0.95rem; margin: 0 0 12px; padding: 0; list-style: none; }
.ctas { display: flex; flex-wrap: wrap; gap: 6px 22px; align-items: center; }
.cta-link { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; padding: 10px 2px; min-height: 44px; display: inline-flex; align-items: center; font-weight: 600; }
.cta-link:hover { color: var(--accent-bright); }

/* ---------- tool card ---------- */
/* A 1px edge so a card keeps a visible boundary where its surface meets the
   page background (390px phones included). */
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-card); }
.tool-card { padding: 22px; }
.tool-card h2 { font-size: 1.3rem; margin: 0 0 14px; max-width: var(--measure); }
/* The upload area is a box a visitor can see at every width (QA
   control-affordance, 390px included): a dashed edge in a tone that clears
   3:1 against the card surface, plus the drag-over and focus states. */
.tool-card .dropzone { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; cursor: pointer; padding: 20px 18px; border: 1px dashed #6b7689; border-radius: var(--r-card); transition: border-color .15s ease, background-color .15s ease; }
.tool-card .dropzone.dragover { border-color: var(--accent); background: rgba(232, 163, 76, 0.06); }
.dz-note { margin: 0; color: var(--quiet); font-size: 0.92rem; max-width: 30em; }
  /* The picker's visible press-target (QA control-affordance, both widths):
     the label is the real control; this is its button-look affordance.
     While no file is decoded it IS the panel's primary action — the solid
     accent look of .btn-primary, because the big duplicate picker button
     under the export row is gone (owner request: the dropzone is the only
     file entry). Once a file is decoded it steps back to the quiet bordered
     look, so the Download control stays the one solid accent button. */
  .dz-choose { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 8px 20px; border: 1px solid transparent; border-radius: var(--r-ctl); background: var(--accent); color: #1c1204; font: inherit; font-size: 1rem; font-weight: 600; cursor: pointer; }
  .dz-choose:focus-visible { outline: 2px solid var(--accent-bright); outline-offset: 3px; }
  .dz-choose:hover { background: #e6a632; }
  .dz-choose:active { background: #d69622; }
  .dropzone.has-file .dz-choose { border-color: var(--accent); background: rgba(232, 163, 76, 0.10); color: var(--accent); font-size: 0.92rem; }
  .dropzone.has-file .dz-choose:hover { background: rgba(232, 163, 76, 0.18); border-color: var(--accent-bright); color: var(--accent-bright); }
.tool-card .dropzone .btn-secondary { min-width: 200px; }
.tool-privacy { margin: 10px 0 0; color: var(--link); font-size: 0.88rem; max-width: var(--measure); }
.picker-status { margin: 10px 0 0; font-size: 0.92rem; color: var(--text); }
.sr-file-input { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; clip: rect(0 0 0 0); clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
.dropzone:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
.link-quiet { background: none; border: 0; padding: 8px 2px; min-height: 44px; display: inline-flex; align-items: center; color: var(--accent); text-decoration: underline; text-underline-offset: 3px; font: inherit; font-size: 0.9rem; cursor: pointer; }
.link-quiet:hover { color: var(--accent-bright); }
.sample-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 14px; }
.sample-lead { margin: 0; font-size: 0.9rem; color: var(--quiet); }
.btn-sample { display: inline-flex; align-items: center; justify-content: center; min-width: 200px; min-height: 44px; padding: 8px 18px; border: 1px solid var(--accent); border-radius: var(--r-ctl); background: transparent; color: var(--accent); font: inherit; font-size: 0.92rem; font-weight: 600; cursor: pointer; }
.btn-sample:hover { color: var(--accent-bright); border-color: var(--accent-bright); }
.btn-sample:active { background: #12171f; }
/* The example's own result, shown where the example lives (QA post-launch:
   a sample control with no visible output tells a visitor nothing about
   whether the tool works). Same measure cap as reading text. */
.sample-result-line { margin: 10px 0 0; max-width: var(--measure); font-size: 0.9rem; font-weight: 600; color: var(--accent); }
.sample-credit { display: block; font-size: 0.78rem; color: var(--quiet); margin: 10px 0 0; max-width: var(--measure); }

.player { margin-top: 14px; display: grid; gap: 10px; }
.fileline { display: flex; flex-wrap: wrap; gap: 2px 12px; justify-content: space-between; font-size: 0.92rem; color: var(--text); }
.fileline .file-name { overflow-wrap: anywhere; min-width: 0; }
.fileline .file-dur { color: var(--quiet); font-variant-numeric: tabular-nums; }
.waveform { width: 100%; height: 72px; display: block; border-radius: 8px; background: #12171f; cursor: pointer; touch-action: none; }
.waveform:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.waveform .playhead { stroke: var(--accent); stroke-width: 2; }
.transport .btn .btn-glyph { display: inline-block; margin-right: 8px; font-size: 0.82em; }
.transport { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.transport .time { margin-left: auto; color: var(--quiet); font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.abswitch { display: inline-flex; padding: 3px; gap: 2px; background: #12171f; border-radius: 999px; }
.abswitch button { border: 0; background: transparent; color: var(--quiet); font: inherit; font-size: 0.88rem; padding: 7px 12px; min-height: 38px; border-radius: 999px; cursor: pointer; }
.abswitch button.on { background: #3a2c17; color: var(--text); font-weight: 700; }
.abswitch button:hover:not(.on) { color: var(--text); }

.slider-row { display: grid; grid-template-columns: minmax(86px, auto) minmax(0, 1fr) 64px; align-items: center; gap: 10px; }
.slider-row.has-num { grid-template-columns: minmax(86px, auto) minmax(0, 1fr) 64px 78px; }
.num-input { width: 100%; min-width: 0; min-height: 40px; padding: 4px 8px; border: 1px solid var(--line); border-radius: var(--r-ctl); background: var(--background); color: var(--text); font: inherit; font-size: 0.9rem; font-variant-numeric: tabular-nums; text-align: right; }
.num-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.slider-row label { font-size: 0.92rem; color: var(--text); }
.slider-row output { font-variant-numeric: tabular-nums; text-align: right; color: var(--accent); font-size: 0.95rem; font-weight: 700; }
.tool-card input[type="range"] { margin: 0; }

.more { background: var(--surface-2); border-radius: var(--r-ctl); padding: 4px 14px; margin-top: 12px; }
.more summary { display: flex; align-items: center; justify-content: space-between; min-height: 44px; font-weight: 600; font-size: 0.92rem; color: var(--text); cursor: pointer; list-style: none; }
.more summary::-webkit-details-marker { display: none; }
.more summary::after { content: ""; width: 8px; height: 8px; border-right: 2px solid var(--quiet); border-bottom: 2px solid var(--quiet); transform: rotate(45deg); transition: transform 140ms ease; }
.more[open] summary::after { transform: rotate(225deg); }
.more-body { display: grid; gap: 12px; padding: 2px 0 14px; }
.core-controls { display: grid; gap: 12px; margin-top: 4px; }
.field { display: grid; gap: 6px; }
.field-label { font-size: 0.92rem; color: var(--text); }
/* Selects keep a bordered, filled control so the edge reads against the
   card (≥3:1) instead of vanishing into it. */
.tool-card select { width: 100%; min-height: 44px; padding: 8px 36px 8px 12px; background-color: var(--surface-alt); color: var(--text); border: 1px solid #6b7689; border-radius: var(--r-ctl); appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%239aa4b5' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; font-size: 0.95rem; }

.progress { margin-top: 14px; display: grid; gap: 8px; }
.stage-line { margin: 0; font-size: 0.92rem; color: var(--text); }
.stages { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.stage-chip { font-size: 0.78rem; padding: 5px 10px; border-radius: 999px; background: #12171f; color: var(--quiet); }
.stage-chip.done { color: var(--link); }
.stage-chip.active { color: var(--accent); background: #3a2c17; font-weight: 700; }
.bar { height: 10px; border-radius: 999px; background: #12171f; overflow: hidden; }
.bar-fill { height: 100%; width: 0%; background: var(--accent); border-radius: 999px; transition: width 200ms ease; }
.bar-fill.indeterminate { width: 42%; animation: bar-slide 1.1s ease-in-out infinite alternate; }
@keyframes bar-slide { from { margin-left: -12%; } to { margin-left: 68%; } }

/* The export row groups the format select and the download control.
   Below the desktop breakpoint they stack (field above, button below);
   from 980px up the row lays them out on one line — format left,
   export right. */
.export-row { display: flex; flex-direction: column; align-items: stretch; gap: 10px; margin-top: 16px; }
.export-row .field { min-width: 0; }
.export-row .foot { margin-top: 0; }
.foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 14px; margin-top: 16px; }
.format-note { color: var(--quiet); font-size: 0.88rem; }
.tool-card .foot .btn-primary { min-width: 220px; font-size: 1rem; }
/* Owner: desktop "Export format" on the left, "Download" on the right, one row;
   narrow screens keep the stacked fallback (flex-wrap above). */
.tool-card .foot .field-format { flex: 1 1 200px; max-width: 320px; margin: 0; }
.tool-card .foot .field-format .field-label { margin-bottom: 4px; }
@media (max-width: 599px) {
  .tool-card .foot .field-format { flex-basis: 100%; max-width: none; }
  .tool-card .foot .btn-primary { flex: 1 1 100%; }
}

.error-line { margin: 12px 0 0; color: var(--danger); font-size: 0.94rem; }
.result { margin-top: 12px; background: var(--surface-2); border-radius: var(--r-ctl); padding: 12px 14px; animation: result-in 220ms ease; }
.result p { margin: 0; font-size: 0.94rem; overflow-wrap: anywhere; }
.result .result-sub { color: var(--quiet); font-size: 0.85rem; margin-top: 4px; }
/* The result moment's paid card (orq_rkf6fzt1to): one strong, honest card
   right after the result, the moment the visitor has just felt the value. */
.offer-coming-soon { margin-top: 12px; padding: 16px; border: 1px solid var(--accent); border-radius: var(--r-ctl); background: rgba(232, 163, 76, 0.10); display: flex; flex-direction: column; gap: 8px; }
.offer-coming-soon .offer-title { margin: 0; font-size: 1rem; font-weight: 700; color: var(--accent); }
.offer-coming-soon .offer-body { margin: 0; font-size: 0.92rem; color: inherit; }
.offer-coming-soon .offer-cta { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 8px 20px; margin-top: 2px; border: 1px solid transparent; border-radius: var(--r-ctl); background: var(--accent); color: #1c1204; font: inherit; font-size: 1rem; font-weight: 600; text-decoration: none; cursor: pointer; }
.offer-coming-soon .offer-cta:hover { background: var(--accent-bright); color: #1c1204; }
.offer-coming-soon .offer-cta:focus-visible { outline: 2px solid var(--accent-bright); outline-offset: 3px; }
@keyframes result-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

/* ---------- sections ---------- */
.section { margin-top: var(--space-section); }
.section.band { background: var(--surface); padding-block: 32px; margin-top: calc(var(--space-section) - 32px); }
/* A band that also carries .container paints exactly the content column, so
   its box starts on the same edge as the transparent sections around it
   instead of 32px left of them; the text inside stays where it was. */
/* Any section that carries its own container aligns to the page's shared
   content edge, exactly as the banded sections do. */
.section.container, .container.band {
  max-width: min(calc(var(--container) - 2*clamp(16px, 4vw, 32px)), calc(100% - 2*clamp(16px, 4vw, 32px)));
  padding-inline: 0;
}
.section > h2, .section .container > h2 { font-size: clamp(1.45rem, 2.2vw, 1.8rem); margin: 0 0 12px; }
.section-lede { color: var(--quiet); max-width: var(--measure); margin: 0 0 8px; }
.section h2 { max-width: var(--measure); }
.prose { max-width: var(--measure); }
.section-body { max-width: min(var(--measure), 34em); margin: 0 0 12px; }
.section-body:last-child { margin-bottom: 0; }
.closing { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px 24px; }
.closing-line { margin: 0; font-size: 1.05rem; max-width: var(--measure); flex: 1 1 auto; }
.closing .btn { display: inline-flex; align-items: center; padding: 0 26px; }
.figure { margin: 0; min-width: 0; }
.figure img { width: 100%; height: auto; display: block; border-radius: var(--r-card); }
.figure figcaption { margin-top: 8px; font-size: 0.85rem; color: var(--quiet); line-height: 1.5; }
.process-figure { margin: 18px 0 0; }
.process-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.process-arrow { color: var(--quiet); font-size: 0.9rem; }
.process-figure figcaption { margin-top: 10px; font-size: 0.85rem; color: var(--quiet); line-height: 1.5; }
.contact-help-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; line-height: 1.5; }
.contact-help-list .help-lead { display: block; margin: 0 0 3px; color: var(--text); }
.contact-help-list .help-body { display: block; }
.prose p { margin: 0 0 12px; }
.split { display: grid; grid-template-columns: minmax(0, 34em) minmax(0, 1fr); gap: var(--space-group); align-items: start; }
.split .prose-side { min-width: 0; }

/* Two columns on the desktop container (same reasoning as .items-grid
   below): a 3-column strip of steps ran ~36 characters a line, so the eye
   re-tracked every few words; 520px fits two steps and gives each body a
   readable measure. The step body is also capped at the page measure so a
   full-row last step never runs past 90 characters a line. */
.steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 18px; margin: 20px 0 0; padding: 0; list-style: none; }
.step { background: var(--surface); border-radius: var(--r-card); padding: 18px; }
.step h3 { font-size: 1.05rem; margin: 0 0 6px; }
.step p { margin: 0; color: var(--quiet); font-size: 0.95rem; max-width: var(--measure); }

.items-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 18px; margin: 18px 0 0; padding: 0; list-style: none; }
/* Two columns on the desktop container: an item card's body then runs a
   readable measure (~45–90 characters a line) instead of a 3-column strip
   the eye re-tracks every few words (560px minimum computed one 109-char
   column here; 520px fits two). A lone last card (odd item count) spans
   the full row instead of sitting orphaned under full rows. */
.steps > :last-child:nth-child(odd), .items-grid > :last-child:nth-child(odd) { grid-column: 1 / -1; }
.item-card h3 { font-size: 1.02rem; margin: 0 0 6px; }
.item-card p { margin: 0; color: var(--quiet); font-size: 0.95rem; max-width: var(--measure); }
/* A long item card reads as headline, then its first sentence as a bold
   deck line, then the detail in quiet text — a stack of cards becomes
   scannable instead of one wall of prose (QA page-order). */
.item-card .item-lead { display: block; font-weight: 600; color: var(--text); }

.figure { margin: 0; min-width: 0; }
.figure figcaption a { color: var(--quiet); text-decoration: underline; text-underline-offset: 3px; }
.figure figcaption a:hover { color: var(--accent); }

/* A page gallery lays its figures out side by side (two fit the desktop
   container; the figures stay the same width as any card column so the
   captions keep a readable measure), collapsing to one column on a phone. */
.gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); gap: 18px; margin: 20px 0 0; }

.faq-list { display: grid; gap: 10px; margin-top: 18px; max-width: var(--measure); }
.faq-list details { background: var(--surface); border-radius: var(--r-ctl); padding: 2px 16px; }
.faq-list summary { min-height: 48px; display: flex; align-items: center; font-weight: 600; cursor: pointer; list-style: none; }
.faq-list summary::-webkit-details-marker { display: none; }
.faq-list details[open] summary { color: var(--accent); }
.faq-list .faq-a { margin: 0 0 14px; color: var(--quiet); }

.data-figure { margin: 18px 0 0; min-width: 0; }
.data-figure .data-table-wrap { margin-top: 0; }
.data-table-wrap { overflow-x: auto; margin-top: 18px; }
.data-table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
.data-table caption { text-align: left; color: var(--quiet); font-size: 0.9rem; margin-bottom: 8px; }
.data-table th { text-align: left; padding: 10px 12px; vertical-align: top; color: var(--text); background: var(--surface); min-width: 128px; }
.data-table th:first-child { min-width: 152px; }
.data-table td { text-align: left; padding: 10px 12px; vertical-align: top; border-bottom: 1px solid rgba(154, 164, 181, 0.22); }
.table-checked { color: var(--quiet); font-size: 0.85rem; margin-top: 8px; }

/* ---------- inner pages ---------- */
.page-head { padding-top: 40px; }
.page-head h1 { font-size: clamp(1.9rem, 3.4vw, 2.6rem); line-height: 1.1; margin: 0 0 12px; max-width: var(--measure); }
.page-lede { color: var(--text); font-size: 1.05rem; max-width: var(--measure); margin: 0; text-wrap: balance; }
.page-lede a { text-decoration: underline; }

.legal { max-width: var(--measure); margin-top: 28px; }
/* One spacing token for every consecutive block of the guide article: the
   toc nav, the sections, the steps/items that belong to a section, the
   figure and CTA blocks and the returns all sit on the article level, so
   each takes the same top margin (QA reading-rhythm: the room between
   same-level blocks must not swing more than 2x either way). Child margins
   that collapse into these (h2 30px, toc label 22px) stay under the token,
   so every measured gap lands in one 28-30px rhythm. */
.guide-article > * + * { margin-top: var(--space-group); }
.legal h2 { font-size: 1.25rem; margin: 30px 0 8px; }
.legal h3 { font-size: 1.05rem; margin: 20px 0 6px; }
.legal p, .legal li { margin: 0 0 10px; }
.legal ul, .legal ol { padding-left: 22px; margin: 0 0 12px; }
.legal a { color: var(--link); text-decoration: underline; text-underline-offset: 3px; }
.lede a, .section-body a, .prose a, .prose-side a, .item-card a, .step a, .faq-a a, .help-body a, .contact-help a { color: var(--link); text-decoration: underline; text-underline-offset: 3px; }
/* The billing-portal link keeps the shared link ink; the underline is what
   distinguishes it from the text around it (link-in-text-block). */
a[data-shipsite-billing-portal] { text-decoration: underline; text-underline-offset: 3px; }
a[data-shipsite-billing-portal]:hover { color: var(--accent-bright); }
.legal a:hover { color: var(--accent); }

.plan-card { background: var(--surface); border-radius: var(--r-card); padding: 26px; max-width: 560px; }
.plan-figures { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 14px; margin: 6px 0 14px; }
.plan-price { font-family: 'Schibsted Grotesk', 'Avenir Next', 'Segoe UI', sans-serif; font-weight: 700; font-size: 2.6rem; line-height: 1; color: var(--text); }
.plan-figures .plan-then { color: var(--quiet); font-size: 0.95rem; }
.plan-includes { margin: 0 0 18px; padding: 0; list-style: none; display: grid; gap: 8px; }
.plan-includes li { color: var(--text); font-size: 0.98rem; padding-left: 26px; position: relative; }
.plan-includes li::before { content: ""; position: absolute; left: 4px; top: 0.55em; width: 7px; height: 4px; border-left: 2px solid var(--link); border-bottom: 2px solid var(--link); transform: rotate(-45deg); }

.item-card { background: var(--surface-2); border-radius: var(--r-card); padding: 16px 18px; }
.contact-grid { display: grid; grid-template-columns: minmax(0, 72ch) minmax(0, 1fr); gap: var(--space-group); align-items: start; margin-top: 28px; }
/* The grid paints the content column as one tray — the same inset tone the
   home switcher uses — so its left edge is the page's shared content edge
   (the form's raised card keeps its 22px inset inside it, as before). */
.contact-grid.container {
  max-width: min(calc(var(--container) - 2*clamp(16px, 4vw, 32px)), calc(100% - 2*clamp(16px, 4vw, 32px)));
  padding-inline: 0;
  padding-block: 22px;
  background: #12171f;
  border-radius: var(--r-card);
}
.contact-form-panel { background: var(--surface); border-radius: var(--r-card); padding: 22px; }
.contact-form { display: grid; gap: 14px; margin: 0; }
.contact-form label { display: grid; gap: 6px; font-size: 0.92rem; color: var(--text); }
.contact-form input, .contact-form textarea { width: 100%; background: #12171f; border: 1px solid var(--line); border-radius: var(--r-ctl); color: var(--text); font: inherit; padding: 10px 12px; min-height: 44px; }
.contact-form input:hover, .contact-form textarea:hover { border-color: #a9b4c5; }
.contact-form textarea { min-height: 140px; resize: vertical; }
.status-line { margin: 0; font-size: 0.94rem; color: var(--quiet); }
.status-line.is-success { color: var(--link); }
.status-line.is-error { color: var(--danger); }
.form-note { margin: 10px 0 0; font-size: 0.85rem; color: var(--quiet); }
/* WeChat's in-app browsers (WKWebView on iOS, X5/XWeb on Android) ignore the
   download attribute and block blob navigation, so a finished file cannot be
   saved in place there. The result card shows those visitors one honest line
   (UA-gated in the tool); every other browser never renders it. */
.wechat-note { margin: 8px 0 0; font-size: 0.85rem; color: var(--quiet); }

/* ---------- responsive ---------- */
@media (max-width: 980px) {
  .steps, .items-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* Two columns here, so a lone last card (odd item count) spans the row. */
  .steps > :last-child:nth-child(${3}n+1), .items-grid > :last-child:nth-child(${3}n+1) { grid-column: auto; }
  .steps > :last-child:nth-child(odd), .items-grid > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  /* Below the desktop breakpoint the header stays ONE line: the inline nav
     hides, the same links ride behind the Menu <details>, and the remaining
     row — brand, account control, Menu toggle — never stacks. */
  .header-row { flex-wrap: nowrap; }
  .site-nav { display: none; }
  .mobile-nav { display: block; margin-left: auto; flex: none; position: relative; }
  .mobile-nav summary { list-style: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 8px; color: var(--quiet); font-size: 0.95rem; }
  .mobile-nav summary::-webkit-details-marker { display: none; }
  .mobile-nav[open] summary, .mobile-nav summary:hover { color: var(--text); background: #1e2531; }
  .mobile-nav-panel { position: absolute; right: 0; top: calc(100% + 8px); z-index: 60; min-width: 210px; max-width: calc(100vw - 32px); display: grid; gap: 2px; padding: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-card); box-shadow: 0 16px 34px rgba(3, 6, 11, 0.6); }
  .mobile-nav-panel a { display: flex; align-items: center; min-height: 44px; padding: 8px 12px; border-radius: 8px; color: var(--quiet); text-decoration: none; font-size: 0.95rem; }
  .mobile-nav-panel a:hover { color: var(--text); background: #1e2531; }
  .mobile-nav-panel a[aria-current="page"] { color: var(--accent); font-weight: 700; }
}
@media (max-width: 860px) {
  .home-first { grid-template-columns: minmax(0, 1fr); }
  .card-col, .follow { grid-column: 1; grid-row: auto; }
  .split, .contact-grid { grid-template-columns: minmax(0, 1fr); }
  .footer-grid { grid-template-columns: minmax(0, 1fr); gap: 22px; }
}
@media (max-width: 560px) {
  .steps { grid-template-columns: minmax(0, 1fr); }
  .tool-card { padding: 18px 16px; }
  .tool-card .dropzone { padding: 16px 14px; }
  .slider-row { grid-template-columns: minmax(86px, auto) minmax(0, 1fr) 58px; gap: 8px; }
  .tool-card .foot .btn-primary { width: 100%; min-width: 0; }
  .tool-card .dropzone .dz-choose { width: 100%; }
  .display { font-size: 2.05rem; }
  .brand { font-size: 0.92rem; min-width: 30px; }
  .brand img { width: 22px; height: 22px; flex: none; }
  /* Touch targets on phones (mobile-compatibility round): the A/B switch
     buttons, the legal TOC and the footer credit reach the 44px thumb
     minimum (the footer nav links already do at every width). Everything
     here sits inside this phone-only query, so the sizes at >=561px — and
     the desktop tool loop at >=980px — stay exactly as they were. */
  .abswitch button { min-height: 44px; }
  .footer-credit { display: inline-flex; align-items: center; min-height: 44px; }
  .legal-toc a { min-height: 44px; padding: 10px 2px; }
}
/* Very narrow phones: trim the row gap and the sign-in control's inline
   padding so brand + Sign in + Menu still share one 64px row at 320px. */
@media (max-width: 380px) {
  .header-row { gap: 4px 6px; }
  [data-shipsite-account] { min-width: 0; }
  [data-shipsite-google-login] { padding: 8px 10px; max-width: 132px; overflow: hidden; text-overflow: ellipsis; }
}

@media (prefers-reduced-motion: reduce) {
  .bar-fill.indeterminate { animation: none; width: 100%; opacity: 0.6; }
  .result { animation: none; }
  .skip-link { transition: none; }
}


.legal-toc-label { margin: 22px 0 4px; font-size: 0.85rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--quiet); }
.footer-brand { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.footer-note { margin: 8px 0 0; color: var(--quiet); font-size: 0.85rem; max-width: 32em; }

/* ---------- legal documents ---------- */
.legal-wrap { max-width: var(--measure); margin-inline: auto; }
.legal-toc { margin: 16px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px 26px; }
.legal-toc a { display: inline-block; padding: 8px 2px; color: var(--accent); font-weight: 600; font-size: 0.95rem; text-decoration: none; }
.legal-toc a:hover { text-decoration: underline; }
.legal-return { margin-top: 36px; }


  .preset-pills { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: -6px 0 14px; padding: 0; }
  .preset-pills li { margin: 0; }
  .preset-pills .pill { font-size: 0.8rem; padding: 4px 10px; border-radius: 999px; background: #12171f; border: 1px solid #2a3342; color: var(--quiet); }
/* ---------- range sliders: the site's own control, not the browser's ---------- */
/* appearance:none with the design's own track and thumb; the track reads at
   3:1 against the panel so the input's extent is visible (WCAG 1.4.11), the
   thumb carries the accent, hover and focus answer visibly. Values sit beside
   each slider's label as text, so the current value is always readable. */
.tool-card input[type="range"] { -webkit-appearance: none; appearance: none; width: 100%; height: 28px; background: transparent; cursor: pointer; margin: 0; }
.tool-card input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: #54627a; }
.tool-card input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 22px; height: 22px; border-radius: 50%; background: var(--accent); border: 2px solid #141a24; margin-top: -9px; transition: transform .12s; }
.tool-card input[type="range"]:hover::-webkit-slider-thumb { transform: scale(1.1); }
.tool-card input[type="range"]:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--accent-bright); outline-offset: 2px; }
.tool-card input[type="range"]::-moz-range-track { height: 4px; border-radius: 2px; background: #54627a; }
.tool-card input[type="range"]::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: var(--accent); border: 2px solid #141a24; }
  .controls-free { margin: 0 0 12px; font-size: 0.85rem; color: var(--quiet); max-width: var(--measure); }
  .switch-note { display: flex; align-items: center; gap: 10px; margin: 8px 0 0; font-size: 0.85rem; color: var(--quiet); }
  .switch-note .bar { flex: 1; min-width: 90px; }
  .result-ab { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
  .result-num { font-size: 0.85rem; color: var(--quiet); font-variant-numeric: tabular-nums; }
  .error-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .error-row .error-line { margin: 0; }
  .btn-retry { flex: none; }
  .progress-note { margin: 8px 0 0; font-size: 0.85rem; color: var(--quiet); }
  .slider-hint { margin: 0; font-size: 0.85rem; color: var(--quiet); }
  .clear-file {
    display: inline-block; margin: 10px 0 0; background: none;
    border: 0; border-radius: 0; color: var(--accent);
    font: inherit; font-size: 0.85rem; padding: 8px 2px; min-height: 44px; cursor: pointer;
    text-decoration: underline; text-underline-offset: 3px;
  }
  .clear-file:hover { color: var(--text); }

/* ---------- desktop: the whole tool loop in one screen (P4/D01) ----------
   From 980px up the card keeps the phone order: input, start, result.
   The rarely used deep controls stay in the collapsed "More options"
   drawer there too, so the first screen shows the few controls a visitor
   decides with and the drop zone carries the screen; opening the drawer
   reveals the full control set in two columns. Phones keep the drawer
   until a file is loaded (the recorded first-screen decision for 390px). */
@media (min-width: 980px) {
  .tool-card { padding: 16px 20px 12px; }
  .tool-card h2 { margin: 0 0 6px; }
  .tool-card .preset-pills { margin: -2px 0 8px; }
  .tool-card .dropzone { padding: 36px 24px; gap: 10px; min-height: 220px; justify-content: center; }
  .tool-card .dropzone.has-file .dz-note { display: none; }
  .tool-card .player { margin-top: 5px; gap: 3px; }
  .tool-card .waveform { height: 36px; }
  .tool-card .more { margin-top: 5px; padding: 2px 12px; }
  .tool-card .more-body { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 22px; padding: 0 0 4px; align-items: center; }
  .tool-card .more-body > * { min-width: 0; }
  .tool-card .more-body .controls-free,
  .tool-card .more-body .slider-row.span-2,
  .tool-card .more-body .field { grid-column: 1 / -1; }
  .tool-card .more-body .controls-free { margin: 0; }
  .tool-card .more-body .slider-row { grid-template-columns: minmax(84px, auto) minmax(0, 1fr) 56px; gap: 6px; }
  .tool-card .more-body .slider-row.has-num { grid-template-columns: minmax(84px, auto) minmax(0, 1fr) 56px 68px; }
  .tool-card .more-body .slider-row.span-2 { grid-template-columns: minmax(84px, auto) minmax(0, 1fr) auto; }
  .tool-card .more-body .pro-zone { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 22px; padding: 5px 12px 7px; align-items: start; }
  .tool-card .more-body input[type="range"] { height: 20px; }
  .tool-card .more-body input[type="number"],
  .tool-card .more-body select { min-height: 32px; padding: 2px 8px; }
  .tool-card .more-body .field { gap: 2px; }
  .tool-card .result { margin-top: 6px; padding: 8px 12px; }
  .tool-card .result .result-ab { margin-top: 6px; }
  .tool-card .progress { margin-top: 4px; }
  .tool-card .foot { margin-top: 6px; }
  /* Format label and select on one row at desktop: the stacked pair cost
     78px of the one-screen loop (post-launch finding, 1440x900). */
  .tool-card .foot .field-format { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 4px 10px; }
  .tool-card .foot .field-format .field-label { margin-bottom: 0; white-space: nowrap; }
  .tool-card .export-row { margin-top: 8px; flex-direction: row; align-items: flex-end; gap: 12px 18px; }
  .tool-card .export-row .field { flex: 1 1 auto; }
  .tool-card .export-row .foot { margin-top: 0; margin-left: auto; flex: none; }
  .tool-card .batch-row { margin-top: 6px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
  .tool-card .batch-row .pro-hint { margin: 0; }
  .tool-card .tool-under { margin-top: 8px; padding-top: 8px; }
}

/* ---------- pricing: one billing toggle, two plan cards ---------- */
.billing-toggle { display: inline-flex; flex-wrap: wrap; gap: 6px; padding: 5px; background: #10151d; border: 1px solid var(--line); border-radius: 12px; margin-top: 18px; }
.billing-opt { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; padding: 8px 16px; border-radius: 8px; font-weight: 600; color: var(--quiet); cursor: pointer; }
.billing-opt input { accent-color: var(--accent); width: 15px; height: 15px; margin: 0; }
.billing-opt:has(input:checked) { color: var(--text); background: #1b2230; }
.billing-opt:hover { color: var(--text); }
.billing-save { color: var(--accent); font-weight: 700; font-size: 0.85em; }
.plans-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-group); margin-top: 20px; align-items: stretch; }
.plan-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-ctl, 14px); padding: 22px 22px 20px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.plan-card h3 { margin: 0; font-size: 1.1rem; }
.plan-figure { display: flex; align-items: baseline; gap: 7px; margin: 0; }
.plan-price { font-size: 46px; font-weight: 700; letter-spacing: -0.02em; color: var(--text); line-height: 1; }
.plan-period { color: var(--quiet); font-size: 1rem; }
.plan-body { color: var(--quiet); font-size: 0.95rem; margin: 2px 0 0; }
.plan-terms { color: var(--quiet); font-size: 0.9rem; margin: 0; }
.plan-cta { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 12px 18px; border-radius: var(--r-ctl, 10px); font-weight: 700; margin-top: auto; text-decoration: none; }
.plan-cta-primary { background: var(--accent); color: #1c1204; border: 1px solid var(--accent); }
.plan-cta-primary:hover { background: var(--accent-bright); border-color: var(--accent-bright); }
.plan-cta-primary:active { background: #d8933c; }
.plan-cta-secondary { border: 1px solid var(--line); color: var(--text); background: transparent; }
.plan-cta-secondary:hover { border-color: var(--quiet); }
.plan-pro { border-color: rgba(232, 163, 76, 0.55); background: rgba(232, 163, 76, 0.06); }
.plan-state { display: none; flex-direction: column; gap: 8px; flex: 1 1 auto; }
.plan-state.on-monthly { display: flex; }
.plan-board:has(#billing-yearly:checked) .plan-state.on-monthly { display: none; }
.plan-board:has(#billing-yearly:checked) .plan-state.on-yearly { display: flex; }
.pricing-table th:nth-child(3), .pricing-table td:nth-child(3) { background: rgba(232, 163, 76, 0.07); }
.table-checked { color: var(--quiet); font-size: 0.85rem; margin: 8px 0 0; }
.pricing-lede { font-size: 1.02rem; max-width: var(--measure); }
.plan-shared { margin: 0 0 var(--space-group); }
.plan-shared-lede { font-weight: 700; margin: 0 0 6px; }
.plan-shared ul { margin: 0; padding-left: 20px; }
.plan-shared li { margin: 4px 0; }
@media (max-width: 860px) { .plans-grid { grid-template-columns: 1fr; } .plan-price { font-size: 40px; } }

/* Pro settings and batch (licence-gated): settable from the start, one card
   at the export moment when a free visitor touches a Pro control. */
.tool-card .more-body .pro-zone { grid-column: 1 / -1; display: grid; gap: 8px; padding: 14px 14px 12px; border: 1px solid var(--line); border-radius: var(--r-card, 14px); }
.pro-col { display: grid; gap: 6px; align-content: start; min-width: 0; }
.pro-row { grid-template-columns: minmax(150px, auto) auto 56px; }
.pro-row .switch { justify-self: start; position: relative; width: 56px; height: 32px; padding: 0; border: 1px solid var(--line); border-radius: 999px; background: #12171f; cursor: pointer; }
.pro-row .switch-knob { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 999px; background: var(--quiet); transition: transform 160ms ease; }
.pro-row .switch[aria-checked="true"] { background: var(--accent); border-color: var(--accent); }
.pro-row .switch[aria-checked="true"] .switch-knob { transform: translateX(24px); background: #1c1204; }
.pro-row .switch:hover { border-color: var(--accent-bright); }
.pro-row .switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pro-row .pro-select { justify-self: start; width: min(220px, 100%); }
.pro-hint { margin: 0; font-size: 0.85rem; color: var(--quiet); }
.batch-row { margin-top: 12px; display: grid; gap: 6px; }
.batch-entry-btn { justify-self: start; min-height: 44px; padding: 10px 18px; border-radius: var(--r-ctl, 10px); border: 1px solid var(--line); background: transparent; color: var(--text); font-weight: 600; cursor: pointer; }
.batch-entry-btn:hover { border-color: var(--accent); }
.batch-entry-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.batch-entry-btn[aria-expanded="true"] { border-color: var(--accent); background: rgba(232, 163, 76, 0.08); }
.pro-tag { margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: var(--accent); color: #1c1204; font-size: 13px; font-weight: 700; vertical-align: 1px; }
.batch-panel { margin-top: 10px; display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: var(--r-card, 14px); }
.visually-hidden-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.batch-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; max-height: 180px; overflow-y: auto; }
.batch-list li { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 0.88rem; color: var(--text); }
.batch-name { overflow-wrap: anywhere; }
.batch-state { white-space: nowrap; color: var(--quiet); }
.batch-state.bad { color: var(--danger); }
.batch-progress { margin: 0; font-size: 0.92rem; color: var(--quiet); }
.batch-cancel { justify-self: start; min-height: 44px; padding: 8px 4px; background: none; border: none; color: var(--quiet); font: inherit; font-size: 0.9rem; text-decoration: underline; cursor: pointer; }
.batch-cancel:hover { color: var(--text); }
.batch-cancel:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 640px) { .pro-row { grid-template-columns: minmax(120px, auto) auto 48px; } .batch-entry-btn { width: 100%; } }

/* ---------- purchased state (Pro active) ----------
   AccountArea's ProBadge inside a tool card: the pill gets its own line
   under the preset pills (the header's pill carries its inline look). */
.tool-card .pro-active-line { margin: 0 0 12px; }
`;
