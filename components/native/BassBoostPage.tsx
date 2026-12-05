// /bass-boost/ — one page, one tool: the bass-boost variant of the shared
// in-browser engine, locked to its preset.
import ToolPage from "./ToolPage";
import { BASS_BOOST_VARIANT } from "@/lib/tool-variants";
import type { NativeRouteProps } from "./registry";

export default function BassBoostPage(props: NativeRouteProps) {
  return <ToolPage {...props} variant={BASS_BOOST_VARIANT} />;
}
