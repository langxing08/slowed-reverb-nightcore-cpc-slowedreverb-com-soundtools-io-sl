import type { PageContent, PageTable, Route, SiteConfig } from "@/lib/content";
import { uiStringsEn, type UiStrings } from "@/lib/ui-strings";
import { SiteFooter, SiteHeader, SkipLink } from "@/components/site/SiteChrome";
import plans from "@/lib/plans.json";
import { mdNodes } from "@/components/site/md";

// Pricing: the two plans side by side with today's price as the big figure,
// the Free/Pro comparison as one table, billing questions below. Sales are
// paused this launch, so there is no checkout anywhere — the Pro card says so
// in plain words instead of a dead buy button.
function PriceCard({
  item,
  s,
}: {
  item: { title: string; body: string };
  s: UiStrings;
}) {
  const tier = plans.tiers.find((t) => t.name === item.title);
  if (!tier) return null;
  const pro = tier.id === "pro";
  return (
    <article className={pro ? "price-card price-card-featured" : "price-card"}>
      {pro ? <p className="price-tag">{s.mostPopular}</p> : null}
      <h3 className="price-name">{item.title}</h3>
      <p className="price-line">
        <span className="price-figure">${tier.monthlyPrice}</span>
        <span className="price-sub">{s.perMonth}</span>
      </p>
      <p className="price-body">{mdNodes(item.body)}</p>
      {pro ? (
        <p className="price-note">{s.salesPausedNote}</p>
      ) : (
        <p className="price-cta">
          <a className="quiet-link" href="/#tool">
            {s.freeCardCta}
          </a>
        </p>
      )}
    </article>
  );
}

function ComparisonTable({ table }: { table: PageTable }) {
  const cols = table.columns ?? [];
  const rows = table.rows ?? [];
  return (
    <div className="table-scroll">
      <table className="cmp-table">
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={i} scope="col">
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

export default function PricingPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const s = uiStringsEn;
  return (
    <>
      <SkipLink />
      <SiteHeader config={config} path={route.path} />
      <main id="main" className="site-main">
        <div className="container">
          <header className="hero hero-compact">
            <h1>{content.h1}</h1>
            <p className="hero-lede">{mdNodes(content.heroText)}</p>
            <div className="hero-ctas">
              {content.ctas.map((c, i) =>
                c.action === "coming-soon" || (c.action === "checkout" && !config.publicSalesAllowed) ? (
                  <span key={c.label} className="hero-soon">
                    {c.label}
                  </span>
                ) : (
                  <a
                    key={c.label}
                    className={i === 0 && c.primary ? "btn-secondary hero-cta" : "quiet-link"}
                    href={c.href}
                  >
                    {c.label}
                  </a>
                ),
              )}
            </div>
          </header>
          {content.sections.map((sec) => {
            if (sec.table) {
              return (
                <section key={sec.id} id={sec.id} className="section section-band">
                  <div className="section-head">
                    <h2 className="section-h2">{sec.title}</h2>
                    {sec.body ? <p className="section-lede">{mdNodes(sec.body)}</p> : null}
                  </div>
                  <ComparisonTable table={sec.table} />
                </section>
              );
            }
            if (sec.items && sec.items.length > 0) {
              return (
                <section key={sec.id} className="section" id="plans">
                  <div className="section-head">
                    <h2 className="section-h2">{sec.title}</h2>
                    {sec.body ? <p className="section-lede">{mdNodes(sec.body)}</p> : null}
                  </div>
                  <div className="price-cards">
                    {sec.items.map((it) => (
                      <PriceCard key={it.title} item={it} s={s} />
                    ))}
                  </div>
                </section>
              );
            }
            return (
              <section key={sec.id} id={sec.id} className="section">
                <div className="section-head">
                  <h2 className="section-h2">{sec.title}</h2>
                  {sec.body ? <p className="section-lede">{mdNodes(sec.body)}</p> : null}
                </div>
                <div className="faq-list">
                  {(content.faq ?? []).map((f) => (
                    <details className="faq" key={f.question}>
                      <summary>{f.question}</summary>
                      <p>{mdNodes(f.answer)}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          })}
          <figure className="media-figure media-narrow">
            <img
              src="/images/pricing-night-window.png"
              alt="A tall building facade at night with a grid of dark windows, a few lit warm yellow from inside; grainy low-light photograph."
              width={1128}
              height={1300}
              loading="lazy"
            />
            <figcaption>
              The hour most edits get made — the plans are priced for people up
              this late.
            </figcaption>
          </figure>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
