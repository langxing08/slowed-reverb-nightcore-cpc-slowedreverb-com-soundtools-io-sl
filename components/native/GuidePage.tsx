// /slowed-and-reverb/ — the guide to the style itself. Its job is to answer
// "what is this sound and how do I make it" for a visitor who searched the
// phrase, in the site's article shell: header, a short lead, an "on this
// page" list, the sections in their approved order, the settings cards, and
// one clear way back to the tool.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Rich } from "../site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Figure } from "./ToolPage";

export default function GuidePage({ route, content, config }: NativeRouteProps) {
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
              {content.heroText ? (
                <p className="page-lede">
                  <Rich text={content.heroText} />
                </p>
              ) : null}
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
                  {s.steps?.length ? (
                    <ol className="steps">
                      {s.steps.map((step) => (
                        <li key={step.title} className="step">
                          <h3>{step.title}</h3>
                          <p>
                            <Rich text={step.body} />
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {s.items?.length ? (
                    <ul className="items-grid">
                      {s.items.map((item) => (
                        <li key={item.title} className="item-card">
                          <h3>{item.title}</h3>
                          <p>
                            <Rich text={item.body} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {s.image ? <Figure image={s.image} /> : null}
                  {s.ctas?.length ? (
                    <div className="ctas">
                      {s.ctas.map((cta) => (
                        <a
                          key={cta.href}
                          className={cta.primary ? "btn btn-primary" : "btn"}
                          href={cta.href}
                        >
                          {cta.label}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </section>
              ))}
              {content.gallery?.length ? (
                <div className="gallery">
                  {content.gallery.map((g) => (
                    <Figure key={g.src} image={g} />
                  ))}
                </div>
              ) : null}
              {content.ctas?.length ? (
                <div className="ctas">
                  {content.ctas.map((cta) => (
                    <a
                      key={cta.href}
                      className={cta.primary ? "btn btn-primary" : "btn"}
                      href={cta.href}
                    >
                      {cta.label}
                    </a>
                  ))}
                </div>
              ) : null}
              {content.faq?.length ? (
                sections.some((s) => s.id === "faq") ? (
                  /* The content carries the FAQ section itself: the questions
                     follow it without a second heading. */
                  <div className="faq-list faq-continue">
                    {content.faq.map((item) => (
                      <details key={item.question} className="faq">
                        <summary>{item.question}</summary>
                        <div className="faq-a">
                          <Rich text={item.answer} />
                        </div>
                      </details>
                    ))}
                  </div>
                ) : (
                  <section id="faq">
                    <h2>{t.faqHeading}</h2>
                    <div className="faq-list">
                      {content.faq.map((item) => (
                        <details key={item.question} className="faq">
                          <summary>{item.question}</summary>
                          <div className="faq-a">
                            <Rich text={item.answer} />
                          </div>
                        </details>
                      ))}
                    </div>
                  </section>
                )
              ) : null}
            </div>
            {/* The adjective-form query one click away from both guide
                pages: the reader who has just read how the sound is made
                wants the maker that does it in one click. */}
            {route.path === "/slowed-and-reverb/" || route.path === "/how-to-slow-and-reverb-songs/" ? (
              <p className="legal-return">
                <a className="link-quiet" href="/slowed-and-reverb-converter/">
                  Prefer the finished preset? Open the slowed and reverb converter.
                </a>
              </p>
            ) : null}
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
