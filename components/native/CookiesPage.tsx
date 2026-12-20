// /cookies/ — the legal page that states what this site stores in the
// browser. Same legal archetype as /privacy/ and /terms/: the approved h1
// and lead, an "on this page" list, the prose sections in their approved
// order, and a quiet way back to the tool. Its content carries no ctas and
// no image: the words carry the page.

import { LegalDoc } from "../site/LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function CookiesPage({ route, content, config }: NativeRouteProps) {
  return <LegalDoc route={route} content={content} config={config} />;
}
