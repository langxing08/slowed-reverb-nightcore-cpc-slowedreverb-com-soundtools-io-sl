// /what-is-slowed-and-reverb/ — "What Is Slowed and Reverb?". This page has
// one job: answer the informational question ("what is this effect, what
// settings start it off") for searchers who land before they are ready to
// touch a tool, then hand them to the free maker and its neighbouring
// preset pages. Same family as /pricing/: same chrome, type, palette and
// section components — the approved copy in
// content/what-is-slowed-and-reverb.json renders as written.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { PageContent, PageSection, PageImage, PageTable, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export default function GuidePage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const path = route.path ?? "/what-is-slowed-and-reverb/";

  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <section className="page-head container">
          <h1>{content.h1}</h1>
          <p className="page-lede">
            <Rich text={content.heroText} />
          </p>
          {content.ctas?.length ? (
            <div className="ctas">
              {content.ctas.map((cta) => (
                <a key={cta.href} className={cta.primary ? "btn btn-primary" : "cta-link"} href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </div>
          ) : null}
        </section>

        {content.sections.map((section, index) => (
          <Section key={section.id ?? index} section={section} index={index} strings={t} />
        ))}

        {content.faq?.length ? (
          <section className="section container" id="faq">
            <h2>{t.faqHeading}</h2>
            <div className="faq-list">
              {content.faq.map((item, i) => (
                <details key={i}>
                  <summary>{item.question}</summary>
                  <p className="faq-a">
                    <Rich text={item.answer} />
                  </p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function Section({
  section,
  index,
  strings: t,
}: {
  section: PageSection;
  index: number;
  strings: ReturnType<typeof uiStringsFor>;
}) {
  const band = index % 2 === 1 ? " band" : "";
  const figure = section.image ? <Figure image={section.image} /> : null;
  return (
    <section id={section.id} className={"section container" + band}>
      {figure && (section.body || section.items) ? (
        <div className="split">
          <div className="prose-side">
            <h2>{section.title}</h2>
            {section.body ? (
              <p>
                <Rich text={section.body} />
              </p>
            ) : null}
            <Items items={section.items} />
            <Table table={section.table} strings={t} />
          </div>
          {figure}
        </div>
      ) : (
        <>
          <h2>{section.title}</h2>
          {section.body ? (
            <p className="section-body">
              <Rich text={section.body} />
            </p>
          ) : null}
          <Items items={section.items} />
          <Table table={section.table} strings={t} />
          {figure}
        </>
      )}
    </section>
  );
}

function Items({ items }: { items?: { title: string; body: string }[] }) {
  if (!items?.length) return null;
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

function Table({
  table,
  strings: t,
}: {
  table?: PageTable;
  strings: ReturnType<typeof uiStringsFor>;
}) {
  if (!table) return null;
  const checked = table.lastCheckedAt ? new Date(table.lastCheckedAt) : null;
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
      {checked ? (
        <p className="table-checked">
          {formatMessage(t.lastCheckedLabel, {
            date: checked.toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "numeric",
            }),
          })}
        </p>
      ) : null}
    </>
  );
}

function Figure({ image }: { image?: PageImage }) {
  if (!image) return null;
  const caption: string | undefined = image.caption;
  return (
    <figure className="figure">
      <img src={image.src} alt={image.alt} loading="lazy" />
      <figcaption>
        {caption ? caption + " " : ""}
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
