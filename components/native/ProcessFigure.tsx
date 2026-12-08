// Shared "where the work runs" figure: the maker's four stages as the tool
// itself names them, with a caption stating the whole chain runs in the tab.
// HomePage and the four ToolPage routes render it, so every long reading
// stretch on those pages has a figure anchor inside it.

import { uiStringsFor } from "@/lib/ui-strings";

export default function ProcessFigure({ strings }: { strings: ReturnType<typeof uiStringsFor> }) {
  return (
    <figure className="process-figure">
      <div className="process-row">
        <span className="stage-chip done">{strings.stageDecode}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageRender}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageEncode}</span>
        <span className="process-arrow" aria-hidden="true">
          →
        </span>
        <span className="stage-chip done">{strings.stageSave}</span>
      </div>
      <figcaption>{strings.procCaption}</figcaption>
    </figure>
  );
}
