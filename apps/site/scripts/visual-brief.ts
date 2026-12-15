// @effect-diagnostics-next-line nodeBuiltinImport:off -- Hash the bytes Vite actually publishes.
import { createHash } from "node:crypto";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Cached reads from the static export.
import { readFileSync } from "node:fs";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Only allow local illustration paths under the client directory.
import path from "node:path";

import { Schema } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import { briefPath, documentTitle, socialOrigin } from "../src/social.ts";

const text = Schema.NonEmptyString;

const digest = text.check(Schema.isPattern(/^[a-f\d]{64}$/u));

const Source = Schema.Struct({ src: text, sha256: digest });

export const VisualBrief = Schema.Struct({
  route: text,
  title: text,
  kind: text,
  thesis: text,
  headline: text,
  caption: text,
  summary: text,
  theme: Schema.Literals(["paper", "ink", "split"]),
  stamp: text,
  sources: Schema.Array(Source),
  alt: text,
  card: text,
});

export const decodeBrief = Schema.decodeUnknownSync(VisualBrief);

const hash = (data: Buffer | string) =>
  createHash("sha256").update(data).digest("hex");

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const labelled = (value?: string) =>
  value !== undefined &&
  value.trim() !== "" &&
  !/^(?:image|photo|diagram|placeholder|tbd|[^ ]+\.(?:svg|webp|png|jpe?g))$/iu.test(
    value.trim()
  );

export const svgDescription = (file: string, xml: string) => {
  if (/@import\b|(?:href\s*=\s*["']|url\(\s*["']?)(?!#)[^#\s"')]/iu.test(xml)) {
    throw new Error(`${file}: keep SVG resources self-contained`);
  }

  const document = parseDocument(xml, { xmlMode: true });

  const read = (tag: string) =>
    DomUtils.textContent(
      DomUtils.getElementsByTagName(tag, document.children)[0]?.children ?? []
    ).trim();

  const title = read("title");
  const description = read("desc");

  if (!labelled(title) || !labelled(description)) {
    throw new Error(`${file}: SVG needs a title and description`);
  }

  return { title, description };
};

export const artworkReader = (directory: string) => {
  const inspect = (src: string) => {
    if (!/^\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|svg|png|jpe?g)$/u.test(src)) {
      throw new Error(`Invalid local illustration path ${src}`);
    }

    const bytes = readFileSync(path.join(directory, src));

    const details = src.endsWith(".svg")
      ? svgDescription(src, bytes.toString("utf-8"))
      : undefined;

    return {
      url: socialOrigin + src,
      sha256: hash(bytes),
      title: details?.title,
      description: details?.description,
    };
  };

  const cache = new Map<string, ReturnType<typeof inspect>>();

  return (src: string) => {
    const asset = cache.get(src) ?? inspect(src);
    cache.set(src, asset);

    return asset;
  };
};

const parentTag = (element: Element, tag: string) => {
  let node = element.parent;

  while (node && "name" in node) {
    if (node.name === tag) {
      return node;
    }

    node = node.parent;
  }

  return null;
};

const figureCaption = (figure: Element) =>
  DomUtils.textContent(
    DomUtils.getElementsByTagName("figcaption", figure.children)
  ).trim();

const variants = (picture: Element, src: string) => {
  const sources = DomUtils.getElementsByTagName("source", picture.children);

  const dark = src
    .replace(/-light\.webp$/u, "-dark.webp")
    .replace(/\.svg$/u, "-dark.svg");

  const mobile = src.replace(/\.svg$/u, "-mobile.svg");
  const mobileDark = src.replace(/\.svg$/u, "-mobile-dark.svg");
  const expected = sources.length === 1 ? [dark] : [mobileDark, dark, mobile];

  if (
    dark === src ||
    sources.length !== expected.length ||
    sources.some(
      ({ attribs }, index) =>
        attribs.srcset !== expected[index] ||
        attribs.media?.startsWith("screen and ") !== true ||
        attribs.media.includes("(prefers-color-scheme: dark)") !==
          (attribs.srcset !== mobile) ||
        attribs.media.includes("max-width") !== (attribs.srcset !== dark)
    )
  ) {
    throw new Error(`${src}: missing or mismatched theme and mobile sources`);
  }

  return sources.length === 1 ? { dark } : { mobileDark, dark, mobile };
};

