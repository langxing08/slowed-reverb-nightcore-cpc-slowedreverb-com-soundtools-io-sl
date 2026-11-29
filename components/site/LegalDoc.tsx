import type { PageContent, SiteConfig } from "@/lib/content";
import { uiStringsEn } from "@/lib/ui-strings";
import { SiteFooter, SiteHeader, SkipLink } from "@/components/site/SiteChrome";
import { mdNodes } from "@/components/site/md";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// The reading system both legal documents share (the design drew them the same
// way): one centred document column, sections in the approved order, a quiet
// way back into the studio at the end.
export function LegalDoc({
  content,
  config,
  path,
  dateModified,
}: {
  content: PageContent;
  config: SiteConfig;
  path: string;
  dateModified?: string;
}) {
  const s = uiStringsEn;
  return (
    <>
      <SkipLink />
      <SiteHeader config={config} path={path} />
      <main id="main" className="site-main">
        <div className="container">
          <article className="doc">
            <h1>{content.h1}</h1>
            <p className="doc-lead">{mdNodes(content.heroText)}</p>
            {dateModified ? (
              <p className="doc-meta">
                {s.lastUpdated}{" "}
                <time dateTime={dateModified}>{formatDate(dateModified)}</time>
              </p>
            ) : null}
            {content.sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="doc-section">
                <h2>{sec.title}</h2>
                {sec.body
                  ? sec.body.split(/\n\n+/).map((para, i) => (
                      <p key={i}>{mdNodes(para)}</p>
                    ))
                  : null}
                {sec.items?.map((it) => (
                  <div key={it.title} className="doc-item">
                    <h3>{it.title}</h3>
                    <p>{mdNodes(it.body)}</p>
                  </div>
                ))}
              </section>
            ))}
            <p className="doc-tool-link">
              <a className="quiet-link" href="/#tool">
                {s.openStudio}
              </a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
