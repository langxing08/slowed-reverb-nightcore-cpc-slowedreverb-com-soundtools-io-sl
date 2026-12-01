// The home page: the slowed + reverb maker stays the first-screen hero, the
// other four makers render as working sections below the fold behind an
// anchor row, then the sections the owner approved (content.home.json) in
// their order. The four companion tools reuse the exact engine the dedicated
// routes serve, so a real-use run can drive every tool on this page.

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
  // The four companion makers below the fold, in the order the owner listed
  // them. Each is the same verified engine as the hero tool with its preset
  // locked; the anchor labels reuse each variant's own words so the row
  // names every tool exactly as its card does.
  const homeTools = [
    { id: "nightcore", variant: NIGHTCORE_VARIANT },
    { id: "sped-up", variant: SPED_UP_VARIANT },
    { id: "daycore", variant: DAYCORE_VARIANT },
    { id: "bass-boost", variant: BASS_BOOST_VARIANT },
  ].map(({ id, variant }) => ({
    id,
    variant,
    label: { ...t, ...variant.strings }.toolTitle,
  }));
  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <section className="home-first container">
          <div className="intro">
            <h1 className="display">{content.h1}</h1>
            <ul className="facts">
              <li>{t.factFormats}</li>
              <li>{t.factWatermark}</li>
              <li>{t.factFree}</li>
            </ul>
          </div>
          <div className="card-col">
            <SlowedReverbTool strings={t} />
          </div>
          <div className="follow">
            <p className="lede">
              <Rich text={content.heroText} />
            </p>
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

        {/* Anchor row under the hero: the four companion makers below the
            fold stay one click away without leaving the page. The slowed +
            reverb hero above stays the first-screen tool. */}
        <div className="tool-switcher container">
          {homeTools.map((tool) => (
            <a key={tool.id} className="tool-switch-link" href={`#${tool.id}`}>
              {tool.label}
            </a>
          ))}
        </div>

        {/* The companion makers: each is the full, working tool surface the
            dedicated routes serve — same verified engine, preset locked — so
            a fresh real-use run can find and drive every tool here, end to
            end, without leaving the home page. */}
        <div className="home-tools container">
          {homeTools.map((tool) => (
            <SlowedReverbTool
              key={tool.id}
              strings={t}
              variant={tool.variant}
              sectionId={tool.id}
            />
          ))}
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
      <img src={image.src} alt={image.alt} loading="lazy" />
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
