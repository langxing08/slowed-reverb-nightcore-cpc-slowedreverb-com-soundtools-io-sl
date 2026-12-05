// /slowed-and-reverb/ — the legacy tool route (PRD dl_4): the same working
// slowed + reverb maker as the home page, above the fold, canonical to "/",
// noindex. It is never a guide page only: a visitor landing here must be able
// to choose a file and export exactly as on the home page.
import ToolPage from "./ToolPage";
import { SLOWED_VARIANT } from "@/lib/tool-variants";
import type { NativeRouteProps } from "./registry";

export default function SlowedAndReverbPage(props: NativeRouteProps) {
  return <ToolPage {...props} variant={SLOWED_VARIANT} />;
}
