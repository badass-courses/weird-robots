import type { Html } from "@effect/ui/html";

const svgNs = "http://www.w3.org/2000/svg";

export type HugeIconData = readonly (readonly [
  string,
  Readonly<Record<string, string | number>>,
])[];

const attrMap = new Map([
  ["strokeWidth", "stroke-width"],
  ["strokeLinecap", "stroke-linecap"],
  ["strokeLinejoin", "stroke-linejoin"],
  ["fillRule", "fill-rule"],
  ["clipRule", "clip-rule"],
]);

const isSupportedIconTag = (
  tag: string
): tag is "path" | "circle" | "rect" | "line" | "polyline" =>
  tag === "path" ||
  tag === "circle" ||
  tag === "rect" ||
  tag === "line" ||
  tag === "polyline";

const toSvgAttrs = (raw: Readonly<Record<string, string | number>>) =>
  Object.entries(raw).flatMap(([name, value]) =>
    name === "key" ? [] : [[attrMap.get(name) ?? name, String(value)] as const]
  );

export const createHugeIconSvg = (
  ownerDoc: Document,
  icon: HugeIconData,
  size: number,
  iconName?: string
): SVGSVGElement => {
  const svg = ownerDoc.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "hugeicon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  if (iconName !== undefined) {
    svg.dataset.icon = iconName;
  }

  for (const [tag, raw] of icon) {
    if (!isSupportedIconTag(tag)) {
      continue;
    }

    const child = ownerDoc.createElementNS(svgNs, tag);

    for (const [name, value] of toSvgAttrs(raw)) {
      child.setAttribute(name, value);
    }

    svg.append(child);
  }

  return svg;
};

export const skillIcon = <Message>(
  icon: HugeIconData,
  size: number,
  h: Html.H<Message>
) =>
  h
    .el("svg")
    .attrs({
      class: "hugeicon",
      viewBox: "0 0 24 24",
      width: String(size),
      height: String(size),
      fill: "none",
      "aria-hidden": "true",
    })
    .children(
      ...icon.flatMap(([tag, raw]) =>
        isSupportedIconTag(tag)
          ? [h.el(tag).attrs(Object.fromEntries(toSvgAttrs(raw)))]
          : []
      )
    );
