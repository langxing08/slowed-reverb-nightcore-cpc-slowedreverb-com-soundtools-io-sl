// /contact/ — the one page whose visitor arrives with something to say: a
// wrong result, a preset that behaves oddly, a privacy question. The form is
// the page's first object after the heading; guidance sits beside it, the
// store-and-reply promise sits under the send button.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import ContactForm from "@/components/site/ContactForm";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageSection, PageImage, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export default function ContactPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language ?? "en");
  const path = route.path ?? "/contact/";

  const guidance = content.sections.filter((s) => s.image || s.items);
  const rest = content.sections.filter((s) => !(s.image || s.items));

  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main">
        <article>
          <section className="page-head container">
          <h1>{content.h1}</h1>
          <p className="page-lede">
            <Rich text={content.heroText} />
          </p>
        </section>

        {guidance.length ? (
          <div className="contact-grid section container">
            <ContactForm strings={t} />
            <aside className="contact-aside">
              {guidance.map((section) => (
                <div key={section.id} id={section.id} className="contact-help">
                  <h2>{section.title}</h2>
                  {section.body ? (
                    <p>
                      <Rich text={section.body} />
                    </p>
                  ) : null}
                  {section.items?.length ? (
                    <ul className="contact-help-list">
                      {section.items.map((item, i) => (
                        <li key={i}>
                          <strong className="help-lead" style={{ display: "block" }}>{item.title}</strong>
                          <span className="help-body">
                            <Rich text={item.body} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {section.image ? <Figure image={section.image} /> : null}
                </div>
              ))}
            </aside>
          </div>
        ) : (
          <div className="section container">
            <ContactForm strings={t} />
          </div>
        )}

        {rest.map((section) => (
          <section key={section.id} id={section.id} className="section container">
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
        ))}

        {content.faq?.length ? (
          <section className="section container" id="faq">
            <h2>{t.faqHeading}</h2>
            <div className="faq-list">
              {content.faq.map((item, i) => (
                <details key={i}>
                  <summary>{item.question}</summary>
                  <p className="faq-a">
                    <Rich text={item.answer} />
                  </p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function Figure({ image }: { image?: PageImage }) {
  if (!image) return null;
  const caption: string | undefined = image.caption;
  return (
    <figure className="figure">
      <img src={image.src} alt={image.alt} loading="lazy" />
      <figcaption>
        {caption ? caption + " " : ""}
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
