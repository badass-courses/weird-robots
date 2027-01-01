// @effect-diagnostics-next-line nodeBuiltinImport:off -- Hash the final bytes for immutable preview URLs.
import { createHash } from "node:crypto";

import { Resvg } from "@resvg/resvg-js";
import { Effect, FileSystem } from "effect";
import sharp from "sharp";

import { ogImagePath } from "../src/social.ts";
import { buildError } from "./content-error.ts";
import { edition } from "./og-direction.ts";
import type { OgPage } from "./og-direction.ts";
import { layout, renderCard, typewriter } from "./og-layout.ts";
import type { CardArt } from "./og-layout.ts";

const publicRoot = new URL("../../web/public/", import.meta.url);

const diagram = (bytes: Uint8Array, path: string, dark: boolean) => {
  let svg = Buffer.from(bytes).toString("utf-8");

  if (/@import\b/iu.test(svg)) {
    throw new Error(`Remove external style imports from ${path}`);
  }

  if (path.startsWith("/ideas/blueprints/")) {
    const divider =
      /<line x1="(?<x>[\d.]+)" y1="64.0" x2="[\d.]+" y2="310.0"[^>]*stroke-dasharray/u.exec(
        svg
      )?.groups?.x;

    if (divider === undefined || !svg.includes('viewBox="0 0 880 360"')) {
      throw new Error(`Check the panel boundary for ${path}`);
    }

    svg = svg.replace(
      /<svg [^>]+>/u,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 60 ${Number(divider) - 27} 246">`
    );
  }

  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: 1024 },
    font: {
      fontFiles: typewriter,
      loadSystemFonts: false,
      defaultFontFamily: "JetBrains Mono",
    },
  }).render();

  const { pixels } = image;

  const [red, green, blue] = dark
    ? ([244, 241, 234] as const)
    : ([24, 24, 37] as const);

  for (let i = 0; i < pixels.length; i += 4) {
    const density = Math.min(
      pixels[i] ?? 0,
      pixels[i + 1] ?? 0,
      pixels[i + 2] ?? 0
    );

    pixels[i + 3] = Math.max(0, (pixels[i + 3] ?? 0) - density);
    pixels[i] = red;
    pixels[i + 1] = green;
    pixels[i + 2] = blue;
  }

  return sharp(pixels, {
    raw: { width: image.width, height: image.height, channels: 4 },
  });
};

const prepare = (src: string, bytes: Uint8Array, dark: boolean) => {
  const image = src.endsWith(".svg") ? diagram(bytes, src, dark) : sharp(bytes);

  return image
    .trim({ threshold: 22 })
    .resize({
      width: 760,
      height: 700,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer({ resolveWithObject: true });
};

export const loadOgWriter = (descriptions: ReadonlyMap<string, string>) =>
  Effect.gen(function* prepareRenderer() {
    const fs = yield* FileSystem.FileSystem;
    const cache = new Map<string, CardArt & { readonly sha256: string }>();

    const load = (src: string, dark: boolean) =>
      Effect.gen(function* readArtwork() {
        const key = src + (dark ? ":dark" : ":light");
        const cached = cache.get(key);

        if (cached) {
          return cached;
        }

        if (
          !/^\/(?:art(?:\/machines)?|eyeball|parol6|ratcam|ideas\/blueprints|blueprints)\/[\w-]+\.(?:webp|svg)$/u.test(
            src
          )
        ) {
          return yield* buildError("invalid art path", src, src);
        }

        const bytes = yield* fs.readFile(
          new URL(src.slice(1), publicRoot).pathname
        );

        const { data, info } = yield* Effect.tryPromise({
          try: () => prepare(src, bytes, dark),
          catch: (cause) => buildError("card illustration", src, cause),
        });

        const art = {
          sha256: createHash("sha256").update(bytes).digest("hex"),
          dataUri: `data:image/png;base64,${data.toString("base64")}`,
          width: info.width,
          height: info.height,
        };

        cache.set(key, art);

        return art;
      });

    return (page: OgPage, dist: string) =>
      Effect.gen(function* writeOgImage() {
        const design = yield* Effect.try({
          try: () => edition(page, descriptions),
          catch: (cause) => buildError("art direction", page.path, cause),
        });

        const artwork = yield* Effect.all(
          design.artwork.map((src) => load(src, design.theme !== "paper"))
        );

        const proof = yield* Effect.try({
          try: () => layout(page, design, artwork),
          catch: (cause) => buildError("card typography", page.path, cause),
        });

        const png = yield* Effect.tryPromise({
          try: () =>
            sharp(renderCard(proof.body))
              .png({ palette: true, colours: 128, dither: 0, effort: 1 })
              .toBuffer(),
          catch: (cause) => buildError("social card", page.path, cause),
        });

        const imagePath = ogImagePath(page.path);
        const target = `${dist}${imagePath.slice(1)}`;

        const version = createHash("sha256")
          .update(png)
          .digest("hex")
          .slice(0, 16);

        yield* fs.makeDirectory(target.slice(0, target.lastIndexOf("/")), {
          recursive: true,
        });
        yield* fs.writeFile(target, png);

        const label = design.timecode
          ? `${design.heading} (${design.stamp})`
          : design.heading;

        const caption = proof.copy.lines.join(" ");

        const imageAlt = [label, caption, design.artAlt]
          .map((line) => line.trim().replace(/(?<last>[^.!?…])$/u, "$<last>."))
          .join(" ");

        const social = {
          description: `${page.preview.kind}: ${page.preview.detail}`,
          imageAlt,
          imagePath: `${imagePath}?v=${version}`,
        };

        const print = {
          route: page.path,
          title: page.title,
          kind: page.preview.kind,
          thesis: page.preview.detail,
          headline: design.heading,
          caption,
          summary: design.artAlt,
          theme: design.theme,
          stamp: design.stamp,
          sources: design.artwork.map((src, index) => ({
            src,
            sha256: artwork[index]?.sha256,
          })),
          alt: imageAlt,
          card: social.imagePath,
        };

        return { social, print };
      });
  });
