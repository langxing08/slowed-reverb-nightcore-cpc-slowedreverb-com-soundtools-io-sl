"use client";

// The paid funnel's one delegate (owner-accounts.md, "Funnel"): installed once
// per page, beside the site's event helper. It watches the page for the
// standard paywall marks (data-shipsite-paywall / data-shipsite-cta) and
// reports paywall_shown when a marked card is shown and cta_click
// {moment, offer_id, variant} when a visitor clicks a marked buy button —
// the funnel's "clicked buy" step the conversion check reads. Cards come from
// components/Paywall.tsx only, so a free-first page (no showable offer)
// records neither event, as it should.
//
// Runs on every page of every build (preview included): the funnel's rows are
// the site's own /api/_site/events store, not the third-party tags.
import { useEffect } from "react";
import { installShipsiteFunnel, reportEvent, type EventProps } from "@/lib/measure";

export default function FunnelDelegate() {
  useEffect(() => {
    installShipsiteFunnel((name, props) => {
      reportEvent(name, props as EventProps);
    });
  }, []);

  return null;
}
