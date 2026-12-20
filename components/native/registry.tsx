import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import { BassBoostRoute } from "./ToolPage";
import ContactPage from "./ContactPage";
import { DaycoreRoute } from "./ToolPage";
import { NightcoreRoute } from "./ToolPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import { SlowReverbRoute } from "./ToolPage";
import { SlowReverbedRoute } from "./ToolPage";
import { SlowReverbConverterRoute } from "./ToolPage";
import { StudioRoute } from "./ToolPage";
import GuidePage from "./GuidePage";
import { SpedUpRoute } from "./ToolPage";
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
  "/bass-boost/": BassBoostRoute,
  "/contact/": ContactPage,
  "/daycore/": DaycoreRoute,
  "/how-to-slow-and-reverb-songs/": GuidePage,
  "/nightcore/": NightcoreRoute,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/slow-reverb-generator/": SlowReverbRoute,
  "/slowed-and-reverb/": GuidePage,
  "/slowed-and-reverb-studio/": StudioRoute,
  "/slowed-and-reverbed/": SlowReverbedRoute,
  "/slowed-and-reverb-converter/": SlowReverbConverterRoute,
  "/spotify-slowed-and-reverb-extension/": GuidePage,
  "/sped-up/": SpedUpRoute,
  "/terms/": TermsPage,
};

