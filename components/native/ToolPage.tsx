// Generic tool page: one page, one tool (the owner's rule). /nightcore/,
// /sped-up/, /daycore/ and /bass-boost/ render the same in-browser engine as
// the home page's slowed + reverb maker with that page's preset locked, over
// the sections the page's content file carries. The shell mirrors HomePage's
// structure and classes, so the whole site keeps one layout system.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import SlowedReverbTool from "@/components/native/SlowedReverbTool";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageImage, PageSection, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import type { ToolVariant } from "@/lib/tool-variants";

export default function ToolPage({
  route,
  content,
  config,
  variant,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
  variant: ToolVariant;
}) {
  const base = uiStringsFor(config.language ?? "en");
  const path = route.path ?? "/";
  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <section className="home-first container">
          {/* Tool-first first screen, per the approved drawing: only the
              compact h1 sits above the deck card; the full intro paragraph
              reads in the follow block, right under the tool. */}
          <h1 className="display home-title">{content.h1}</h1>
          <div className="card-col">
            <SlowedReverbTool strings={base} variant={variant} />
          </div>
          <div className="follow">
            {/* The full intro paragraph and the export/privacy smallprint
                live under the tool (first-screen-text): nothing but the h1
                sits above the panel. */}
            <p className="lede">
              <Rich text={content.heroText} />
            </p>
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

        <article>
          {content.sections.map((section) => (
            <ToolSection key={section.id} section={section} />
          ))}
        </article>

        {content.faq && content.faq.length > 0 ? (
          content.sections.some((s) => s.id === "faq") ? (
            /* The content carries the FAQ section itself (its h2 and lede):
               the questions follow it without a second heading. */
            <div className="container faq-continue">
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
            </div>
          ) : (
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
          )
        ) : null}

        {/* The page's last word (closing-entry rule): one line and one action
            in the tool's own verb, linking back to the tool section above. */}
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

function ToolSection({ section }: { section: PageSection }) {
  const band = section.id === "private" ? " band" : "";
  const tableBlock = section.table ? (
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
  ) : null;
  return (
    <section id={section.id} className={`section${band}`}>
      <div className="container">
        <h2>{section.title}</h2>
        {/* Prose beside its table only when the prose has the length to fill
            its column: a short lead beside a tall table leaves half a screen
            of empty column (QA column-void), so the short part leads above
            the long one instead. */}
        {section.body && section.table && section.body.length > 280 ? (
          // Prose beside its table (a Section never leaves an empty half):
          // the 66ch prose column reads at a comfortable measure and the
          // table fills the right side.
          <div className="split">
            <p className="section-body prose-side">
              <Rich text={section.body} />
            </p>
            {tableBlock}
          </div>
        ) : (
          <>
            {section.body ? (
              <p className="section-body">
                <Rich text={section.body} />
              </p>
            ) : null}
            {tableBlock}
          </>
        )}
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
            {section.items.map((item, i) => {
              const leadRest = splitItemLead(item.body);
              return (
                <li key={i} className="item-card">
                  <h3>{item.title}</h3>
                  <p>
                    {leadRest ? (
                      <>
                        <span className="item-lead">{leadRest.lead} </span>
                        <span className="item-rest">{leadRest.rest}</span>
                      </>
                    ) : (
                      <Rich text={item.body} />
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : null}
        {section.image ? <Figure image={section.image} /> : null}
      </div>
    </section>
  );
}

export function Figure({ image }: { image?: PageImage }) {
  if (!image) return null;
  return (
    <figure className="figure">
      <img src={image.src} alt={image.alt} loading="lazy" />
      <figcaption>
        {image.caption ? image.caption + " " : ""}
        {image.credit && image.sourceUrl ? (
          <>
            (<a href={image.sourceUrl} target="_blank" rel="noopener noreferrer">
              {image.credit}
            </a>)
          </>
        ) : image.credit ? (
          image.credit
        ) : null}
      </figcaption>
    </figure>
  );
}

/**
 * Split a plain-text item body into its first sentence (the lead) and the
 * rest, so a stack of long cards reads as lead sentence + detail instead of
 * one wall of prose (QA page-order). Presentation only: every word stays as
 * the content carries it. Returns null for bodies that carry Rich markup or
 * have no sentence boundary to split at — those render whole via <Rich>.
 */
function splitItemLead(body: string): { lead: string; rest: string } | null {
  if (/[[\]*`#]/.test(body)) return null;
  const boundary = /(?<=[.!?][""”)]?)\s+(?=["“()A-Z0-9])/;
  if (!boundary.test(body)) return null;
  const lead = body.split(boundary, 1)[0];
  const rest = body.slice(lead.length).trim();
  if (!rest) return null;
  return { lead, rest };
}

/** Per-route entries: each tool page passes its own variant to the shared tool page. */
import { NIGHTCORE_VARIANT, SPED_UP_VARIANT, DAYCORE_VARIANT, BASS_BOOST_VARIANT, SLOWED_VARIANT, SLOW_REVERB_VARIANT, SLOWED_STUDIO_VARIANT, SLOWED_REVERBED_VARIANT, SLOWED_CONVERTER_VARIANT, SLOWED_PLUS_REVERB_VARIANT } from "@/lib/tool-variants";

type RouteProps = { route: Route; content: PageContent; config: SiteConfig };

export function NightcoreRoute(props: RouteProps) {
  return <ToolPage {...props} variant={NIGHTCORE_VARIANT} />;
}
export function SpedUpRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SPED_UP_VARIANT} />;
}
export function DaycoreRoute(props: RouteProps) {
  return <ToolPage {...props} variant={DAYCORE_VARIANT} />;
}
export function BassBoostRoute(props: RouteProps) {
  return <ToolPage {...props} variant={BASS_BOOST_VARIANT} />;
}
export function SlowReverbRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SLOWED_VARIANT} />;
}
export function StudioRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SLOWED_STUDIO_VARIANT} />;
}
export function SlowReverbedRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SLOWED_REVERBED_VARIANT} />;
}
export function SlowReverbConverterRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SLOWED_CONVERTER_VARIANT} />;
}

export function SlowedPlusReverbRoute(props: RouteProps) {
  return <ToolPage {...props} variant={SLOWED_PLUS_REVERB_VARIANT} />;
}
