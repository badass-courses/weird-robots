import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Config, Effect, FileSystem } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import redirects from "../dist/redirects.json" with { type: "json" };
import routes from "./route-baselines.json" with { type: "json" };

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const sourceRoot = new URL(
  "../../../.brain/resources/projects/parol6/",
  import.meta.url
);

const project = "/projects/parol6";

const routeFiles = (route: string) =>
  new URL(
    route === "/" ? "index.html" : `${route.slice(1)}/index.html`,
    exportRoot
  );

const loreRoutes = routes.parol6LoreSlugs.map((slug) => `${project}/${slug}`);

const projectRoutes = [
  project,
  ...loreRoutes,
  ...["changes", "glossary", "learn", "readme"].map(
    (slug) => `${project}/${slug}`
  ),
];

const timelapses = [
  "test-print",
  "plate0-wrist-estop",
  "plate1-forearm-j5",
  "plate3-pulleys",
  "plate4-elbow-upperarm",
  "plate5-covers",
  "plate6-high-infill",
  "plate7-turret",
  "plate8-shoulder",
  "plate9a-electronics",
  "plate9b-base",
  "plate9c-lid",
];

it.effect(
  "exports each baseline maker route, PAROL6 lore slug, and hub page",
  () =>
    Effect.gen(function* checkRoutes() {
      const fs = yield* FileSystem.FileSystem;

      for (const route of [
        "/",
        "/projects",
        ...routes.makerRoutes.filter(
          (makerRoute) => !Object.hasOwn(redirects, makerRoute)
        ),
        ...routes.glossaryRoutes,
        ...projectRoutes,
      ]) {
        const { children } = parseDocument(
          yield* fs.readFileString(routeFiles(route).pathname)
        );

        const mains = DomUtils.getElementsByTagName("main", children);

        expect(mains.map(({ attribs }) => attribs["data-path"])).toEqual([
          route,
        ]);
      }
    }).pipe(Effect.provide(NodeServices.layer))
);

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const checkPlate = (heading: Element) => {
  const facade = DomUtils.nextElementSibling(heading);
  const fallback = facade && DomUtils.nextElementSibling(facade);

  const [videoLink, posterLink] = DomUtils.getElementsByTagName(
    "a",
    fallback?.children ?? []
  );

  const poster = posterLink?.attribs.href?.replace(
    "thumbnail.jpg",
    "thumbnail.webp"
  );

  const [button] = DomUtils.getElementsByTagName(
    "button",
    facade?.children ?? []
  );

  const [img] = DomUtils.getElementsByTagName("img", button?.children ?? []);

  expect(facade?.attribs.class).toBe("video-player");
  expect(button?.attribs["aria-label"]).toBe(
    `Play: ${DomUtils.textContent(heading)}`
  );
  expect(img?.attribs.src).toMatch(/^https:\/\/image\.mux\.com\//u);
  expect(img?.attribs.src).toBe(poster);
  expect(videoLink?.attribs.href?.split("/")[3]).toBe(poster?.split("/")[3]);

  return poster;
};

it.effect(
  "keeps twelve timelapse IDs and links to Mux rather than mirroring it",
  () =>
    Effect.gen(function* checkTimelapses() {
      const fs = yield* FileSystem.FileSystem;

      const { children } = parseDocument(
        yield* fs.readFileString(routeFiles(`${project}/timelapses`).pathname)
      );

      const headings = DomUtils.getElementsByTagName("h2", children).filter(
        ({ attribs }) => attribs.id?.startsWith("timelapse-") === true
      );

      const links = DomUtils.getElementsByTagName("a", children).map(
        ({ attribs }) => attribs.href ?? ""
      );

      expect(headings.map(({ attribs }) => attribs.id)).toEqual(
        timelapses.map((id) => `timelapse-${id}`)
      );

      const postersByLocation = new Map(
        headings.map((heading) => [
          `${project}/timelapses#${heading.attribs.id ?? ""}`,
          checkPlate(heading),
        ])
      );

      expect(
        links.filter((href) =>
          /^https:\/\/stream\.mux\.com\/[\da-z]+\/highest\.mp4$/iu.test(href)
        )
      ).toHaveLength(12);
      expect(
        links.filter((href) =>
          /^https:\/\/image\.mux\.com\/[\da-z]+\/thumbnail\.jpg\?time=\d+$/iu.test(
            href
          )
        )
      ).toHaveLength(12);

      const home = parseDocument(
        yield* fs.readFileString(routeFiles(project).pathname)
      );

      const earlierPlates = DomUtils.getElementsByTagName(
        "a",
        home.children
      ).filter(
        (link) =>
          postersByLocation.has(link.attribs.href ?? "") &&
          DomUtils.textContent(link.parent ?? [])
            .trimStart()
            .startsWith("Earlier plate:")
      );

      expect(earlierPlates).toHaveLength(3);

      for (const link of earlierPlates) {
        const images = DomUtils.getElementsByTagName("img", link.children);
        const [img] = images;
        const href = link.attribs.href ?? "";

        expect(images, href).toHaveLength(1);
        expect(img?.attribs.src, href).toBe(postersByLocation.get(href));
        expect(
          Number(img?.attribs.width) / Number(img?.attribs.height),
          href
        ).toBe(16 / 9);
      }

      const [latest] = DomUtils.getElementsByClassName(
        "video-player",
        home.children
      );

      expect(
        DomUtils.getElementsByTagName("button", latest?.children ?? [])[0]
          ?.attribs["aria-label"]
      ).toBe("Play: Plate 9c: electronics lid");
      expect(
        DomUtils.getElementsByTagName("img", latest?.children ?? [])[0]?.attribs
          .src
      ).toBe(
        "https://image.mux.com/MkDCG0078ZIDo9E4n6MUKYFrt4eNobpHNCe7orTAjRT8/thumbnail.webp?time=55"
      );
    }).pipe(Effect.provide(NodeServices.layer))
);

const privacyPatterns = [
  /\b(?:[a-z\d-]+\.)+(?:local(?:host)?|internal|lan|ts\.net)\b/iu,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/u,
  /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/iu,
  /\/(?:home|Users)\/[\w.-]+/u,
  /\b\d+\s+[a-z]+\s+(?:street|avenue|road|lane|drive|boulevard)\b/iu,
];

const flaggedLines = (
  path: string,
  body: string,
  patterns: readonly RegExp[]
) =>
  body
    .split("\n")
    .flatMap((line, index) =>
      patterns.some((pattern) => pattern.test(line))
        ? [`${path}:${index + 1}`]
        : []
    );

const scanProject = (patterns: readonly RegExp[]) =>
  Effect.gen(function* scanPages() {
    const fs = yield* FileSystem.FileSystem;
    const files = yield* fs.readDirectory(sourceRoot.pathname);

    const sources = yield* Effect.forEach(
      files.filter((file) => file.endsWith(".svx")),
      (file) =>
        fs
          .readFileString(new URL(file, sourceRoot).pathname)
          .pipe(
            Effect.map((body) =>
              flaggedLines(
                `.brain/resources/projects/parol6/${file}`,
                body,
                patterns
              )
            )
          )
    );

    const exports = yield* Effect.all(
      projectRoutes.map((route) =>
        fs
          .readFileString(routeFiles(route).pathname)
          .pipe(Effect.map((body) => flaggedLines(route, body, patterns)))
      )
    );

    return [...sources.flat(), ...exports.flat()];
  });

it.effect(
  "rejects private host and location shapes in PAROL6 source and output",
  () =>
    Effect.gen(function* checkPrivacyPatterns() {
      expect(yield* scanProject(privacyPatterns)).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer))
);

it.effect.skipIf(process.env.JOEL_BUILD_PRIVATE_NAMES === undefined)(
  "checks untracked fleet names (set JOEL_BUILD_PRIVATE_NAMES to enable)",
  () =>
    Effect.gen(function* checkFleetNames() {
      const fs = yield* FileSystem.FileSystem;
      const fixture = yield* Config.String("JOEL_BUILD_PRIVATE_NAMES");

      const names = (yield* fs.readFileString(fixture))
        .split("\n")
        .map((name) => name.trim())
        .filter((name) => name.length > 0);

      expect(names.length).toBeGreaterThan(0);

      const patterns = names.map(
        (name) =>
          new RegExp(
            `(?<![\\p{L}\\p{N}_])${name.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}_])`,
            "iu"
          )
      );

      expect(yield* scanProject(patterns)).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer))
);
