// The site's shared header and footer. Every page renders SiteHeader as the
// first element of the body and SiteFooter as the last, so every top-level
// page the site publishes is reachable from one of them. All wording comes
// from lib/ui-strings.ts; the nav, brand, footer groups and footer note come
// from the site config passed by the page.

"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

// aria-current comes from usePathname, so every page marks its own nav entry
// correctly without passing its path; currentPath stays optional as a fallback
// for renderers outside the router. trailingSlash routes compare with the
// slashes normalized, whatever form usePathname reports.
function normalizePath(p: string): string {
  const trimmed = p.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const t = uiStringsFor(config.language ?? "en");
  const pathname = usePathname();
  const current = normalizePath(pathname ?? currentPath ?? "");
  // Phone widths fold the nav behind a Menu toggle: the header links cannot
  // fit one row at 375px, and a wrapped second header row pushed every page's
  // first screen down. Desktop keeps the plain row of links.
  const [navOpen, setNavOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="container header-row">
        <a className="skip-link" href="#main">
          {t.skipLabel}
        </a>
        <a
          className="brand"
          href="/"
          aria-label={formatMessage(t.brandAria, { name: config.brandName })}
        >
          {config.brandLogo ? <img src={config.brandLogo} alt="" width={28} height={28} /> : null}
          <span>{config.brandName}</span>
        </a>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={navOpen}
          aria-controls="site-nav"
          onClick={() => setNavOpen((open) => !open)}
        >
          {t.navMenuLabel}
        </button>
        <nav id="site-nav" className={navOpen ? "site-nav open" : "site-nav"} aria-label={t.navAria}>
          {config.nav.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={normalizePath(link.href) === current ? "page" : undefined}
              onClick={() => setNavOpen(false)}
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language ?? "en");
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <p className="footer-name">
            {config.brandLogo ? (
              <img src={config.brandLogo} alt={`${config.brandName} logo`} width={26} height={26} />
            ) : null}
            <span>{config.brandName}</span>
          </p>
          <p className="footer-tagline">{t.footerTagline}</p>
        </div>
        {groups.map((group) => (
          <nav key={group.title} className="footer-group" aria-label={group.title}>
            <h3>{group.title}</h3>
            {group.links.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <div className="container footer-smallprint">
        <span>{formatMessage(t.footerSmall, { year: new Date().getFullYear(), name: config.brandName })}</span>
        {config.footerNote ? <span className="footer-note">{config.footerNote}</span> : null}
        <a className="footer-credit" href="https://shipsite.ai" rel="noopener noreferrer">
          {t.shipsiteCredit}
        </a>
      </div>
    </footer>
  );
}
