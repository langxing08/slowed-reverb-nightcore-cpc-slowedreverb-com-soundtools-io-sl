// /daycore/ — one page, one tool: the daycore variant of the shared
// in-browser engine, locked to its preset.
import ToolPage from "./ToolPage";
import { DAYCORE_VARIANT } from "@/lib/tool-variants";
import type { NativeRouteProps } from "./registry";

export default function DaycorePage(props: NativeRouteProps) {
  return <ToolPage {...props} variant={DAYCORE_VARIANT} />;
}
