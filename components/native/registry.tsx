import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import BassBoostPage from "./BassBoostPage";
import ContactPage from "./ContactPage";
import DaycorePage from "./DaycorePage";
import GuidePage from "./GuidePage";
import NightcorePage from "./NightcorePage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import SlowedAndReverbPage from "./SlowedAndReverbPage";
import SpedUpPage from "./SpedUpPage";
import TermsPage from "./TermsPage";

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
  "/alternatives/": GuidePage,
  "/bass-boost/": BassBoostPage,
  "/contact/": ContactPage,
  "/daycore/": DaycorePage,
  "/nightcore/": NightcorePage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/slowed-and-reverb/": SlowedAndReverbPage,
  "/sped-up/": SpedUpPage,
  "/terms/": TermsPage,
};

