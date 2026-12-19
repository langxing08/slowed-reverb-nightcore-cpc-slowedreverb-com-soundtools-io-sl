// The site's shared header and footer. Every page renders SiteHeader as the
// first element of the body and SiteFooter as the last, so every top-level
// page the site publishes is reachable from one of them. All wording comes
// from lib/ui-strings.ts; the nav, brand, footer groups and footer note come
// from the site config passed by the page.

"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import { AccountArea } from "@/components/AccountArea";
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
  // Phones open the menu through a native <details>, desktop folds the links
  // past the first six into the More dropdown (also a native <details>). This
  // closes either one when the visitor taps or clicks elsewhere or presses
  // Escape, the way an app menu behaves.
  const menuRef = useRef<HTMLDetailsElement>(null);
  const moreRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openMenus = () => [menuRef.current, moreRef.current].filter((d): d is HTMLDetailsElement => d !== null);
    const onPointerDown = (event: PointerEvent) => {
      for (const details of openMenus()) {
        if (details.open && !details.contains(event.target as Node)) details.open = false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const details of openMenus()) {
        if (details.open) details.open = false;
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);
  const current = normalizePath(pathname ?? currentPath ?? "");
  // One link rendering for the inline row, the More panel and the phone menu.
  const renderLinks = (links: SiteConfig["nav"]) =>
    links.map((link) => (
      <a key={link.href} href={link.href} aria-current={normalizePath(link.href) === current ? "page" : undefined}>
        {link.label}
      </a>
    ));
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
          {renderLinks(config.nav.slice(0, 6))}
        </nav>
        {/* Desktop-only dropdown for the links the inline row leaves out: a
            native <details>, so it opens and closes with no script; hidden
            on phones, where the Menu toggle below carries every link. */}
        <details className="nav-more" ref={moreRef}>
          <summary>More</summary>
          <nav className="nav-more-panel" aria-label={t.navAria}>
            {renderLinks(config.nav.slice(6))}
          </nav>
        </details>
        {/* The header's right group: the account area, then the phone menu
            toggle, held together on one row at every width. The account area
            sits first, so "Sign in" leads and "Menu" trails on phones. */}
        <div className="header-right">
        {/* The account area sits at the header's right end, after the nav:
            one Sign in with Google control signed out (data-shipsite-google-
            login), the account menu signed in. Sign-in reads its readiness
            from GET /api/auth/config on the Worker. */}
        <AccountArea className="header-account" />
        {/* Phones carry the same links behind one Menu toggle: a native
            <details>, so it opens and closes with no script. Desktop hides the
            toggle and shows the inline row above. The account area rides in
            the same menu as a column. */}
        <details className="mobile-nav" ref={menuRef}>
          <summary>{t.mobileMenuLabel}</summary>
          <nav className="mobile-nav-panel" aria-label={t.navAria}>
            {renderLinks(config.nav)}
            <AccountArea layout="list" />
          </nav>
        </details>
        </div>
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
