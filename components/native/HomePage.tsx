// The home page: one tool (the owner's one-page-one-tool rule), the slowed +
// reverb maker, first on the screen. Desktop composes the hero left/right —
// the words on the left (about four tenths), the working tool panel on the
// right, headline, benefit line and tool on screen together; narrow screens
// stack them with the tool directly under the headline. The sections below
// answer the questions a first-time maker asks, in the arc's order, and the
// page ends back at the tool in its own verb.

import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Rich } from "../site/Rich";
import SlowedReverbTool from "./SlowedReverbTool";
import { SLOWED_VARIANT } from "@/lib/tool-variants";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export default function HomePage({
  route,
  content,
  config,
}: {
  route: { path?: string };
  content: PageContent;
  config: SiteConfig;
}) {
  const base = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} currentPath={route.path ?? "/"} />
      <main id="main">
        <section className="home-first container">
          <div className="intro">
            <h1 className="display">{content.h1}</h1>
            <p className="lede">
              <Rich text={content.heroShort ?? content.heroText} />
            </p>
          </div>
          <div className="card-col">
            <SlowedReverbTool strings={base} variant={SLOWED_VARIANT} />
          </div>
          <div className="follow">
            {/* The full intro paragraph and the licence/privacy smallprint
                live under the tool (first-screen-text): the lede above the
                panel stays one short line. */}
            {content.heroText ? (
              <p className="lede">
              <Rich text={content.heroText} />
            </p>
            ) : null}
            <ul className="facts">
              <li>{base.factFormats}</li>
              <li>{base.factWatermark}</li>
              <li>{base.factFree}</li>
            </ul>
            {content.ctas.length > 0 ? (
              <div className="ctas">
                {content.ctas.map((cta) => (
                  <a key={cta.href} className="cta-link" href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
            <p className="sample-credit" data-shipsite-example-credit="">{base.sampleCredit}</p>
            <p className="tool-privacy">{base.dropzonePrivacy}</p>
          </div>
        </section>

        {content.sections.map((section) => (
          <HomeSection key={section.id} section={section} />
        ))}

        {content.faq && content.faq.length > 0 ? (
          <section className="section container" id="faq">
            <h2>{base.faqHeading}</h2>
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

        <section className="section container closing">
          <p className="closing-line">{base.closingLine}</p>
          <a className="btn btn-primary" href="#tool">
            {base.closingCta}
          </a>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function HomeSection({ section }: { section: PageSection }) {
  const band = section.id === "private" ? " band" : "";
  return (
    <section id={section.id} className={`section${band}`}>
      <div className="container">
        <h2>{section.title}</h2>
        {section.body ? (
          <p className="section-body">
            <Rich text={section.body} />
          </p>
        ) : null}
        {section.table ? (
          <div className="data-table-wrap">
            <table className="data-table">
              {section.table.caption ? <caption>{section.table.caption}</caption> : null}
              <thead>
                <tr>
                  {section.table.columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.table.rows.map((row, ri) => (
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
        {section.steps?.length ? (
          <ol className="steps">
            {section.steps.map((step, i) => (
              <li key={i} className="step">
                <h3>{step.title}</h3>
                <p>
                  <Rich text={step.body} />
                </p>
              </li>
            ))}
          </ol>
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
      </div>
    </section>
  );
}
