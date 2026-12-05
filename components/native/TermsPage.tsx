// /terms/ — the page a visitor reaches when they want to know what they may
// do with the tool and where responsibility stops. It opens with the usage
// grant in plain words, then responsibility, the disclaimer, and how the
// terms change.

import { LegalDoc } from "../site/LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function TermsPage({ route, content, config }: NativeRouteProps) {
  return <LegalDoc route={route} content={content} config={config} />;
}
