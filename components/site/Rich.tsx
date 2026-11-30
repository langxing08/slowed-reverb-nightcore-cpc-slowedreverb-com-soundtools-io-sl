// Renders a string of approved prose that may carry markdown-style links
// ([label](https://…)). Approved copy is never rewritten here — the helper
// only turns the links the copy already contains into real anchors, because
// a page that names a source without a link is a QA failure.

import type { ReactNode } from "react";

const LINK_RE = /\[([^\]]{1,160})\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g;

export function Rich({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(LINK_RE);
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const [, label, href] = match;
    const external = /^https?:\/\//.test(href);
    nodes.push(
      external ? (
        <a key={match.index} href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ) : (
        <a key={match.index} href={href}>
          {label}
        </a>
      ),
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
