import { DomUtils, ElementType } from "htmlparser2";
import type { parseDocument } from "htmlparser2";

type Node = ReturnType<typeof parseDocument>["children"][number];

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

const proseBlocks = new Set([
  "p",
  "li",
  "td",
  "th",
  "aside",
  "blockquote",
  "summary",
  "h2",
  "h3",
  "h4",
]);

export const backlinkContext = (anchor: Node) => {
  let block = anchor;
  let offset = 0;
  let { parent } = block;

  while (parent?.type === ElementType.Tag) {
    for (const node of parent.children) {
      if (node === block) {
        break;
      }

      offset += DomUtils.textContent(node).length;
    }

    block = parent;

    if (proseBlocks.has(parent.name)) {
      break;
    }

    ({ parent } = block);
  }

  const text = DomUtils.textContent(block);

  const context =
    sentences.segment(text).containing(offset)?.segment.trim() ??
    DomUtils.textContent(anchor).trim();

  return context.length > 480 ? `${context.slice(0, 477).trimEnd()}…` : context;
};
