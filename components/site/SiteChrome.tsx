// The site's shared header and footer. Every page renders SiteHeader as the
// first element of the body and SiteFooter as the last, so every top-level
// page the site publishes is reachable from one of them. All wording comes
// from lib/ui-strings.ts; the nav, brand, footer groups and footer note come
// from the site config passed by the page.

"use client";

import { usePathname } from "next/navigation";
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

// The selling funnel's CTA mark (owner-accounts.md, "Events"):
// selling-funnel.v1. The pricing link is the page's pricing/upgrade call to
// action, so the funnel delegate in lib/measure.ts reports cta_click with
// its moment ("page") when a visitor clicks it and carries the funnel query
// (?sfr=&offer=&variant=&moment=) to the pricing page for the checkout route
// to read. Marks only: the link's words, address and place stay as they are.
function funnelCtaMarks(href: string): Record<string, string> {
  return href === "/pricing/" || href.startsWith("/pricing/?") || href.startsWith("/pricing/#")
    ? { "data-shipsite-cta": "", "data-shipsite-moment": "page" }
    : {};
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const t = uiStringsFor(config.language ?? "en");
  const pathname = usePathname();
  const current = normalizePath(pathname ?? currentPath ?? "");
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
        <nav className="site-nav" aria-label={t.navAria}>
          {config.nav.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={normalizePath(link.href) === current ? "page" : undefined}
              {...funnelCtaMarks(link.href)}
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
            {config.brandLogo ? <img src={config.brandLogo} alt={config.brandName} width={26} height={26} /> : null}
            <span>{config.brandName}</span>
          </p>
          <p className="footer-tagline">{t.footerTagline}</p>
        </div>
        {groups.map((group) => (
          <nav key={group.title} className="footer-group" aria-label={group.title}>
            <h3>{group.title}</h3>
            {group.links.map((link) => (
              <a key={link.href} href={link.href} {...funnelCtaMarks(link.href)}>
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
