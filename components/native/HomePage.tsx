// The home page: one tool — the slowed + reverb maker as the first-screen
// hero. The four companion makers each have their own route (the owner's
// one-page-one-tool rule), so the row under the hero links straight to them
// instead of embedding their tools here, and the sections the owner approved
// (content.home.json) follow in their order.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import SlowedReverbTool from "@/components/native/SlowedReverbTool";
import {
  BASS_BOOST_VARIANT,
  DAYCORE_VARIANT,
  NIGHTCORE_VARIANT,
  SPED_UP_VARIANT,
} from "@/lib/tool-variants";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { PageContent, PageImage, PageSection, PageTable, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export default function HomePage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const path = route.path ?? "/";
  // The four companion makers, in the order the owner listed them. Each
  // lives on its own route; the row's labels reuse each variant's own words
  // so the links name every tool exactly as its own page's card does.
  const homeTools = [
    { id: "nightcore", variant: NIGHTCORE_VARIANT },
    { id: "sped-up", variant: SPED_UP_VARIANT },
    { id: "daycore", variant: DAYCORE_VARIANT },
    { id: "bass-boost", variant: BASS_BOOST_VARIANT },
  ].map(({ id, variant }) => ({
    id,
    href: `/${id}/`,
    label: { ...t, ...variant.strings }.toolTitle,
  }));
  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <section className="home-first container">
          <div className="intro">
            <h1 className="display">{content.h1}</h1>
            <p className="lede">
              <Rich text={content.heroText} />
            </p>
          </div>
          <div className="card-col">
            <SlowedReverbTool strings={t} />
          </div>
          <div className="follow">
            <ul className="facts">
              <li>{t.factFormats}</li>
              <li>{t.factWatermark}</li>
              <li>{t.factFree}</li>
            </ul>
            {content.ctas && content.ctas.length > 0 ? (
              <div className="ctas">
                {content.ctas.map((cta) => (
                  <a key={cta.href} className="cta-link" href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Anchor row under the hero: the four companion makers each live on
            their own route (one page, one tool), where their depth belongs —
            this row hands the visitor straight to them. The slowed + reverb
            hero above stays this page's one tool. */}
        <div className="container">
          <div className="tool-switcher">
            {homeTools.map((tool) => (
              <a key={tool.id} className="tool-switch-link" href={tool.href}>
                {tool.label}
              </a>
            ))}
          </div>
        </div>

        {content.sections.map((section) => (
          <HomeSection
            key={section.id}
            section={section}
            strings={t}
            faq={section.id === "faq" ? content.faq : undefined}
          />
        ))}

        {content.faq && content.faq.length > 0 && !content.sections.some((s) => s.id === "faq") ? (
          <section className="section container" id="faq">
            <h2>{t.faqHeading}</h2>
            <FaqList items={content.faq} />
          </section>
        ) : null}

        {/* The page's last word (closing-entry rule): one line and one action
            in the tool's own verb, linking back to the tool section above. */}
        <section className="section container closing">
          <p className="closing-line">{t.closingLine}</p>
          <a className="btn btn-primary" href="#tool">
            {t.closingCta}
          </a>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function HomeSection({
  section,
  strings,
  faq,
}: {
  section: PageSection;
  strings: ReturnType<typeof uiStringsFor>;
  faq?: PageContent["faq"];
}) {
  const band = section.id === "private" ? " band" : "";
  const split = Boolean(section.image) && Boolean(section.body || section.items);
  return (
    <section id={section.id} className={`section${band}`}>
      <div className="container">
      {split ? (
        <>
          <div className="split">
            <div className="prose-side">
              <h2>{section.title}</h2>
              {section.body ? (
                <p className="section-body">
                  <Rich text={section.body} />
                </p>
              ) : null}
            </div>
            <Figure image={section.image} />
          </div>
          {section.items?.length ? <ItemsGrid items={section.items} /> : null}
        </>
      ) : (
        <>
          <h2>{section.title}</h2>
          {section.body ? (
            <p className="section-body">
              <Rich text={section.body} />
            </p>
          ) : null}
          {section.id === "private" ? <ProcessFigure strings={strings} /> : null}
          {section.id === "how-it-works" ? <SlowedFigure /> : null}
          {section.id === "get-the-sound" ? <ControlsFigure /> : null}
          {section.id === "files-and-formats" ? <FormatsFigure /> : null}
          {section.steps?.length ? <Steps steps={section.steps} /> : null}
          {section.items?.length ? <ItemsGrid items={section.items} /> : null}
          {section.table ? <TableBlock table={section.table} strings={strings} /> : null}
          {faq && faq.length > 0 ? <FaqList items={faq} /> : null}
          {!split ? <Figure image={section.image} /> : null}
        </>
      )}
      </div>
    </section>
  );
}

// FAQ entries render as details/summary blocks that flow with the column
// width (never a fixed px width — that pushed the page past phone screens).
function FaqList({ items }: { items: NonNullable<PageContent["faq"]> }) {
  return (
    <div className="faq-list">
      {items.map((item) => (
        <details key={item.question} className="faq">
          <summary>{item.question}</summary>
          <div className="faq-a">
            <Rich text={item.answer} />
          </div>
        </details>
      ))}
    </div>
  );
}

// Where the work runs — the one figure on this stretch of the page. It shows
// the maker's four stages as the tool itself names them, and its caption says
// what the section claims: the whole chain runs in the tab.
function ProcessFigure({ strings }: { strings: ReturnType<typeof uiStringsFor> }) {
  return (
    <figure className="process-figure">
      <div className="process-row">
        <span className="stage-chip done">{strings.stageDecode}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageRender}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageEncode}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageSave}</span>
      </div>
      <figcaption>{strings.procCaption}</figcaption>
    </figure>
  );
}

// What 0.8× + reverb does to a song's envelope, drawn in code: the same
// bars, stretched and slowed, with the reverb tail ringing on after the
// original ends. The caption states exactly what the two rows show.
function SlowedFigure() {
  const bars = (seed: number, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const v = Math.abs(Math.sin(i * 0.7 + seed) * 0.6 + Math.sin(i * 0.23 + seed * 2) * 0.4);
      return Math.max(6, Math.round(v * 46));
    });
  const row = (heights: number[], cls: string, label: string) => (
    <div className={`wave-row ${cls}`}>
      <span className="wave-label">{label}</span>
      <span className="wave-bars" aria-hidden="true">
        {heights.map((h, i) => (
          <i key={i} style={{ height: `${h}px` }} />
        ))}
      </span>
    </div>
  );
  const original = bars(3, 44);
  const slowed = bars(3, 36);
  const tail = Array.from({ length: 12 }, (_, i) => Math.max(5, Math.round(38 * Math.exp(-i / 4))));
  return (
    <figure className="slowed-figure">
      {row(original, "wave-original", "Original, 1.0×")}
      {row([...slowed, ...tail], "wave-slowed", "Slowed 0.8× + reverb")}
      <figcaption>
        The same passage drawn as level bars: at 0.8× it stretches longer, and the
        reverb tail rings on after the original would have ended.
      </figcaption>
    </figure>
  );
}

// How big the two exports are, drawn from real relative sizes for the same
// three-minute song: the MP3 a short post-ready file, the WAV uncompressed.
function FormatsFigure() {
  return (
    <figure className="figure formats-figure">
      <div className="format-row">
        <span>MP3 · 192 kbps</span>
        <span className="format-bar" style={{ width: "22%" }} aria-hidden="true" />
        <span className="format-size">≈ 5 MB</span>
      </div>
      <div className="format-row">
        <span>WAV · uncompressed</span>
        <span className="format-bar wav" style={{ width: "100%" }} aria-hidden="true" />
        <span className="format-size">≈ 38 MB</span>
      </div>
      <figcaption>
        Same three-minute song, both exports: the MP3 is small enough to post,
        the WAV keeps every sample for further editing.
      </figcaption>
    </figure>
  );
}

function ControlsFigure() {
  const bars = (seed: number, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const v = Math.abs(Math.sin(i * 0.7 + seed) * 0.6 + Math.sin(i * 0.23 + seed * 2) * 0.4);
      return Math.max(6, Math.round(v * 46));
    });
  const row = (heights: number[], cls: string, label: string) => (
    <div className={`wave-row ${cls}`}>
      <span className="wave-label">{label}</span>
      <span className="wave-bars" aria-hidden="true">
        {heights.map((h, i) => (
          <i key={i} style={{ height: `${h}px` }} />
        ))}
      </span>
    </div>
  );
  const base = bars(5, 40);
  const bass = base.map((h, i) => Math.min(52, Math.round(h * 1.45)));
  const verb = [...base.slice(0, 34), ...Array.from({ length: 12 }, (_, i) => Math.max(5, Math.round(30 * Math.exp(-i / 4))))];
  return (
    <figure className="slowed-figure controls-figure">
      {row(bars(7, 36), "wave-dry", "Speed 0.8× alone")}
      {row(verb, "wave-verb", "+ Reverb 40%")}
      {row(bass, "wave-bass", "+ Bass boost")}
      <figcaption>
        What each control does to the same passage: the speed dial stretches it,
        the reverb dial rings a tail on after each hit, and the bass dial lifts
        the low bars without touching the rest.
      </figcaption>
    </figure>
  );
}

function Steps({ steps }: { steps: NonNullable<PageSection["steps"]> }) {
  return (
    <ol className="steps">
      {steps.map((step, i) => (
        <li key={i} className="step">
          <h3>{step.title}</h3>
          <p>
            <Rich text={step.body} />
          </p>
        </li>
      ))}
    </ol>
  );
}

function ItemsGrid({ items }: { items: NonNullable<PageSection["items"]> }) {
  return (
    <ul className="items-grid">
      {items.map((item, i) => (
        <li key={i} className="item-card">
          <h3>{item.title}</h3>
          <p>
            <Rich text={item.body} />
          </p>
        </li>
      ))}
    </ul>
  );
}

function TableBlock({ table, strings }: { table: PageTable; strings: ReturnType<typeof uiStringsFor> }) {
  const checked = table.lastCheckedAt ? new Date(table.lastCheckedAt) : null;
  const checkedText =
    checked &&
    checked.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  return (
    <>
      <div className="data-table-wrap">
        <table className="data-table">
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr key={ri} className={row.status ? `row-${row.status}` : undefined}>
                {row.cells.map((cell, ci) => (
                  <td key={ci}>
                    <Rich text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt && checkedText ? (
        <p className="table-checked">
          {formatMessage(strings.lastCheckedLabel, { date: checkedText })}{" "}
          <time dateTime={table.lastCheckedAt}>{checkedText}</time>
        </p>
      ) : null}
    </>
  );
}

function Figure({ image }: { image?: PageImage }) {
  if (!image) return null;
  return (
    <figure className="figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <figure className="figure"><img src={image.src} alt={image.alt} loading="lazy" /></figure>
      <figcaption>
        {image.caption ? `${image.caption} ` : ""}
        {image.credit && image.sourceUrl ? (
          <>
            (
            <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer">
              {image.credit}
            </a>
            )
          </>
        ) : image.credit ? (
          image.credit
        ) : null}
      </figcaption>
    </figure>
  );
}
