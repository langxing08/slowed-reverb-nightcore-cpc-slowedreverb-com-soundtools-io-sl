import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import ToolPage from "./ToolPage";
import GuidePage from "./GuidePage";
import {
  BASS_BOOST_VARIANT,
  DAYCORE_VARIANT,
  NIGHTCORE_VARIANT,
  SLOW_REVERB_VARIANT,
  SPED_UP_VARIANT,
} from "../../lib/tool-variants";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/slowed-and-reverb/": GuidePage,
  // One page, one tool (owner decision): each preset page renders the shared
  // in-browser engine with its own variant locked.
  "/nightcore/": (props) => <ToolPage {...props} variant={NIGHTCORE_VARIANT} />,
  "/sped-up/": (props) => <ToolPage {...props} variant={SPED_UP_VARIANT} />,
  "/daycore/": (props) => <ToolPage {...props} variant={DAYCORE_VARIANT} />,
  "/bass-boost/": (props) => <ToolPage {...props} variant={BASS_BOOST_VARIANT} />,
  "/slow-reverb-generator/": (props) => (
    <ToolPage {...props} variant={SLOW_REVERB_VARIANT} />
  ),
};
