// /pricing/ — The tiers are the owner's (2026-12): Free carries the whole
// core job, and Pro ($4/month, $40/year, $39 lifetime) adds the 20-file
// batch queue with one-click ZIP and cloud preset sync. The page states
// what is free, the one thing asked of visitors (a free Google sign-in at
// export), and renders the plan cards with their checkout links; a plan
// the Worker cannot charge yet shows "coming soon" (PlanButtons).

import { SiteHeader } from "@/components/site/SiteChrome";
import { SiteFooter, OrderLookupLink } from "@/components/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { PlanButtons } from "@/components/site/PlanButtons";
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
  if (section.id === "plans") {
    // The tier cards with their checkout links are rendered by the
    // PlanButtons client component; the section's own heading and body stay
    // here with the page.
    return (
      <section id="plans" className={"section container" + band}>
        <h2>{section.title}</h2>
        {section.body ? (
          <p className="section-body">
            <Rich text={section.body} />
          </p>
        ) : null}
        <PlanButtons />
        {/* Self-service order lookup: the buyer's way back to their orders
            and licence key; opens the pay portal, no approved copy touched. */}
        <p className="order-lookup-line">
          <OrderLookupLink /> — see your orders and licence key.
        </p>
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
