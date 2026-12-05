// /nightcore/ — one page, one tool: the nightcore variant of the shared
// in-browser engine, locked to its preset.
import ToolPage from "./ToolPage";
import { NIGHTCORE_VARIANT } from "@/lib/tool-variants";
import type { NativeRouteProps } from "./registry";

export default function NightcorePage(props: NativeRouteProps) {
  return <ToolPage {...props} variant={NIGHTCORE_VARIANT} />;
}
