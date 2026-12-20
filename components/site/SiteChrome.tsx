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
  // Phones open the menu through a native <details>. This closes it again
  // when the visitor taps elsewhere or presses Escape, the way an app menu
  // behaves; at desktop widths the toggle never renders, so this only ever
  // fires on the phone header.
  const menuRef = useRef<HTMLDetailsElement>(null);
  // The desktop "More" dropdown is the same native <details> pattern: it
  // closes when the visitor clicks elsewhere or presses Escape, together
  // with the phone menu (only one can be visible per width, but both share
  // the one listener).
  const navMoreRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const details = [menuRef.current, navMoreRef.current].filter(
      (d): d is HTMLDetailsElement => d !== null,
    );
    if (details.length === 0) return;
    const onPointerDown = (event: PointerEvent) => {
      for (const d of details) {
        if (d.open && !d.contains(event.target as Node)) d.open = false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        for (const d of details) {
          if (d.open) d.open = false;
        }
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
  const moreLinks = config.navMore ?? [];
  const hasMoreCurrent = moreLinks.some((link) => normalizePath(link.href) === current);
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
            <a key={link.href} href={link.href} aria-current={normalizePath(link.href) === current ? "page" : undefined}>
              {link.label}
            </a>
          ))}
          {/* The niche tool routes and Contact fold into a "More" dropdown
              so the whole row still fits without clipping anything: the
              owner's rule is every item on one line when the width holds
              it, secondary items folded into a dropdown when it does not.
              Every destination stays one click away; when the page itself
              is one of these routes the toggle carries the current look. */}
          {moreLinks.length > 0 ? (
            <details
              className={hasMoreCurrent ? "nav-more has-current" : "nav-more"}
              ref={navMoreRef}
            >
              <summary>{t.navMoreLabel}</summary>
              <div className="nav-more-panel">
                {moreLinks.map((link) => (
                  <a key={link.href} href={link.href} aria-current={normalizePath(link.href) === current ? "page" : undefined}>
                    {link.label}
                  </a>
                ))}
              </div>
            </details>
          ) : null}
        </nav>
        {/* The account area sits at the header's right end, after the nav:
            one Sign in with Google control signed out (data-shipsite-google-
            login), the account menu signed in. Sign-in reads its readiness
            from GET /api/auth/config on the Worker. */}
        <AccountArea />
        {/* Phones carry the same links behind one Menu toggle: a native
            <details>, so it opens and closes with no script. Desktop hides the
            toggle and shows the inline row above. The account area rides in
            the same menu as a column. */}
        <details className="mobile-nav" ref={menuRef}>
          <summary>{t.mobileMenuLabel}</summary>
          <nav className="mobile-nav-panel" aria-label={t.navAria}>
            {[...config.nav, ...moreLinks].map((link) => (
              <a key={link.href} href={link.href} aria-current={normalizePath(link.href) === current ? "page" : undefined}>
                {link.label}
              </a>
            ))}
            <AccountArea layout="list" />
          </nav>
        </details>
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
