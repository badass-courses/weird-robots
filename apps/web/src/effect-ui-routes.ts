import type { WikiPage } from "../../site/src/page.js";
import { ReaderNode } from "../../site/src/reader-node.js";
import type { ReaderNodeValue } from "../../site/src/reader-node.js";

export type ReaderVariant = "blueprints" | "reader" | "skills";

const hasSkillTree = (node: ReaderNodeValue): boolean =>
  ReaderNode.$match(node, {
    BlueprintSim: () => false,
    Element: ({ children }) => children.some(hasSkillTree),
    SkillTree: () => true,
    Text: () => false,
    Video: () => false,
  });

const hasBlueprintSim = (node: ReaderNodeValue): boolean =>
  ReaderNode.$match(node, {
    BlueprintSim: () => true,
    Element: ({ children }) => children.some(hasBlueprintSim),
    SkillTree: () => false,
    Text: () => false,
    Video: () => false,
  });

export const readerVariant = ({ nodes }: WikiPage): ReaderVariant => {
  if (nodes.some(hasSkillTree)) {
    return "skills";
  }

  if (nodes.some(hasBlueprintSim)) {
    return "blueprints";
  }

  return "reader";
};
