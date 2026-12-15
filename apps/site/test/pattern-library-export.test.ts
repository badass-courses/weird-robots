// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read the immutable client export in this synchronous test.
import { existsSync, readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import libraryJson from "../../../.brain/data/pattern-library.json" with { type: "json" };
import pages from "../dist/pages.json" with { type: "json" };
import {
  exportFileFor,
  verifySocialHead,
  verifySocialPng,
} from "../scripts/og-contract.ts";
import {
  examplePath,
  libraryPatternPath,
  PatternLibrary,
} from "../scripts/pattern-library.ts";
import { wikiToolBindings } from "../src/wiki-tools.ts";

const library = Schema.decodeUnknownSync(PatternLibrary)(libraryJson);

const output = new URL("../../web/dist/client/", import.meta.url);

const load = (file: string) => readFileSync(new URL(file, output), "utf-8");

const html = (path: string) => load(exportFileFor(path));

const navigate = (path: string) => parseDocument(html(path));

const linksByRoute = new Map<string, ReadonlySet<string | undefined>>();

const hrefs = (path: string) => {
  const existing = linksByRoute.get(path);

  if (existing !== undefined) {
    return existing;
  }

  const links = new Set(
    DomUtils.getElementsByTagName("a", navigate(path).children).map(
      ({ attribs }) => attribs.href
    )
  );

  linksByRoute.set(path, links);

  return links;
};

it("exports every data pattern and example with a discoverable PNG and reciprocal, contextual links", () => {
  const sitemap = load("sitemap.xml");
  const guide = load("llms.txt");
  const inventory = new Map(pages.map((page) => [page.path, page]));

  const routes = [
    ...library.patterns.map(({ slug }) => libraryPatternPath(slug)),
    ...library.earlierResearch.map(({ slug }) => libraryPatternPath(slug)),
    ...library.examples.map(({ id }) => examplePath(id)),
    "/patterns",
    "/examples",
  ];

  expect(routes.length).toBeGreaterThan(2);
  expect(html("/patterns")).toContain(`Research date: ${library.reviewedOn}`);

  for (const route of routes) {
    const article = html(route);
    const image = verifySocialHead(route, article);
    verifySocialPng(
      image,
      readFileSync(new URL(image.pathname.slice(1), output))
    );
    expect(sitemap, route).toContain(
      `<loc>https://weirdrobots.com${route}</loc>`
    );
    expect(guide, route).toContain(`](https://weirdrobots.com${route})`);
    expect(article, route).toContain("Linked from");
  }

  const checkIncoming = (target: string, source: string, phrase: string) => {
    const entry = inventory
      .get(target)
      ?.related.find(({ url }) => url === source);

    expect(entry?.context, `${source} links to ${target}`).toContain(phrase);
  };

  for (const { slug, up, down, status, councilNote } of library.patterns) {
    const route = libraryPatternPath(slug);
    expect(hrefs("/patterns"), slug).toContain(route);
    expect(
      DomUtils.getElementsByTagName("h2", navigate(route).children)
        .map(DomUtils.textContent)
        .slice(0, 8),
      slug
    ).toEqual([
      "Context",
      "Problem",
      "Solution",
      "Consequences",
      "Larger patterns",
      "Smaller patterns",
      "Examples",
      "Scale",
    ]);

    expect(html(route), slug).toContain(
      status === "pattern" ? " · Pattern" : " · Hypothesis"
    );
    expect(html(route), slug).not.toContain("Awaiting the council.");

    if (councilNote !== undefined) {
      expect(html(route), slug).toContain("Council note");
      expect(DomUtils.textContent(navigate(route)), slug).toContain(
        councilNote
      );
    }

    for (const target of [...up, ...down]) {
      expect(hrefs(route), slug).toContain(libraryPatternPath(target));
    }
  }

  for (const { id, video, t, creator, channel, patterns } of library.examples) {
    const route = examplePath(id);
    const breakdown = `/channels/${channel}/breakdown/${video}`;
    const outgoing = hrefs(route);
    expect(hrefs("/examples"), id).toContain(route);
    const watch = `https://www.youtube.com/watch?v=${video}`;
    expect(outgoing, id).toContain(t === null ? watch : `${watch}&t=${t}s`);

    if (t === null) {
      expect(html(route), id).toContain("read the title on YouTube");
      expect(html(route), id).not.toContain("t=null");
    }

    for (const target of [
      `/channels/${creator}`,
      `/channels/${channel}/breakdown`,
      breakdown,
    ]) {
      expect(outgoing, id).toContain(target);
      expect(hrefs(target), id).toContain(route);
      checkIncoming(route, target, "Read the evidence note for");
    }

    checkIncoming(breakdown, route, "Read the video breakdown");

    for (const pattern of patterns) {
      const target = libraryPatternPath(pattern);
      expect(outgoing, id).toContain(target);
      expect(hrefs(target), id).toContain(route);
      checkIncoming(target, route, "See this example under");
    }
  }

  for (const page of pages) {
    for (const { url } of page.related) {
      expect(inventory.has(url), `${page.path} Linked from ${url}`).toBe(true);
      expect(hrefs(page.path), page.path).toContain(url);
    }
  }
});

it("exports permanent redirect rules that resolve to published pages and headings", () => {
  const rules = load("_redirects");
  const sitemap = load("sitemap.xml");

  for (const { slug, target } of library.redirects) {
    const from = libraryPatternPath(slug);
    expect(rules).toContain(`${from} ${target} 301`);
    expect(existsSync(new URL(exportFileFor(from), output))).toBe(false);
    expect(sitemap).not.toContain(`<loc>https://weirdrobots.com${from}</loc>`);
    const [path = "", anchor] = target.split("#");
    const page = navigate(path);

    expect(DomUtils.getElementsByTagName("main", page.children)).toHaveLength(
      1
    );

    if (anchor !== undefined) {
      expect(DomUtils.getElementById(anchor, page.children)).not.toBeNull();
    }
  }
});

it.effect("reads the language and every library detail through WebMCP", () =>
  Effect.gen(function* checkLibraryTool() {
    const { execute } = wikiToolBindings.read_pattern_library;
    const index = yield* Effect.promise(() => execute({}));
    expect(index).toMatchObject({ page: { url: "/patterns" } });

    const routes = [
      ...library.patterns.map(({ slug }) => libraryPatternPath(slug)),
      ...library.examples.map(({ id }) => examplePath(id)),
    ];

    yield* Effect.forEach(
      routes,
      (path) =>
        Effect.promise(() => execute({ path })).pipe(
          Effect.tap((result) =>
            Effect.sync(() => {
              expect(result, path).toMatchObject({ page: { url: path } });
            })
          )
        ),
      { discard: true }
    );
  })
);
