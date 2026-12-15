import { DomUtils, ElementType, parseDocument } from "htmlparser2";

const blockTags = new Set([
  "p",
  "pre",
  "div",
  "li",
  "td",
  "th",
  "h1",
  "h2",
  "h3",
  "aside",
  "blockquote",
  "details",
  "summary",
  "br",
]);

type Child = ReturnType<typeof parseDocument>["children"][number];

const proseText = (node: Child): string => {
  if (node.type === ElementType.Text) {
    return node.data;
  }

  if (node.type !== ElementType.Tag) {
    return "";
  }

  if (
    node.attribs["data-tier-for"] !== undefined ||
    node.attribs["data-skill-graph"] !== undefined
  ) {
    return "";
  }

  if (node.name === "blueprint-sim") {
    const { caption } = node.attribs;

    return caption === undefined ? "" : ` ${caption} `;
  }

  const text = node.children.map(proseText).join("");

  return blockTags.has(node.name) ? ` ${text} ` : text;
};

const numberTokens = (text: string) =>
  text.match(
    /\b[A-Z][a-z]{2} \d{1,2}, \d{4}\b|[+$]?\d+(?:[.,]\d+)*(?:[KMd×](?!\p{L}))?/gu
  ) ?? [];

const sourceUrls =
  /(?:https?:\/\/|(?:[a-z]+\.)+(?:com|org)\b)[^\s“”"(),;<>]*/giu;

const withoutFinalStop = (url: string) => url.replace(/\.$/u, "");

export const evidenceFromNodes = (children: readonly Child[]) => {
  const text = children.map(proseText).join("");
  const visibleUrls = (text.match(sourceUrls) ?? []).map(withoutFinalStop);

  const hrefs = DomUtils.getElementsByTagName("a", [...children])
    .map((element) => element.attribs.href ?? "")
    .filter((href) => /^https?:\/\//u.test(href));

  return [
    ...numberTokens(text.replaceAll(sourceUrls, "")),
    ...visibleUrls,
    ...hrefs,
  ].toSorted();
};

export const evidenceOf = (html: string) =>
  evidenceFromNodes(parseDocument(html).children);

const diffTokens = (one: readonly string[], other: readonly string[]) => {
  const extras = [...one];

  for (const token of other) {
    const index = extras.indexOf(token);

    if (index !== -1) {
      extras.splice(index, 1);
    }
  }

  return extras;
};

export const checkEvidence = (
  route: string,
  expected: readonly string[],
  actual: readonly string[]
) => {
  const missing = diffTokens(expected, actual);
  const added = diffTokens(actual, expected);

  if (missing.length > 0 || added.length > 0) {
    throw new Error(
      `Figure or URL drift on ${route}: missing ${JSON.stringify(missing)}; added ${JSON.stringify(added)}`
    );
  }
};
