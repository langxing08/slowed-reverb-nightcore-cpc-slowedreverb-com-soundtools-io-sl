// The night-desk recipe: tokens, controls and the layout chrome, all in one
// stylesheet the PageRenderer injects. Navy ground, amber accent, one scale
// for section rhythm and type.
export const recipeStyles: string = `:root{--background:#081a2c;--surface:#0e2740;--surface-2:#143355;--text:#eaf1f8;--quiet:#a8bacd;--accent:#f2b544;--line:#55759e;--r-card:14px;--r-ctl:10px;--space-section:clamp(56px,8vw,96px)}
html{background:var(--background);color:var(--text);font:400 17px/1.65 'Public Sans','Segoe UI',sans-serif}
h1,h2,h3{font-family:'Outfit','Avenir Next','Segoe UI',sans-serif;font-weight:600;letter-spacing:-.01em;text-wrap:balance}
p,li,figcaption{text-wrap:pretty}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:3px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.container{max-width:1180px;margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:var(--r-ctl);font:600 16px 'Public Sans','Segoe UI',sans-serif;transition:background-color .18s ease,transform .1s ease;cursor:pointer}
.btn-primary{--accent-ink:#2a1b03;background:var(--accent);color:var(--accent-ink);border:0}
.btn-primary:hover{background:#f7c765}
.btn-primary:active{background:#dfa22e;transform:scale(.98)}
.btn-primary[aria-disabled=true]{background:#4c4227;color:#b7ad92}
.btn-secondary{background:transparent;color:var(--text);border:1px solid var(--line);border-radius:var(--r-ctl)}
.btn-secondary:hover{background:#1a3d63}
.btn-secondary:active{background:#21507f}
.btn-sample{background:transparent;color:var(--quiet);border:1px solid var(--line);border-radius:var(--r-ctl);min-height:44px;padding:0 16px;font:600 15px 'Public Sans',sans-serif;cursor:pointer}
.btn-sample:hover{color:var(--text);border-color:var(--accent)}
/* Secondary quick action (Half-time): an underlined text link, not a second
   button-shaped control on the first screen — the one-button rule keeps the
   primary path obvious. Hit area stays at or over 24px. */
.link-btn{background:none;border:0;padding:2px 0;min-height:24px;font:600 14px 'Public Sans',sans-serif;color:var(--accent);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.link-btn:hover{color:var(--text)}
/* Narrow screens: two-column setting tables stack to label-over-value. The
   column headers stay visible and lay out on one line each (inline-block,
   natural width) so no header or cell wraps one word per line (word-per-line
   at 390px on /daycore/). */
@media (max-width:520px){.data-table-wrap.stackable thead{display:block;border-bottom:1px solid var(--line);padding:0 0 8px;margin-bottom:4px}.data-table-wrap.stackable th{display:inline-block;width:auto;padding:2px 0;text-align:left}.data-table-wrap.stackable th+th{margin-left:14px;padding-left:14px;border-left:1px solid var(--line)}.data-table-wrap.stackable table,.data-table-wrap.stackable tbody,.data-table-wrap.stackable tr,.data-table-wrap.stackable td{display:block;width:100%;border:0;padding:2px 0}.data-table-wrap.stackable tr{border-bottom:1px solid var(--line);padding:10px 2px}.data-table-wrap.stackable tr:last-child{border-bottom:0}.data-table-wrap.stackable td:first-child{font-weight:700}}
.btn-retry{min-height:44px}
.dropzone{border:2px dashed var(--line);background:var(--surface-2);border-radius:var(--r-card);padding:28px 20px;text-align:center;cursor:pointer;transition:border-color .18s ease;display:block;width:100%}
.dropzone:hover,.dropzone.dragover{border-color:var(--accent)}
.dropzone:active{background:#1a3d63}
.dropzone[aria-disabled=true]{opacity:.55;cursor:not-allowed}
.dz-note{color:var(--quiet);font-size:14px;margin-top:6px}
.file-name{color:var(--text);font-weight:600}
.file-dur{color:var(--quiet);font-size:14px;margin-left:8px}
.sr-file-input{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
select,input[type=text]{appearance:none;background:var(--surface-2);color:var(--text);border:1px solid var(--line);border-radius:var(--r-ctl);min-height:44px;padding:0 12px;transition:background-color .18s ease;font:inherit}
select:hover{background:#1a3d63}
select:disabled{opacity:.55}
input[type=range].slider{appearance:none;accent-color:var(--accent);width:100%;min-height:44px;background:transparent;cursor:pointer}
input[type=range].slider::-webkit-slider-thumb{appearance:none;width:22px;height:22px;border-radius:50%;background:var(--accent);border:2px solid #081a2c}
.slider-row{display:grid;grid-template-columns:110px 1fr 64px;gap:12px;align-items:center}
.slider-row output{font-variant-numeric:tabular-nums;text-align:right;color:var(--text)}
.more{display:block}
[data-state=loaded] .more,[data-state=playing] .more,[data-state=done] .more{display:block}
.more summary{cursor:pointer;color:var(--quiet);min-height:44px;display:flex;align-items:center;font-size:15px}
.more summary:hover{color:var(--text)}
.more-body{padding-top:10px;display:grid;gap:14px}
.half-row{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.check{display:flex;gap:10px;align-items:center;min-height:44px;color:var(--text);font-size:15px}
.check input[type=checkbox]{width:20px;height:20px;accent-color:var(--accent)}
@media(max-width:700px){.dropzone .btn,.foot .btn{width:100%}}
.result{opacity:0;transform:translateY(10px);transition:opacity .28s ease,transform .28s ease}
[data-state=done] .result,[data-state=playing] .result{opacity:1;transform:none}
.result-num{font-family:'Outfit',sans-serif;font-weight:600;font-size:26px;font-variant-numeric:tabular-nums}
.result-sub{color:var(--quiet);font-size:14px}
.fileline{color:var(--quiet);font-size:14px;overflow-wrap:anywhere}
.alert-error{display:none}
[data-state=error] .alert-error{display:block;background:#3a1520;border:1px solid #c04a5e;color:#f6d5da;border-radius:var(--r-ctl);padding:12px 14px;font-size:15px}
.error-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.waveform{width:100%;height:64px;display:block}
.waveform .played{fill:var(--accent)}
.waveform .rest{fill:var(--surface-2)}
.transport{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.transport .time{font-variant-numeric:tabular-nums;color:var(--quiet);font-size:14px}
.progress{height:10px;border-radius:6px;background:var(--surface-2);overflow:hidden;position:relative}
.progress .bar{height:100%;background:var(--accent);width:0%;transition:width .2s linear}
.progress.indeterminate .bar{width:38%;animation:slide 1.1s ease-in-out infinite alternate}
@keyframes slide{from{margin-left:0}to{margin-left:62%}}
.stages{display:flex;gap:8px;flex-wrap:wrap;padding:0;margin:0;list-style:none}
.stage-chip{font-size:13px;color:var(--quiet);border:1px solid var(--line);border-radius:999px;padding:4px 10px}
.stage-chip.done{color:var(--text);border-color:var(--accent)}
.stage-line{color:var(--quiet);font-size:14px}
.pill{display:inline-block;background:var(--surface-2);border:1px solid var(--line);border-radius:999px;padding:3px 12px;font-size:14px;font-variant-numeric:tabular-nums}
.preset-pills{display:flex;gap:8px;flex-wrap:wrap;padding:0;margin:0;list-style:none}
.sample-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:14px}
.sample-credit{color:var(--quiet);font-size:13px}
.sample-lead{color:var(--quiet);font-size:14px}
.tool-privacy{color:var(--quiet);font-size:13px;margin-top:12px}
.tool-switcher{display:flex;gap:10px 22px;flex-wrap:wrap;margin-top:18px;padding:0;list-style:none}
.ctas{display:flex;flex-wrap:wrap;gap:6px 22px;padding:0;margin:0}
.tool-switcher a{display:inline-flex;align-items:center;min-height:40px;color:var(--quiet);font-size:15px}
.tool-switcher a:hover{color:var(--accent)}
.switch-note{color:var(--quiet);font-size:14px}
.abswitch{display:inline-flex;border:1px solid var(--line);border-radius:999px;overflow:hidden}
.abswitch button{background:transparent;color:var(--quiet);border:0;min-height:40px;padding:0 16px;font:600 15px 'Public Sans',sans-serif;cursor:pointer}
.abswitch button.on{--accent-ink:#2a1b03;background:var(--accent);color:var(--accent-ink)}
.result-ab{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
/* --- chrome --- */
.skip-link{position:fixed;left:0;top:0;transform:translateY(-110%);--accent-ink:#2a1b03;background:var(--accent);color:var(--accent-ink);padding:10px 16px;border-radius:0 0 var(--r-ctl) 0;z-index:50}
.skip-link:focus{transform:none}
.site-header{background:var(--surface)}
.header-row{display:flex;align-items:center;gap:28px;min-height:64px}
.brand{font-family:'Outfit',sans-serif;font-weight:600;font-size:19px;color:var(--text);text-decoration:none;display:inline-flex;align-items:center;gap:10px}
.brand svg{display:block}
.site-nav{display:flex;gap:6px 22px;margin-left:auto;flex-wrap:wrap}
.site-nav a{color:var(--quiet);text-decoration:none;padding:10px 4px;font-size:16px}
.site-nav a:hover{color:var(--text)}
.site-nav a[aria-current=page]{color:var(--accent)}
.mobile-nav{display:none}
@media(max-width:900px){
 .site-nav{display:none}
 .mobile-nav{display:inline-flex;margin-left:auto;background:transparent;border:1px solid var(--line);border-radius:var(--r-ctl);min-width:44px;min-height:44px;align-items:center;justify-content:center;color:var(--text);cursor:pointer}
 .mobile-nav:not([open]) .mobile-nav-panel{display:none}
.mobile-nav-panel{background:var(--surface);padding:8px clamp(16px,4vw,32px) 16px}
 .mobile-nav-panel a{display:block;padding:12px 4px;color:var(--quiet);text-decoration:none;font-size:17px}
}
/* --- home first screen --- */
.home-first{display:grid;grid-template-columns:6fr 6fr;gap:clamp(28px,4vw,56px);align-items:center;padding-block:clamp(32px,5vw,64px)}
@media(max-width:900px){.home-first{grid-template-columns:1fr;padding-block:24px}}
@media(max-width:700px){
  /* Phone: headline, then the tool, then the lede and the rest — the tool
     starts in the upper half of the first screen. */
  .home-first{display:flex;flex-direction:column;gap:18px}
  .intro{display:contents}
  .intro .display{order:1}
  .card-col{order:2}
  .intro .lede{order:3}
  .follow{order:4}
}
/* Slowed-vs-original envelope figure: the one graphic under "How it works". */
figure.slowed-figure{margin:28px 0 0}
.formats-figure{margin:28px 0 0;max-width:560px}
.formats-figure .format-row{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.formats-figure .format-row>span:first-child{flex:0 0 auto;min-width:15ch;font-size:13px;color:var(--quiet)}
.formats-figure .format-bar{height:18px;border-radius:4px;background:var(--accent);opacity:.85;min-width:0}
.formats-figure .format-bar.wav{opacity:.5}
.formats-figure .format-size{flex:0 0 auto;font-size:13px;color:var(--quiet)}
.formats-figure figcaption{color:var(--quiet);font-size:14px;margin-top:8px}
.slowed-figure .wave-row{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.slowed-figure .wave-row svg{flex:1;min-width:0;height:auto;display:block}
.wave-bars{flex:1;display:flex;align-items:center;gap:2px;min-width:0;height:52px}
.wave-bars i{flex:1;min-width:1px;border-radius:1px;background:var(--surface-2)}
.wave-slowed .wave-bars i{background:var(--accent)}
.wave-verb .wave-bars i{background:var(--accent)}
.wave-bass .wave-bars i{background:var(--line)}
.slowed-figure .wave-row span{flex:0 0 auto;font-size:13px;color:var(--quiet);min-width:8ch}
.slowed-figure figcaption{color:var(--quiet);font-size:14px;margin-top:8px}
.display{font-size:clamp(30px,4vw,52px);line-height:1.12;text-wrap:balance;margin:0 0 14px}
.lede{color:var(--quiet);font-size:18px;max-width:44ch;margin:0 0 18px}
.facts{display:flex;gap:8px 16px;flex-wrap:wrap;padding:0;margin:0;list-style:none;color:var(--quiet);font-size:14px}
.card{background:var(--surface);border-radius:var(--r-card);padding:clamp(18px,2.5vw,28px)}
.card-col{display:grid;gap:16px}
.follow{margin-top:14px}
.cta-link{display:inline-flex;align-items:center;min-height:40px;color:var(--quiet);font-size:15px}
.cta-link:hover{color:var(--accent)}
.intro .facts{margin-top:4px}
/* --- sections below --- */
section.section{margin-top:var(--space-section)}
.section h2{font-size:clamp(24px,3vw,32px);margin:0 0 14px}
.section h3{font-size:20px;margin:0 0 10px}
.section-body{max-width:76ch}
.section-body p{margin:0 0 12px}
.split{display:grid;grid-template-columns:minmax(0,76ch) minmax(240px,1fr);gap:clamp(24px,4vw,48px);align-items:start}
@media(max-width:900px){.split{grid-template-columns:1fr}}
.prose-side{color:var(--quiet);font-size:15px}
ol.steps{margin:0;padding:0;list-style:none;counter-reset:step;display:grid;gap:14px}
ol.steps li{counter-increment:step;position:relative;padding-left:44px}
ol.steps li::before{content:counter(step);position:absolute;left:0;top:2px;width:28px;height:28px;border-radius:50%;background:var(--surface-2);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:var(--accent)}
.items-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;padding:0;margin:0;list-style:none}
.item-card{background:var(--surface);border-radius:var(--r-card);padding:20px;display:grid;gap:8px;align-content:start}
.item-card p{margin:0;color:var(--quiet);font-size:15px}
figure.process-figure{margin:0}
figure.process-figure svg{width:100%;height:auto;display:block}
figcaption{color:var(--quiet);font-size:14px;margin-top:8px}
.data-table-wrap{overflow-x:auto;border-radius:var(--r-card)}
table.data-table{width:100%;border-collapse:collapse;font-size:15px;background:var(--surface);border-radius:var(--r-card)}
table.data-table caption{text-align:left;color:var(--quiet);font-size:14px;padding:10px 14px}
table.data-table th,table.data-table td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
table.data-table thead th{color:var(--quiet);font-weight:600;font-size:14px}
tr:last-child td{border-bottom:0}
.table-checked{color:var(--quiet);font-size:13px;margin-top:8px}
.faq-list{display:grid;gap:0;max-width:76ch;padding:0;margin:0;list-style:none}
.faq-list summary{cursor:pointer;padding:16px 0;font-weight:600;font-family:'Outfit',sans-serif;font-size:17px;min-height:44px;display:flex;align-items:center}
.faq-list li{border-bottom:1px solid var(--line)}
.faq-a{color:var(--quiet);padding:0 0 16px;margin:0}
.closing{text-align:center;padding-bottom:var(--space-section)}
.closing-line{font-family:'Outfit',sans-serif;font-size:clamp(22px,3vw,30px);font-weight:600;margin:0 0 18px}
.closing p{color:var(--quiet);max-width:60ch;margin:0 auto 20px}
/* --- page head, legal, contact --- */
.page-head{padding-block:clamp(32px,5vw,56px) 0}
.page-head h1{font-size:clamp(30px,4vw,44px);margin:0 0 10px}
.page-lede{color:var(--quiet);font-size:18px;max-width:56ch;margin:0}
.legal-wrap{display:grid;grid-template-columns:220px minmax(0,76ch);gap:clamp(24px,4vw,56px);padding-block:var(--space-section)}
@media(max-width:900px){.legal-wrap{grid-template-columns:1fr}}
.legal-toc-label{color:var(--quiet);font-size:14px;font-weight:600;margin:0 0 8px}
.legal-toc{display:grid;gap:8px;padding:0;margin:0;list-style:none}
.legal-toc a{color:var(--quiet);font-size:15px}
.legal-toc a:hover{color:var(--accent)}
.legal section{margin-top:var(--space-section)}
.legal h2{font-size:clamp(22px,3vw,28px);margin:0 0 12px}
.legal p{margin:0 0 12px}
.legal-return{display:inline-block;margin-top:8px}
.contact-grid{display:grid;grid-template-columns:minmax(0,60ch) minmax(240px,1fr);gap:clamp(24px,4vw,56px);padding-block:var(--space-section);align-items:start}
@media(max-width:900px){.contact-grid{grid-template-columns:1fr}}
.contact-form-panel{background:var(--surface);border-radius:var(--r-card);padding:clamp(18px,2.5vw,28px);display:grid;gap:14px}
.field{display:grid;gap:6px}
.field-label{font-weight:600;font-size:15px}
.field input,.field textarea{background:var(--surface-2);color:var(--text);border:1px solid var(--line);border-radius:var(--r-ctl);padding:10px 12px;font:inherit;min-height:44px}
.field textarea{min-height:140px;resize:vertical}
.field-note{color:var(--quiet);font-size:13px}
.form-actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.contact-aside{display:grid;gap:14px;align-content:start}
.contact-help{color:var(--quiet);font-size:15px}
.contact-help-list{display:grid;gap:8px;padding:0;margin:0;list-style:none;color:var(--quiet);font-size:15px}
.help-lead{font-weight:600;color:var(--text)}
.help-body{margin:0}
.status{color:var(--quiet);font-size:15px}
/* --- footer --- */
.site-footer{background:var(--surface);margin-top:var(--space-section);padding-block:clamp(32px,5vw,56px) 28px}
.footer-grid{display:grid;grid-template-columns:2fr repeat(auto-fit,minmax(160px,1fr));gap:24px 32px}
.footer-brand{font-family:'Outfit',sans-serif;font-weight:600;font-size:18px}
.footer-tagline{color:var(--quiet);font-size:14px;margin:6px 0 0;max-width:32ch}
.footer-group{display:grid;gap:6px;align-content:start}
.footer-name{color:var(--quiet);font-size:13px;font-weight:600;letter-spacing:.02em}
.footer-group a{color:var(--quiet);font-size:15px;text-decoration:none;padding:2px 0}
.footer-group a:hover{color:var(--accent)}
.footer-group ul{display:grid;gap:6px;padding:0;margin:0;list-style:none}
.footer-credit{color:var(--quiet);font-size:14px;margin:24px 0 0}
.footer-smallprint{color:var(--quiet);font-size:13px;margin-block:8px 0}
.footer-note{color:var(--quiet);font-size:13px;margin:4px 0 0}
footer .footer-group a{display:inline-block}
/* P4: the whole loop (input, preview, settings, export) fits the first screen
   at 1440x900 with a file loaded — desktop-only compression; mobile keeps the
   stacked single column. Every slider field also carries a visible 3:1 edge. */
input[type=range].slider{border:1px solid #6d87a8;border-radius:10px;background:rgba(11,33,54,.45)}
@media(min-width:920px){
.tool-card{padding:16px 22px}
.tool-card h2{margin:0 0 6px;font-size:19px}
.preset-pills{margin:0 0 8px}
.wave{height:44px}
.more{margin-top:8px}
.more-summary{min-height:34px;padding:4px 0}
.more-body{padding-top:8px;grid-template-columns:repeat(3,1fr);gap:8px 20px}
.more-body>.controls-free,.more-body>.slider-row.span-2,.more-body>.half-row{grid-column:1/-1}
.dropzone.has-file{padding:10px 14px}
.foot{margin-top:8px}
.result{margin-top:8px}
.result-sub{margin:4px 0 0;font-size:13px}
.result-ab{margin-top:6px}
.tool-under{margin-top:8px}
.sample-row{gap:12px}
.sample-credit{margin:4px 0 0}
.tool-privacy{margin:4px 0 0}
}

@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}.progress.indeterminate .bar{animation:none}.result{opacity:1;transform:none}}`;
