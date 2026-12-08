// The home page: one tool — the slowed + reverb maker as the first-screen
// hero. The four companion makers each have their own route (the owner's
// one-page-one-tool rule), so the row under the hero links straight to them
// instead of embedding their tools here, and the sections the owner approved
// (content.home.json) follow in their order.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import SlowedReverbTool from "@/components/native/SlowedReverbTool";
import ProcessFigure from "@/components/native/ProcessFigure";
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
        {/* Desktop hero (owner request): two columns — intro copy on the
            left (about 40%: title, one-line lede, the selling-point facts),
            the tool panel on the right, so headline, selling points and the
            tool share the first screen at desktop widths. The full hero
            paragraph moves below the panel. Below the 980px desktop
            breakpoint the section falls back to the stacked order (text,
            panel, paragraph+ctas) — phones are unchanged. */}
        <section className="home-first container hero-split">
          <div className="intro">
            <h1 className="display">{content.h1}</h1>
            <ul className="facts">
              <li>{t.factFormats}</li>
              <li>{t.factWatermark}</li>
              <li>{t.factFree}</li>
            </ul>
          </div>
          <div className="card-col">
            {/* The page's tool surface carries the variant's own id as its
                capability marker — data-capability="sr-slowed-reverb", the
                id the plan and QA's acceptance replay measure the tool by
                (data-tool-root carries the same id). */}
            <SlowedReverbTool strings={t} />
          </div>
          <div className="follow">
            <p className="lede">
              {content.heroLede ? (
                <>
                  {content.heroLede}{" "}
                </>
              ) : null}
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
          {/* Anchor row under the hero, inside the hero's grid so the hero and
              the first section below keep the one shared section-space token:
              the four companion makers each live on their own route (one page,
              one tool), where their depth belongs — this row hands the visitor
              straight to them. The slowed + reverb hero above stays this
              page's one tool. */}
          <div className="tool-switcher">
            {homeTools.map((tool) => (
              <a key={tool.id} className="tool-switch-link" href={tool.href}>
                {tool.label}
              </a>
            ))}
          </div>
        </section>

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
  const tableAside = Boolean(section.table) && !split;
  return (
    <section id={section.id} className={`section${band}`}>
      <div className="container">
      {split ? (
        <>
          <div className="split">
            <div className="prose-side">
              <h2>{section.title}</h2>
              {section.body
                ? section.body.split("\n\n").map((para, pi) => (
                    <p key={pi} className="section-body">
                      <Rich text={para} />
                    </p>
                  ))
                : null}
            </div>
            <Figure image={section.image} />
          </div>
          {section.items?.length ? <ItemsGrid items={section.items} /> : null}
        </>
      ) : tableAside ? (
        // A section whose anchor is its data table gets the same two-column
        // composition as an illustrated one: prose on the left, the table on
        // the right, so no text section is left as a lone 66ch column with an
        // empty half beside it (the table stacks below the prose under 860px,
        // same as the figure does).
        <>
          <div className="split split-table">
            <div className="prose-side">
              <h2>{section.title}</h2>
              {section.body
                ? section.body.split("\n\n").map((para, pi) => (
                    <p key={pi} className="section-body">
                      <Rich text={para} />
                    </p>
                  ))
                : null}
            </div>
            <div className="table-side">
              {section.table ? (
                <TableBlock table={section.table} strings={strings} />
              ) : null}
            </div>
          </div>
          {section.id === "private" ? <ProcessFigure strings={strings} /> : null}
          {section.steps?.length ? <Steps steps={section.steps} /> : null}
          {section.items?.length ? <ItemsGrid items={section.items} /> : null}
          {faq && faq.length > 0 ? <FaqList items={faq} /> : null}
        </>
      ) : (
        <>
          <h2>{section.title}</h2>
          {section.body
            ? section.body.split("\n\n").map((para, pi) => (
                <p key={pi} className="section-body">
                  <Rich text={para} />
                </p>
              ))
            : null}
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

// (ProcessFigure lives in its own module — the ToolPage routes render the
// same figure so their reading stretches have the same anchor.)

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
    <figure className="data-figure">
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
    </figure>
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
