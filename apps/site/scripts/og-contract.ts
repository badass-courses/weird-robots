// @effect-diagnostics-next-line nodeBuiltinImport:off -- Verify the exported PNG hash against the URL.
import { createHash } from "node:crypto";

import { DomUtils, parseDocument } from "htmlparser2";

import {
  briefPath,
  ogHeight,
  ogImagePath,
  ogImageType,
  ogWidth,
  siteHandle,
  socialOrigin,
  siteName,
} from "../src/social.ts";

export const exportFileFor = (route: string) =>
  route === "/" ? "index.html" : `${route.slice(1)}/index.html`;

export const verifySocialHead = (route: string, html: string) => {
  const document = parseDocument(html);
  const heads = DomUtils.getElementsByTagName("head", document.children);
  const tags = DomUtils.getElementsByTagName("meta", heads);

  const requireMeta = (
    attribute: "property" | "name",
    name: string,
    expected?: string
  ) => {
    const matches = tags.filter(({ attribs }) => attribs[attribute] === name);
    const content = matches[0]?.attribs.content?.trim();

    if (
      matches.length !== 1 ||
      content === undefined ||
      content === "" ||
      (expected !== undefined && content !== expected)
    ) {
      throw new Error(
        `${route}: expected exactly one ${name} ${expected === undefined ? "with nonempty content" : `with content ${expected}`}`
      );
    }

    return content;
  };

  requireMeta("property", "og:title");
  requireMeta("property", "og:site_name", siteName);
  const canonical = socialOrigin + route;
  requireMeta("property", "og:url", canonical);

  const canonicals = DomUtils.getElementsByTagName("link", heads).filter(
    ({ attribs }) => attribs.rel === "canonical"
  );

  if (canonicals.length !== 1 || canonicals[0]?.attribs.href !== canonical) {
    throw new Error(`${route}: invalid canonical URL`);
  }

  const alt = requireMeta("property", "og:image:alt");
  requireMeta("name", "twitter:image:alt", alt);

  if (
    alt === requireMeta("property", "og:description") ||
    /^(?:image|photo|diagram|[\w-]+\.(?:png|webp|svg))$/iu.test(alt)
  ) {
    throw new Error(`${route}: describe what the artwork shows`);
  }

  requireMeta("property", "og:image:width", String(ogWidth));
  requireMeta("property", "og:image:height", String(ogHeight));
  requireMeta("property", "og:image:type", ogImageType);
  requireMeta("name", "twitter:card", "summary_large_image");
  requireMeta("name", "twitter:site", siteHandle);
  const image = requireMeta("property", "og:image");
  requireMeta("name", "twitter:image", image);
  const url = URL.parse(image);

  if (
    url === null ||
    !/^\?v=[a-f\d]{16}$/u.test(url.search) ||
    image !== `${socialOrigin}${ogImagePath(route)}${url.search}`
  ) {
    throw new Error(`${route}: invalid versioned og:image URL: ${image}`);
  }

  const briefs = DomUtils.getElementsByTagName("link", heads).filter(
    ({ attribs }) =>
      attribs.rel === "describedby" && attribs.type === "application/json"
  );

  if (briefs.length !== 1 || briefs[0]?.attribs.href !== briefPath(image)) {
    throw new Error(`${route}: missing image descriptions`);
  }

  return url;
};

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export const verifySocialPng = (url: URL, png: Buffer) => {
  if (
    png.length < 33 ||
    !png.subarray(0, 8).equals(pngSignature) ||
    png.readUInt32BE(8) !== 13 ||
    png.toString("ascii", 12, 16) !== "IHDR" ||
    png.readUInt32BE(16) !== ogWidth ||
    png.readUInt32BE(20) !== ogHeight
  ) {
    throw new Error(`${url.pathname}: expected a ${ogWidth}×${ogHeight} PNG`);
  }

  const hash = createHash("sha256").update(png).digest("hex").slice(0, 16);

  if (url.searchParams.get("v") !== hash) {
    throw new Error(`${url.pathname}: og:image version does not match the PNG`);
  }
};
