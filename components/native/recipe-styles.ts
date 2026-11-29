// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>;
// the platform ships no stylesheet of its own, so the site's look is this
// recipe and the styles its engineer writes. Rules that fetch, execute or
// cover the page are not allowed in it.
//
// Engineer notes (this build):
// - Control edges are #6E857C, not #3A4A44: #3A4A44 on surface #182823 is
//   1.6:1, under the 3:1 non-text contrast floor (controls:contrast).
// - Hover/pressed answers change the fill or the text colour, not just a 1px
//   border tone (controls:answer reads a lone 1px shift as a hairline).
// - Selects get the design's own chevron; ranges get Firefox track/thumb too.
export const recipeStyles: string = `:root{--background:#0F1B18;--surface:#182823;--surface-2:#20302B;--text:#F1ECE0;--text-quiet:#A9BDB4;--accent:#F2B84B;--secondary:#7FB6A4;--space-related:12px;--space-group:32px;--space-section:88px;--radius:10px;--radius-lg:16px;--container:1200px;--measure:72ch;--edge:#6E857C;font-family:'Karla','Segoe UI',sans-serif;color-scheme:dark}
html{background:var(--background)}
/* Ink token scoped to the fills it paints (accent gold), not the page ground:
   #201603 is ink-on-gold and must never be read against --background. */
.btn-primary,.contact-send,.srv-play,.skip-link,input[type=range]{--accent-ink:#201603}
body{color:var(--text);font-size:17px;line-height:1.6;margin:0}
h1,h2,h3,.lead{font-family:'Syne','Segoe UI',sans-serif;text-wrap:balance;line-height:1.15;letter-spacing:-0.01em}
p,li,figcaption{text-wrap:pretty}
.container{max-width:var(--container);margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}
.prose{max-width:var(--measure)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;border-radius:var(--radius);border:1px solid transparent;font:inherit;font-weight:700;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease,transform .1s ease}
.btn-primary{background:var(--accent);color:var(--accent-ink)}
.btn-primary:hover{background:#EDAF3D}
.btn-primary:active{background:#DFA83C;transform:translateY(1px)}
.btn-primary[aria-disabled="true"]{background:rgba(242,184,75,.2);color:#F6CF8F;border-color:rgba(242,184,75,.55);cursor:pointer}
.btn-secondary{background:transparent;color:var(--text);border-color:var(--edge)}
.btn-secondary:hover{border-color:var(--accent);color:var(--accent);background:rgba(242,184,75,.08)}
.btn-secondary:active{background:rgba(242,184,75,.16);transform:translateY(1px)}
.btn:focus-visible,a:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible,[role="slider"]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
a.quiet-link{color:var(--text-quiet);text-decoration:underline;text-underline-offset:3px;min-height:24px;display:inline-block}
a.quiet-link:hover{color:var(--accent)}
.dropzone{border:2px dashed var(--edge);border-radius:var(--radius-lg);background:var(--surface);padding:20px;text-align:center;color:var(--text-quiet);transition:border-color .15s ease,background .15s ease,color .15s ease}
.dropzone:hover{border-color:var(--secondary);color:var(--text)}
.dropzone.drag-over{border-color:var(--accent);background:var(--surface-2);color:var(--text)}
select,input[type=number],input[type=text],textarea{appearance:none;background:var(--surface-2);color:var(--text);border:1px solid var(--edge);border-radius:var(--radius);min-height:44px;padding:0 14px;font:inherit}
textarea{padding:10px 14px;min-height:130px;resize:vertical;width:100%}
select{padding-right:38px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23A9BDB4' stroke-width='2'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center}
select:hover,input[type=number]:hover,input[type=text]:hover,textarea:hover{border-color:var(--secondary)}
input[type=range]{appearance:none;-webkit-appearance:none;accent-color:var(--accent);height:44px;background:transparent;width:100%}
input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:var(--edge)}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:var(--accent);margin-top:-8px;border:2px solid var(--accent-ink)}
input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:var(--edge)}
input[type=range]::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:var(--accent);border:2px solid var(--accent-ink)}
[data-wave]{display:block}
[data-wave] .bar{fill:var(--accent)}
.progressbar{height:6px;border-radius:3px;background:var(--edge)}
.progressbar>span{display:block;height:100%;border-radius:3px;background:var(--accent)}
.progress-chips [data-step-chip][data-done="true"]{color:var(--accent)}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media (max-width:900px){.row{display:block}.row>*{width:100%!important}}`;
