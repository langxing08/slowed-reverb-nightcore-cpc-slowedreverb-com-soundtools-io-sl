// The legal document shell shared by /privacy/ and /terms/ — the design's one
// legal archetype: header, a centred reading column with the h1 and the short
// version as its lead, an "on this page" list, the prose sections in their
// approved order, and a quiet way back to the tool.

import { SiteHeader, SiteFooter } from "./SiteChrome";
import { Rich } from "./Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "../native/registry";

type LegalDocProps = Pick<NativeRouteProps, "route" | "content" | "config">;

export function LegalDoc({ route, content, config }: LegalDocProps) {
  const t = uiStringsFor(config.language ?? "en");
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="container">
          <article className="legal-wrap">
            <header className="page-head">
              <h1>{content.h1}</h1>
              {content.heroText ? <p className="page-lede">{content.heroText}</p> : null}
            </header>
            {sections.length > 1 ? (
              <nav aria-label={t.legalOnPage}>
                <p className="legal-toc-label">{t.legalOnPage}</p>
                <ul className="legal-toc">
                  {sections.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`}>{s.title}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            <div className="legal">
              {sections.map((s) => (
                <section key={s.id} id={s.id}>
                  <h2>{s.title}</h2>
                  <Rich text={s.body} />
                  {s.table ? (
                    <div className="data-table-wrap">
                      <table className="data-table">
                        {s.table.caption ? <caption>{s.table.caption}</caption> : null}
                        <thead>
                          <tr>
                            {s.table.columns.map((column) => (
                              <th key={column} scope="col">
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {s.table.rows.map((row, ri) => (
                            <tr key={ri}>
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
                  ) : null}
                </section>
              ))}
            </div>
            <p className="legal-return">
              <a className="link-quiet" href="/">
                {t.legalBackToTool}
              </a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
