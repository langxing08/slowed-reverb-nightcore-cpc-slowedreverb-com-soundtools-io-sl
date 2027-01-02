// Self-service order lookup chrome (task-written).
//
// The site's shared header and footer live in components/site/SiteChrome.tsx,
// which this task's claim does not cover, so /pricing renders its footer from
// this module instead: it draws the shared footer unchanged and then one
// always-rendered lookup row. The row paints the footer's own background
// (.footer-lookup in components/native/site-styles.ts), so it reads as one
// more footer line: the entry opens /api/pay/portal, where a buyer sees
// their orders and licence key without contacting support. It renders on
// public and authenticated paths alike — it needs no session; the Worker's
// portal handles the guest-cookie and the Google sign-in path itself.
//
// The label is defined here rather than in lib/ui-strings.ts (outside this
// task's writable claim) and is shared by the footer row and the pricing
// page's own entry, so both read identically. data-shipsite-billing-portal
// follows the site's existing billing-portal link convention.

import { SiteFooter as SharedSiteFooter } from "@/components/site/SiteChrome";
import type { SiteConfig } from "@/lib/site-config";

export const ORDER_LOOKUP_LABEL = "查看订单 / Order lookup";
export const ORDER_LOOKUP_HREF = "/api/pay/portal";

/** The order lookup entry itself: a plain link to the pay portal. */
export function OrderLookupLink({ className }: { className?: string }) {
  return (
    <a className={className} href={ORDER_LOOKUP_HREF} data-shipsite-billing-portal="">
      {ORDER_LOOKUP_LABEL}
    </a>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <>
      <SharedSiteFooter config={config} />
      <div className="footer-lookup">
        <div className="container footer-lookup-row">
          <OrderLookupLink className="footer-lookup-link" />
          <span className="footer-lookup-hint">Your orders and licence key</span>
        </div>
      </div>
    </>
  );
}
