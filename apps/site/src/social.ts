import { Schema } from "effect";

export const siteHost = "weirdrobots.com";

export const siteName = "Weird Robots";

export const siteHandle = "@weird_robots";

export const workshopLinks = {
  youtube: `https://www.youtube.com/${siteHandle}`,
  x: `https://x.com/${siteHandle.slice(1)}`,
  source: "https://github.com/badass-courses/weird-robots",
} as const;

export const socialOrigin = `https://${siteHost}`;

export const documentTitle = (route: string, title: string) => {
  if (route === "/") {
    return title;
  }

  return title === siteName
    ? `Why I’m building ${siteName}`
    : `${title} · ${siteName}`;
};

export const ogWidth = 1200;

export const ogHeight = 630;

export const ogImageType = "image/png";

export const ogImagePath = (route: string) =>
  `/og${route === "/" ? "/home" : route}.png`;

export const briefPath = (image: string) =>
  image.split("?")[0]?.replace(/\.png$/u, ".json") ?? "";

export const SocialMetadataSchema = Schema.Struct({
  description: Schema.NonEmptyString,
  imageAlt: Schema.NonEmptyString,
  imagePath: Schema.NonEmptyString,
});

export type SocialMetadata = typeof SocialMetadataSchema.Type;
