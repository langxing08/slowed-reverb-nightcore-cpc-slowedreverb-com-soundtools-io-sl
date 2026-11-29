import type { ReactNode } from "react";
import type { PageContent, PageSection, PageTable } from "@/lib/content";
import { SiteFooter, SiteHeader, SkipLink } from "../site/SiteChrome";
import { SrvTool } from "../site/SrvTool";
import { uiStringsEn } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { SpeedFigure, FormatsFigure } from "./Figures";

const s = uiStringsEn;

// Render [label](href) markdown links from the approved copy.
function mdNodes(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <a key={`md-${k++}`} href={m[2]}>
        {m[1]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function TableBlock({ table }: { table: PageTable }) {
  const cols = table.columns ?? [];
  const rows = table.rows ?? [];
  return (
    <div className="table-scroll">
      <table className="cmp-table">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cells[0]}>
              {r.cells.map((cell, j) => (
                <td key={j} data-label={cols[j]}>
                  {j === 0 ? <strong>{cell}</strong> : mdNodes(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionBlock({ sec }: { sec: PageSection }) {
  const banded = sec.table != null || sec.id === "free-vs-pro";
  const isAlert = sec.id === "privacy-note";
  return (
    <section className={banded ? "section section-band" : "section"} id={sec.id}>
      <div className="container">
        <div className="section-head">
          <h2 className="section-h2">{sec.title}</h2>
          {sec.body && !isAlert ? <p className="section-lede">{mdNodes(sec.body)}</p> : null}
        </div>
        {isAlert ? (
          <div className="alert-box">
            {sec.body ? <p>{mdNodes(sec.body)}</p> : null}
            {sec.items?.map((it) => (
              <p className="alert-extra" key={it.title}>
                {mdNodes(it.body)}
              </p>
            ))}
          </div>
        ) : (
          <>
            {sec.id === "how-it-works" ? <PipelineFigure /> : null}
            {sec.id === "presets" ? <SpeedFigure /> : null}
            {sec.steps ? (
              <div className="steps-grid">
                {sec.steps.map((st, i) => (
                  <div className="step" key={st.title}>
                    <span className="step-num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <h3>{st.title}</h3>
                    <p>{mdNodes(st.body)}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {sec.table ? <TableBlock table={sec.table} /> : null}
            {sec.items ? (
              <div className="cards-grid">
                {sec.items.map((it) => (
                  <div className="card" key={it.title}>
                    <h3>{it.title}</h3>
                    <p>{mdNodes(it.body)}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {sec.id === "free-vs-pro" ? <FormatsFigure /> : null}
          </>
        )}
      </div>
    </section>
  );
}

export default function HomeView({ route, content, config }: NativeRouteProps) {
  const path = route.path;
  return (
    <>
      <SkipLink />
      <SiteHeader config={config} path={path} />
      <main id="main">
        <div className="container hero-row">
          <div className="hero-copy">
            <h1>{content.h1}</h1>
            <p className="hero-lede">{mdNodes(content.heroText)}</p>
            <div className="hero-ctas">
              {content.ctas.map((c, i) => {
                if (c.action === "checkout") return null;
                const href = path === "/" && (c.href === "/" || c.href === "") ? "#tool" : c.href;
                return (
                  <a key={c.label} className={i === 0 && c.primary ? "btn-secondary hero-cta" : "quiet-link"} href={href}>
                    {c.label}
                  </a>
                );
              })}
            </div>
          </div>
          <div className="hero-tool">
            <SrvTool strings={uiStringsEn} />
          </div>
        </div>
        {content.sections.map((sec) => (
          <SectionBlock key={sec.id} sec={sec} />
        ))}
        {content.faq && content.faq.length > 0 ? (
          <section className="section" id="faq">
            <div className="container">
              <div className="section-head">
                <h2 className="section-h2">{s.faqTitle}</h2>
              </div>
              <div className="faq-list">
                {content.faq.map((f) => (
                  <details className="faq" key={f.question}>
                    <summary>{f.question}</summary>
                    <p>{mdNodes(f.answer)}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}


// Hand-drawn from the tool's own peak math (computePeaks): the same beats as
// they are, then at 0.8x speed with the fading reverb tail each hit leaves.
const PIPE_ORIG = [38, 58, 44, 66, 40, 62, 48, 70, 42, 60, 46, 64, 38, 54];
const PIPE_SLOW = [46, 70, 52, 78, 48, 72, 56, 82];
const PIPE_TAIL = [64, 46, 32, 22, 14, 8];

function PipelineFigure() {
  const tailOpacity = [0.5, 0.38, 0.28, 0.2, 0.14, 0.09];
  return (
    <figure className="pipeline-figure">
      <svg viewBox="0 0 720 210" role="img" aria-label="Illustration: an original beat pattern above, and below the same beats slowed to 0.8x and spread wider, each followed by a fading reverb tail">
        <text x="40" y="26" fontSize="13" fill="#A9BDB4">Original</text>
        {PIPE_ORIG.map((h, i) => (
          <rect key={"o" + i} x={40 + i * 26} y={64 - h / 2} width={10} height={h} rx={3} fill="#A9BDB4" />
        ))}
        <text x="40" y="118" fontSize="13" fill="#F2B84B">Slowed + reverb (0.8x)</text>
        {PIPE_SLOW.map((h, i) => (
          <rect key={"s" + i} x={40 + i * 54} y={176 - h / 2} width={10} height={h} rx={3} fill="#F2B84B" />
        ))}
        {PIPE_TAIL.map((h, i) => (
          <rect key={"t" + i} x={472 + i * 40} y={176 - h / 2} width={10} height={h} rx={3} fill="#F2B84B" opacity={tailOpacity[i]} />
        ))}
      </svg>
      <figcaption>
        The same beats as they are, then slowed to 0.8&times; with reverb: every hit lands later, sits further apart, and leaves a fading tail behind it. Your own file&rsquo;s waveform is drawn the same way, and every step of this happens on your device.
      </figcaption>
    </figure>
  );
}