const alternateSources = (image: Element, src: string) => {
  const picture = parentTag(image, "picture");

  if (picture?.attribs.class?.split(/\s+/u).includes("ink") === true) {
    return variants(picture, src);
  }

  if (
    src.endsWith("-light.webp") ||
    (src.endsWith(".svg") &&
      image.attribs.class?.includes("blueprint-sim-fallback") !== true)
  ) {
    throw new Error(`${src}: supply the alternate artwork in a picture`);
  }

  return null;
};

export const inlineArt = (
  markup: string,
  read: ReturnType<typeof artworkReader>
) => {
  const { children } = parseDocument(markup);

  for (const figure of DomUtils.getElementsByTagName("figure", children)) {
    if (!labelled(figureCaption(figure))) {
      throw new Error("Give each figure a visible caption");
    }
  }

  for (const picture of DomUtils.getElementsByTagName("picture", children)) {
    if (DomUtils.getElementsByTagName("img", picture.children).length !== 1) {
      throw new Error("A picture needs one fallback image");
    }
  }

  return DomUtils.getElementsByTagName("img", children).flatMap((image) => {
    const { alt, src } = image.attribs;
    const link = parentTag(image, "a");

    if (
      alt === "" &&
      link &&
      ((link.attribs["aria-label"]?.trim() ?? "") !== "" ||
        DomUtils.textContent(link).trim() !== "")
    ) {
      return [];
    }

    if (
      src === undefined ||
      src === "" ||
      alt === undefined ||
      !labelled(alt)
    ) {
      throw new Error(`${src}: describe the illustration`);
    }

    if (!src.startsWith("/")) {
      return [];
    }

    const figure = parentTag(image, "figure");
    const pair = alternateSources(image, src);

    return [
      {
        alt,
        caption: figure ? figureCaption(figure) : null,
        light: read(src),
        dark: pair ? read(pair.dark) : undefined,
        mobile: pair?.mobile === undefined ? undefined : read(pair.mobile),
        mobileDark:
          pair?.mobileDark === undefined ? undefined : read(pair.mobileDark),
      },
    ];
  });
};

export const describePage = (
  route: string,
  brief: typeof VisualBrief.Type,
  markup: string,
  image: URL,
  read: ReturnType<typeof artworkReader>
) => {
  const { children } = parseDocument(markup);
  const meta = DomUtils.getElementsByTagName("meta", children);

  const property = (key: string) =>
    meta.find(({ attribs }) => attribs.property === key)?.attribs.content;

  const title = documentTitle(route, brief.title);

  if (
    brief.route !== route ||
    title !== property("og:title") ||
    brief.alt !== property("og:image:alt") ||
    socialOrigin + brief.card !== image.href
  ) {
    throw new Error(`${route}: stale visual brief or card`);
  }

  const artwork = brief.sources.map(({ src, sha256 }) => {
    const asset = read(src);

    if (asset.sha256 !== sha256) {
      throw new Error(`${src}: changed after rendering the card`);
    }

    return asset;
  });

  const figures = inlineArt(markup, read);

  const facts = figures.flatMap(({ light }) =>
    light.description === undefined
      ? []
      : [{ claim: light.description, source: light.url }]
  );

  return {
    ...brief,
    page: socialOrigin + route,
    card: image.href,
    json: briefPath(image.href),
    artwork,
    figures,
    facts,
    briefDigest: hash(JSON.stringify({ brief, figures })),
  };
};

export const visualIndex = (
  pages: readonly ReturnType<typeof describePage>[]
) =>
  `${[
    "# Weird Robots drawings and photographs",
    ...pages.map(({ title, page, alt, json, figures }) =>
      [
        `## [${title.replaceAll("[", "(").replaceAll("]", ")")}](${page})`,
        `[Card and source files](${json}) · ${alt}`,
        ...figures.map(
          ({ light, alt: label, caption }) =>
            `- [Illustration](${light.url}) · ${label}${caption !== null && caption !== label ? ` ${caption}` : ""}`
        ),
      ].join("\n\n")
    ),
  ].join("\n\n")}\n`;
