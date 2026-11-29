import type { PageContent, Route, SiteConfig } from "@/lib/content";
import { uiStringsEn } from "@/lib/ui-strings";
import { SiteFooter, SiteHeader, SkipLink } from "@/components/site/SiteChrome";
import { ContactForm } from "@/components/site/ContactForm";
import { mdNodes } from "@/components/site/md";

// Contact: the working form is the first thing the eye lands on, the desk
// photograph keeps it human, then what to include and what cannot be helped.
export default function ContactPage({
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
          </header>
          <div className="contact-grid">
            <div className="contact-card">
              <ContactForm strings={s} />
            </div>
            <figure className="contact-photo media-figure">
              <img
                src="/images/contact-desk.png"
                alt="A hand holding a gold pen writes in a spiral notepad on a white desk beside a cream tumbler, with a blurred lamp in the background."
                width={731}
                height={1300}
                loading="lazy"
              />
            </figure>
          </div>
          {content.sections.map((sec, i) => (
            <section key={sec.id} id={sec.id} className="section">
              <div className="section-head">
                <h2 className="section-h2">{sec.title}</h2>
                {sec.body ? <p className="section-lede">{mdNodes(sec.body)}</p> : null}
              </div>
              {i === 0 ? (
                <div className="cards-grid">
                  {sec.items?.map((it) => (
                    <article key={it.title} className="card">
                      <h3>{it.title}</h3>
                      <p>{mdNodes(it.body)}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="plain-items">
                  {sec.items?.map((it) => (
                    <div key={it.title} className="plain-item">
                      <h3>{it.title}</h3>
                      <p>{mdNodes(it.body)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
        <div className="container">
          <p className="doc-tool-link">
            <a className="quiet-link" href="/#tool">
              {s.openStudio}
            </a>
          </p>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
