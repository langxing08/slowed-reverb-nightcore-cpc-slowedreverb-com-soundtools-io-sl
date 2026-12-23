// /pricing/ — Free is the whole product. The page states plainly what the
// tool gives every visitor for free, the one thing asked of them (a free
// Google sign-in at export), and that there is nothing to buy: no plans, no
// checkout links, no store. The site has no paid tier (owner decision), so
// the page renders no plan cards and no billing controls of any kind.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { PageContent, PageSection, PageTable, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export default function PricingPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const path = route.path ?? "/pricing/";

  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <section className="page-head container">
          <h1>{content.h1}</h1>
          <p className="page-lede pricing-lede">
            <Rich text={content.heroText} />
          </p>
          {content.ctas.filter((cta) => cta.action !== "checkout").length ? (
            <p className="cta-row">
              {content.ctas
                .filter((cta) => cta.action !== "checkout")
                .map((cta) => (
                  <a
                    key={cta.href + cta.label}
                    className={cta.primary ? "btn btn-primary" : "btn btn-secondary"}
                    href={cta.href}
                  >
                    {cta.label}
                  </a>
                ))}
            </p>
          ) : null}
        </section>

        {content.sections.map((section, index) => (
          <Section key={section.id ?? index} section={section} index={index} faq={content.faq} strings={t} />
        ))}
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function Section({
  section,
  index,
  faq,
  strings: t,
}: {
  section: PageSection;
  index: number;
  faq?: { question: string; answer: string }[];
  strings: ReturnType<typeof uiStringsFor>;
}) {
  const band = index % 2 === 1 ? " band" : "";
  if (section.id === "faq") {
    // The FAQ renders once, under the section's own heading; the chrome's
    // generic "Questions, answered" heading would duplicate it here.
    return (
      <section id="faq" className="section container">
        <h2>{section.title}</h2>
        {section.body ? (
          <p className="section-body">
            <Rich text={section.body} />
          </p>
        ) : null}
        {faq?.length ? (
          <div className="faq-list">
            {faq.map((item, i) => (
              <details key={i}>
                <summary>{item.question}</summary>
                <p className="faq-a">
                  <Rich text={item.answer} />
                </p>
              </details>
            ))}
          </div>
        ) : null}
      </section>
    );
  }
  // Every other section keeps the site's standard composition.
  return (
    <section id={section.id} className={"section container" + band}>
      <h2>{section.title}</h2>
      {section.body ? (
        <p className="section-body">
          <Rich text={section.body} />
        </p>
      ) : null}
      {section.items?.length ? (
        <ul className="items-grid">
          {section.items.map((item, i) => (
            <li key={i} className="item-card">
              <h3>{item.title}</h3>
              <p>
                <Rich text={item.body} />
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <Table table={section.table} strings={t} />
    </section>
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
          <time dateTime={table.lastCheckedAt}>
            {formatMessage(t.lastCheckedLabel, {
              date: checked.toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
              }),
            })}
          </time>
        </p>
      ) : null}
    </>
  );
}
