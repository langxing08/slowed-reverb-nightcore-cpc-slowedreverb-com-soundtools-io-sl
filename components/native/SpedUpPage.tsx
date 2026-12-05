// /sped-up/ — one page, one tool: the sped-up variant of the shared
// in-browser engine, locked to its preset.
import ToolPage from "./ToolPage";
import { SPED_UP_VARIANT } from "@/lib/tool-variants";
import type { NativeRouteProps } from "./registry";

export default function SpedUpPage(props: NativeRouteProps) {
  return <ToolPage {...props} variant={SPED_UP_VARIANT} />;
}
