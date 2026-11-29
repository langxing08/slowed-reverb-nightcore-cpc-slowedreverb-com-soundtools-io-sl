"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/content";
import { uiStringsEn } from "@/lib/ui-strings";
import { trackPageView } from "@/lib/analytics";

// The site's shared chrome. Every page renders SkipLink + SiteHeader + its own
// main + SiteFooter; the platform paints nothing, so every style lives in
// app/globals.css. SiteHeader is a client component: it reads the route itself
// with usePathname, so aria-current never depends on a page passing a path
// prop; `path` and `currentPath` stay accepted as optional fallbacks.
// On small screens the nav links fold behind a Menu toggle; the header is also
// where page_view fires so every page reports it.

const s = uiStringsEn;

export function SkipLink() {
  return (
    <a className="skip-link" href="#main">
      {s.skipToContent}
    </a>
  );
}

export function SiteHeader({ config, path, currentPath }: { config: SiteConfig; path?: string; currentPath?: string }) {
  const nav = config.nav ?? [];
  const route = usePathname() ?? currentPath ?? path ?? "";
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    trackPageView();
  }, [route]);

  useEffect(() => {
    setNavOpen(false);
  }, [route]);

  return (
    <header className="site-header" data-nav-open={navOpen || undefined}>
      <div className="container header-row">
        <div className="header-left">
          <a className="brand" href="/" aria-label={config.brandName}>
            {config.brandLogo ? <img src={config.brandLogo} alt="" width={30} height={30} /> : null}
            <span className="brand-name">{config.brandName}</span>
          </a>
          <nav className="site-nav" aria-label={s.navLabel}>
            {nav.map((l) => (
              <a key={l.href} className="nav-link" href={l.href} aria-current={route === l.href ? "page" : undefined}>
                {l.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="header-right">
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={navOpen}
            aria-controls="site-nav-panel"
            onClick={() => setNavOpen((open) => !open)}
          >
            {s.menuLabel}
          </button>
          <a className="header-cta" href={route === "/" ? "#tool" : "/#tool"}>
            {s.openStudio}
          </a>
        </div>
      </div>
      <nav id="site-nav-panel" className="site-nav-drawer" aria-label={s.navLabel} hidden={!navOpen}>
        {nav.map((l) => (
          <a key={l.href} className="nav-drawer-link" href={l.href} aria-current={route === l.href ? "page" : undefined}>
            {l.label}
          </a>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        {groups.map((g) => (
          <div className="footer-group" key={g.title}>
            <p className="footer-title">{g.title}</p>
            {g.links.map((l) => (
              <a key={l.href} className="footer-link" href={l.href}>
                {l.label}
              </a>
            ))}
          </div>
        ))}
      </div>
      <div className="container footer-note">
        {config.footerNote ? <p>{config.footerNote}</p> : null}
        <p className="footer-fine">
          © {new Date().getFullYear()} {config.brandName} · Made with{" "}
          <a href="https://shipsite.ai" target="_blank" rel="noreferrer">
            ShipSite.ai
          </a>
        </p>
      </div>
    </footer>
  );
}
