// /slowed-and-reverb/ — the guide to the style itself. Its job is to answer
// "what is this sound and how do I make it" for a visitor who searched the
// phrase, in the site's article shell: header, a short lead, an "on this
// page" list, the sections in their approved order, the settings cards, and
// one clear way back to the tool.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Rich } from "../site/Rich";
import TableBlock from "../site/TableBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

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
                  {s.steps?.length ? (
                    <ol className="steps">
                      {s.steps.map((step) => (
                        <li key={step.title}>
                          <strong>{step.title}</strong>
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
                        <li key={item.title}>
                          <strong>{item.title}</strong>
                          <p>
                            <Rich text={item.body} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {s.table ? <TableBlock table={s.table} /> : null}
                </section>
              ))}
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
              ) : null}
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
