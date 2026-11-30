// The home page: the slowed + reverb maker as the one first-screen tool, then
// the four other tools as working sections below the fold (the acceptance plan
// runs all five tools on /), then the sections the owner approved
// (content.home.json) in the order they carry.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import SlowedReverbTool from "@/components/native/SlowedReverbTool";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import {
  NIGHTCORE_VARIANT,
  SPED_UP_VARIANT,
  DAYCORE_VARIANT,
  BASS_BOOST_VARIANT,
  type ToolVariant,
} from "@/lib/tool-variants";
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
  // The four other tools, in page order. Each is the same in-browser engine as
  // the hero with its own preset, file input and control-id prefix, so all
  // five can live on one page without sharing a single DOM id.
  const homeTools: { anchor: string; variant: ToolVariant }[] = [
    { anchor: "nightcore", variant: NIGHTCORE_VARIANT },
    { anchor: "sped-up", variant: SPED_UP_VARIANT },
    { anchor: "daycore", variant: DAYCORE_VARIANT },
    { anchor: "bass-boost", variant: BASS_BOOST_VARIANT },
  ];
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

        {/* The acceptance plan runs all five tools on this page: an anchor row
            under the hero, then the four other tools as working sections below
            the fold, each the same in-browser engine with its preset locked.
            The hero above keeps the slowed + reverb maker as the one
            first-screen tool (the owner's one-tool-per-screen rule). */}
        <nav className="tool-switcher container" aria-label={t.toolsNavAria}>
          <span className="ts-lead">{t.toolsNavLead}</span>
          <a className="ts-pill" href="#tool">
            {t.toolTitle}
          </a>
          {homeTools.map((tool) => (
            <a key={tool.anchor} className="ts-pill" href={`#${tool.anchor}`}>
              {tool.variant.strings.toolTitle ?? t.toolTitle}
            </a>
          ))}
        </nav>

        {homeTools.map((tool) => (
          <section key={tool.anchor} id={tool.anchor} className="home-tool">
            <div className="container">
              <div className="home-tool-col">
                <SlowedReverbTool
                  strings={t}
                  variant={tool.variant}
                  sectionId={`${tool.anchor}-tool`}
                  showPrivacyNote={false}
                />
              </div>
            </div>
          </section>
        ))}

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
