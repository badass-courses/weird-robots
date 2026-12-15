import {
  briefPath,
  ogHeight,
  ogImageType,
  ogWidth,
  siteHandle,
  siteName,
  socialOrigin,
} from "../../site/src/social.js";
import type { SocialMetadata } from "../../site/src/social.js";

export const escapeAttribute = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const nameMeta = (name: string, content: string) =>
  `<meta name="${name}" content="${escapeAttribute(content)}">`;

const propertyMeta = (name: string, content: string) =>
  `<meta property="${name}" content="${escapeAttribute(content)}">`;

export const readerMetadataHead = (title: string, metadata: SocialMetadata) => {
  const image = `${socialOrigin}${metadata.imagePath}`;

  return [
    nameMeta("description", metadata.description),
    propertyMeta("og:type", "website"),
    propertyMeta("og:site_name", siteName),
    propertyMeta("og:title", title),
    propertyMeta("og:description", metadata.description),
    propertyMeta("og:image", image),
    propertyMeta("og:image:width", String(ogWidth)),
    propertyMeta("og:image:height", String(ogHeight)),
    propertyMeta("og:image:type", ogImageType),
    propertyMeta("og:image:alt", metadata.imageAlt),
    nameMeta("twitter:card", "summary_large_image"),
    nameMeta("twitter:site", siteHandle),
    nameMeta("twitter:title", title),
    nameMeta("twitter:description", metadata.description),
    nameMeta("twitter:image", image),
    nameMeta("twitter:image:alt", metadata.imageAlt),
    `<link rel="describedby" type="application/json" title="Images and descriptions" href="${escapeAttribute(briefPath(image))}">`,
  ].join("\n");
};
