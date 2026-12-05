// /privacy/ — the page for the visitor who hesitates to load a song into a
// random web tool. Its job is reassurance in plain words: the short version
// leads, then the three facts a sceptic checks (your files, the data we
// collect, changes and contact).

import { LegalDoc } from "../site/LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function PrivacyPage({ route, content, config }: NativeRouteProps) {
  return <LegalDoc route={route} content={content} config={config} />;
}
