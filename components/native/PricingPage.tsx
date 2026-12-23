// /pricing/ — Free is the product, Pro is the plan. On the first screen both
// plans sit side by side with their big figures and their calls to action,
// and a billing toggle (a CSS-only pair of radios, no JavaScript) switches
// Pro's figure and its checkout between monthly and yearly — both states stay
// in the page's HTML so the shared plan renders once. The comparison table,
// the trust note and the billing questions follow. Every price on the page is
// the pricing contract's price, and every buy button goes straight to that
// tier's checkout — never back to this page.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import PlanReadiness from "@/components/native/PlanReadiness";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { PageContent, PageCta, PageSection, PageTable, Route } from "@/lib/content";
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
        </section>

        {content.sections.map((section, index) => (
          <Section key={section.id ?? index} section={section} index={index} ctas={content.ctas} faq={content.faq} strings={t} />
        ))}
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function Section({
  section,
  index,
  ctas,
  faq,
  strings: t,
}: {
  section: PageSection;
  index: number;
  ctas: PageCta[];
  faq?: { question: string; answer: string }[];
  strings: ReturnType<typeof uiStringsFor>;
}) {
  const band = index % 2 === 1 ? " band" : "";
  if (section.id === "plans") {
    return (
      <section id="plans" className="section container">
        <h2>{section.title}</h2>
        {section.body ? (
          <p className="section-body">
            <Rich text={section.body} />
          </p>
        ) : null}
        <PlanReadiness />
        <PlanBoard items={section.items} ctas={ctas} />
        {/* The buyer's way back to what they bought — works for guests too
            (the billing portal identifies the browser's buyer token, no
            sign-in needed): orders, licence key, cancel. */}
        <p className="portal-line">
          Already on Pro? Open the{" "}
          <a href="/api/pay/portal" data-shipsite-billing-portal="true">
            billing portal
          </a>{" "}
          to see your orders, get your licence key back, or cancel your
          subscription — any time, from this browser.
        </p>
        {/* Bought as a guest? Signing in on any device re-links the purchase:
            the server matches the signed-in Google account's verified email
            against the email the checkout recorded, never the return URL. */}
        <p className="portal-line" data-shipsite-restore-purchase="true">
          Bought as a guest?{" "}
          <a href="/api/auth/google/start?returnTo=%2Fpricing%2F">
            Sign in with the email you paid with
          </a>{" "}
          to restore your purchase on this device or any other.
        </p>
      </section>
    );
  }
  if (section.id === "compare") {
    return (
      <section id="compare" className="section container">
        <h2>{section.title}</h2>
        {section.body ? (
          <p className="section-body">
            <Rich text={section.body} />
          </p>
        ) : null}
        <Table table={section.table} strings={t} pro />
      </section>
    );
  }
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
  // Any other section keeps the site's standard composition.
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
    </section>
  );
}



// A plan card's name/figure/terms come from the approved item title
// ("Pro — $4 /mo, cancel anytime"): split, never reworded.
function splitTitle(title: string): { name: string; price: string; period: string; terms: string } | null {
  const dash = title.split(/ — | — /);
  if (dash.length < 2) return null;
  const name = dash[0];
  const rest = dash.slice(1).join(" — ");
  const parts = rest.split(/, /);
  const pricePart = parts[0] ?? "";
  const terms = parts.slice(1).join(", ");
  const match = pricePart.match(/^(\$[\d.]+)\s*(.*)$/);
  if (!match) return null;
  return { name, price: match[1], period: match[2], terms };
}

function PlanBoard({ items, ctas }: { items?: { title: string; body: string }[]; ctas: PageCta[] }) {
  if (!items || items.length < 3) return null;
  const [freeItem, proItem, yearlyItem] = items;
  const freeCta = ctas.find((c) => c.action !== "checkout") ?? ctas[0];
  const monthlyCta = ctas.find((c) => c.product === "pro");
  const yearlyCta = ctas.find((c) => c.product === "pro-annual");
  const freeSplit = splitTitle(freeItem.title) ?? { name: freeItem.title, price: "$0", period: "forever", terms: "" };
  const monthlySplit = splitTitle(proItem.title) ?? { name: proItem.title, price: "$4", period: "/mo", terms: "" };
  const yearlySplit = splitTitle(yearlyItem.title) ?? { name: yearlyItem.title, price: "$3.33", period: "/mo", terms: "" };
  return (
    <div className="plan-board">
      <div className="billing-toggle" role="group" aria-label="Billing period">
        <label className="billing-opt">
          <input type="radio" name="billing" id="billing-monthly" defaultChecked />
          Monthly
        </label>
        <label className="billing-opt">
          <input type="radio" name="billing" id="billing-yearly" />
          Yearly <span className="billing-save">save 17%</span>
        </label>
      </div>
      <div className="plans-grid">
        <article className="plan-card plan-free">
          <h3>{freeSplit.name}</h3>
          <p className="plan-figure">
            <span className="plan-price">{freeSplit.price}</span>
            <span className="plan-period">{freeSplit.period}</span>
          </p>
          <p className="plan-body">
            <Rich text={freeItem.body} />
          </p>
          {freeCta ? (
            <a className="plan-cta plan-cta-secondary" href={freeCta.href}>
              {freeCta.label}
            </a>
          ) : null}
        </article>
        <article className="plan-card plan-pro">
          <div className="plan-state on-monthly">
            <h3>{monthlySplit.name}</h3>
            <p className="plan-figure">
              <span className="plan-price">{monthlySplit.price}</span>
              <span className="plan-period">{monthlySplit.period}</span>
            </p>
            <p className="plan-body">
              <Rich text={proItem.body} />
            </p>
            {monthlyCta ? (
              <a
                className="plan-cta plan-cta-primary"
                href={`/api/pay/checkout?plan=${monthlyCta.product}`}
                data-shipsite-checkout
                data-product={monthlyCta.product}
                data-shipsite-cta
                data-shipsite-moment="page"
                data-shipsite-offer={monthlyCta.product}
              >
                {monthlyCta.label}
              </a>
            ) : null}
            {monthlySplit.terms ? <p className="plan-terms">{monthlySplit.terms}</p> : null}
          </div>
          <div className="plan-state on-yearly">
            <h3>{yearlySplit.name}</h3>
            <p className="plan-figure">
              <span className="plan-price">{yearlySplit.price}</span>
              <span className="plan-period">{yearlySplit.period}</span>
            </p>
            <p className="plan-body">
              <Rich text={yearlyItem.body} />
            </p>
            {yearlyCta ? (
              <a
                className="plan-cta plan-cta-primary"
                href={`/api/pay/checkout?plan=${yearlyCta.product}`}
                data-shipsite-checkout
                data-product={yearlyCta.product}
                data-shipsite-cta
                data-shipsite-moment="page"
                data-shipsite-offer={yearlyCta.product}
              >
                {yearlyCta.label}
              </a>
            ) : null}
            {yearlySplit.terms ? <p className="plan-terms">{yearlySplit.terms}</p> : null}
          </div>
        </article>
      </div>
    </div>
  );
}

function Table({
  table,
  strings: t,
  pro,
}: {
  table?: PageTable;
  strings: ReturnType<typeof uiStringsFor>;
  pro?: boolean;
}) {
  if (!table) return null;
  const checked = table.lastCheckedAt ? new Date(table.lastCheckedAt) : null;
  return (
    <>
      <div className="data-table-wrap">
        <table className={"data-table" + (pro ? " pricing-table" : "")}>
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
