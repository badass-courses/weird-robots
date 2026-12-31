// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read immutable output files in a synchronous export test.
import { existsSync, readFileSync, readdirSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { Schema } from "effect";
import { DomUtils, ElementType, parseDocument } from "htmlparser2";

import shops from "../../../.brain/data/shops.json" with { type: "json" };
import builtFacts from "../dist/figures.json" with { type: "json" };
import webMcpData from "../dist/web-mcp-data.json" with { type: "json" };
import {
  checkEvidence,
  evidenceFromNodes,
  evidenceOf,
} from "../scripts/figures.ts";
import {
  exportFileFor as fileFor,
  verifySocialHead,
  verifySocialPng,
} from "../scripts/og-contract.ts";

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const channelSources = new URL(
  "../../../.brain/resources/wiki/channels/",
  import.meta.url
);

it("exports a versioned social preview and matching PNG for every route", () => {
  for (const route of Object.keys(builtFacts)) {
    const html = readFileSync(new URL(fileFor(route), exportRoot), "utf-8");
    const image = verifySocialHead(route, html);

    verifySocialPng(
      image,
      readFileSync(new URL(image.pathname.slice(1), exportRoot))
    );
  }
});

const read = (path: string) => readFileSync(new URL(path, exportRoot), "utf-8");

it("pairs each shop in the comparison with its dated inventory and the same video cue", () => {
  const index = parseDocument(read(fileFor("/shops")));
  const rows = DomUtils.getElementsByTagName("tbody", index.children);

  const links = DomUtils.getElementsByTagName("a", rows).flatMap(
    ({ attribs }) =>
      attribs["data-tier-for"] === undefined ? [attribs.href] : []
  );

  expect(shops).toHaveLength(13);
  expect(links).toEqual(
    shops.flatMap(({ slug, source }) => [`/shops/${slug}`, source])
  );

  for (const { slug, source } of shops) {
    const route = `/shops/${slug}`;
    const page = parseDocument(read(fileFor(route)));
    const main = DomUtils.getElementsByTagName("main", page.children);

    expect(DomUtils.textContent(main), route).toContain("Dec 31, 2026");
    expect(
      DomUtils.getElementsByTagName("a", main).map(
        ({ attribs }) => attribs.href
      ),
      route
    ).toContain(source);
  }
});

it("links the four existing channel profiles and their shops both ways", () => {
  for (const [shop, channel] of [
    ["aaed-musa", "aaedmusa"],
    ["will-cogley", "willcogley"],
    ["blondihacks", "blondihacks"],
    ["clough42", "clough42"],
  ]) {
    expect(read(fileFor(`/shops/${shop}`))).toContain(
      `href="/channels/${channel}"`
    );
    expect(read(fileFor(`/channels/${channel}`))).toContain(
      `href="/shops/${shop}"`
    );
  }
});

it("links the workshop accounts together and keeps Joel’s profiles in his bio", () => {
  const home = parseDocument(read("index.html"));

  const project = DomUtils.getElementsByTagName("p", home.children).filter(
    (node) => DomUtils.textContent(node).includes("@weird_robots")
  );

  const bio = DomUtils.getElementsByClassName(
    "home-about-links",
    home.children
  );

  expect(project).toHaveLength(1);
  expect(
    DomUtils.getElementsByTagName("a", project).map(({ attribs }) => [
      attribs.href,
      attribs.rel,
    ])
  ).toEqual([
    ["https://www.youtube.com/@weird_robots", "me noopener"],
    ["https://x.com/weird_robots", "me noopener"],
    ["https://github.com/badass-courses/weird-robots", "noopener"],
  ]);
  expect(
    DomUtils.getElementsByTagName("a", bio).map((a) => a.attribs.href)
  ).toEqual(
    expect.arrayContaining([
      "https://www.youtube.com/@JoelHooks",
      "https://x.com/joelhooks",
      "https://github.com/joelhooks",
    ])
  );
});

it("publishes canonical, accessible visual descriptions and working notebook links", () => {
  expect(read("robots.txt").trim()).toBe(
    "Sitemap: https://weirdrobots.com/sitemap.xml"
  );
  const guide = read("llms.txt");
  expect(guide).toContain("https://weirdrobots.com/visuals.md");
  expect(guide).toContain("https://weirdrobots.com/visuals.json");
  const markdown = read("visuals.md");

  const parse = Schema.decodeUnknownSync(
    Schema.Array(
      Schema.Struct({
        route: Schema.String,
        page: Schema.String,
        json: Schema.String,
        card: Schema.String,
        alt: Schema.NonEmptyString,
        briefDigest: Schema.String,
      })
    )
  );

  const index = parse(JSON.parse(read("visuals.json")));
  expect(index.map(({ route }) => route)).toEqual(
    Object.keys(builtFacts).toSorted()
  );
  expect(new Set(index.map(({ card }) => new URL(card).search)).size).toBe(
    index.length
  );

  for (const brief of index) {
    const html = read(fileFor(brief.route));
    expect(html, brief.route).not.toContain("joel.build");
    expect(html, brief.route).not.toContain("webmcp-origin-trial");
    expect(brief.page).toBe(`https://weirdrobots.com${brief.route}`);
    expect(markdown).toContain(brief.json);
    expect(
      JSON.parse(read(new URL(brief.json).pathname.slice(1)))
    ).toMatchObject(brief);

    if (html.includes("notebook-spot")) {
      const document = parseDocument(html);

      const paragraph = DomUtils.getElementsByTagName(
        "p",
        document.children
      ).find(
        (node) =>
          DomUtils.getElementsByTagName("picture", node.children).length > 0
      );

      expect(paragraph, brief.route).toBeDefined();

      if (paragraph) {
        expect(DomUtils.textContent(paragraph), brief.route).not.toContain(
          "]("
        );
      }
    }
  }
});

it("exports the entire wiki as indexable HTML with exact figures and source URLs", () => {
  const files = readdirSync(exportRoot, { recursive: true, encoding: "utf-8" });

  expect(files.filter((file) => file.endsWith(".html")).toSorted()).toEqual(
    Object.keys(builtFacts).map(fileFor).toSorted()
  );

  for (const [route, facts] of Object.entries(builtFacts)) {
    const html = readFileSync(new URL(fileFor(route), exportRoot), "utf-8");
    const document = parseDocument(html);
    const mains = DomUtils.getElementsByTagName("main", document.children);

    const robots = DomUtils.getElementsByTagName("meta", document.children)
      .filter((meta) => meta.attribs.name === "robots")
      .map((meta) => meta.attribs.content);

    expect(robots, route).toEqual([]);
    expect(
      DomUtils.getElementsByTagName("video", document.children),
      route
    ).toEqual([]);
    expect(
      DomUtils.getElementsByTagName("iframe", document.children),
      route
    ).toHaveLength(route === "/studio" ? 3 : 0);
    expect(mains, route).toHaveLength(1);
    expect(DomUtils.getElementsByTagName("h1", mains), route).toHaveLength(1);

    const body = mains.flatMap((main) =>
      main.children.filter(
        (node) =>
          !(
            node.type === ElementType.Tag &&
            node.name === "nav" &&
            node.attribs["aria-label"] === "Breadcrumb"
          )
      )
    );

    checkEvidence(route, facts, evidenceFromNodes(body));

    const players = DomUtils.findAll(
      (element) =>
        element.attribs.class?.split(/\s+/u).includes("video-player") === true,
      body
    ).filter(
      (player) =>
        route !== "/studio" ||
        DomUtils.getElementsByTagName("iframe", player.children).length === 0
    );

    const assertLoopPoster = (
      player: ReturnType<typeof DomUtils.getElementsByTagName>[number]
    ) => {
      const silent =
        player.attribs.class?.includes("video-player-loop-silent") ?? false;

      const images = DomUtils.getElementsByTagName("img", player.children);
      const [poster] = images;

      const buttons = DomUtils.getElementsByTagName("button", player.children);

      expect(buttons, `${route}: loop poster controls`).toHaveLength(
        silent ? 1 : 2
      );
      expect(
        images,
        `${route}: loop poster must have one prerendered poster`
      ).toHaveLength(1);
      expect(poster?.attribs.loading, route).toBe("eager");
      expect(poster?.attribs.src, route).toMatch(
        /^(?:\/[a-z\d/_-]+\.(?:webp|jpg|jpeg|png)|https:\/\/image\.mux\.com\/[^/]+\/thumbnail\.webp(?:\?time=[\d.]+)?)$/u
      );

      if (silent) {
        expect(Number(poster?.attribs.width), route).toBeGreaterThan(0);
        expect(Number(poster?.attribs.height), route).toBeGreaterThan(0);
      } else {
        expect(
          Number(poster?.attribs.width) / Number(poster?.attribs.height),
          route
        ).toBe(16 / 9);
      }

      return player.attribs["data-mux-id"] === undefined
        ? poster?.attribs.src
        : `https://image.mux.com/${player.attribs["data-mux-id"]}/thumbnail.webp`;
    };

    const posters = players.map((player) => {
      if (player.attribs.class?.includes("video-player-loop") === true) {
        return assertLoopPoster(player);
      }

      const buttons = DomUtils.getElementsByTagName("button", player.children);
      const images = DomUtils.getElementsByTagName("img", buttons);
      const [poster] = images;

      const loading =
        poster?.attribs.src?.startsWith("https://image.mux.com/") === true
          ? "eager"
          : "lazy";

      expect(buttons, `${route}: video play button`).toHaveLength(1);
      expect(
        images,
        `${route}: video must have one prerendered poster`
      ).toHaveLength(1);
      expect(poster?.attribs.loading, route).toBe(loading);
      expect(poster?.attribs.src, route).toMatch(
        /^https:\/\/(?:image\.mux\.com\/[^/]+\/thumbnail\.webp(?:\?time=[\d.]+)?|i\.ytimg\.com\/vi\/[\w-]{11}\/mqdefault\.jpg)$/u
      );
      expect(
        Number(poster?.attribs.width) / Number(poster?.attribs.height),
        route
      ).toBe(16 / 9);

      return poster?.attribs.src;
    });

    const muxIds = DomUtils.getElementsByTagName("a", body).flatMap(
      ({ attribs }) =>
        /^https:\/\/(?:stream|image)\.mux\.com\/(?<id>[a-z\d]+)\//iu
          .exec(attribs.href ?? "")
          ?.slice(1) ?? []
    );

    for (const id of muxIds) {
      expect(
        posters.some(
          (url) =>
            url?.startsWith(`https://image.mux.com/${id}/thumbnail.webp`) ===
            true
        ),
        route
      ).toBe(true);
    }
  }
});

it("publishes each authored video breakdown with discovery links and a social preview", () => {
  const routes = readdirSync(channelSources, {
    recursive: true,
    encoding: "utf-8",
  }).flatMap((file) =>
    /^[^/]+\/breakdown\/[^/]+\.svx$/u.test(file)
      ? [`/channels/${file.slice(0, -".svx".length)}`]
      : []
  );

  const sitemap = readFileSync(new URL("sitemap.xml", exportRoot), "utf-8");
  const guide = readFileSync(new URL("llms.txt", exportRoot), "utf-8");

  expect(routes.length).toBeGreaterThan(0);

  for (const route of routes) {
    const channel = route.slice(0, route.lastIndexOf("/"));
    const parent = readFileSync(new URL(fileFor(channel), exportRoot), "utf-8");

    const html = readFileSync(new URL(fileFor(route), exportRoot), "utf-8");
    const article = parseDocument(html);

    const image = verifySocialHead(route, html);

    verifySocialPng(
      image,
      readFileSync(new URL(image.pathname.slice(1), exportRoot))
    );

    const headings = DomUtils.getElementsByTagName("h2", article.children).map(
      (heading) => DomUtils.textContent(heading)
    );

    expect(parent, route).toContain(`href="${route}"`);
    expect(sitemap, route).toContain(
      `<loc>https://weirdrobots.com${route}</loc>`
    );
    expect(guide, route).toContain(`](https://weirdrobots.com${route})`);
    expect(headings.slice(0, 3), route).toEqual([
      "Build and payoff",
      "Patterns",
      "What to borrow",
    ]);
  }
});

it("keeps the original seven reviewed videos linked from home", () => {
  const home = readFileSync(new URL(fileFor("/"), exportRoot), "utf-8");

  const originalReviews = [
    "/channels/artisanmakes/breakdown/93kHCza6eFY",
    "/channels/blondihacks/breakdown/wWwrWKtFH0g",
    "/channels/cinema-mechanics/breakdown/-rKncoNMLlY",
    "/channels/hyperspacepirate/breakdown/9-Bq0iL6F8w",
    "/channels/hyperspacepirate/breakdown/R29G3hUiZnU",
    "/channels/robert-skinner/breakdown/HHRPS41m8eU",
    "/channels/robert-skinner/breakdown/mKsrxO2bM0c",
  ];

  for (const route of originalReviews) {
    expect(home, route).toContain(`href="${route}"`);
  }
});

it("does not assume makers' pronouns in reviewed episode breakdowns or observations", () => {
  const genderedPronoun = /\b(?:he|she|his|her|him|hers|himself|herself)\b/iu;

  const reviewedRoutes = Object.keys(builtFacts).filter((route) =>
    /^\/channels\/[^/]+\/breakdown\/[^/]+$/u.test(route)
  );

  expect(reviewedRoutes.length).toBeGreaterThan(0);

  for (const route of reviewedRoutes) {
    const html = readFileSync(new URL(fileFor(route), exportRoot), "utf-8");

    const main = DomUtils.getElementsByTagName(
      "main",
      parseDocument(html).children
    );

    expect(main, route).toHaveLength(1);
    expect(DomUtils.textContent(main), route).not.toMatch(genderedPronoun);
  }

  const observations = webMcpData.videos.flatMap((video) =>
    "observation" in video ? [{ text: video.observation, url: video.url }] : []
  );

  expect(observations.length).toBeGreaterThan(0);

  for (const { text, url } of observations) {
    expect(text, url).not.toMatch(genderedPronoun);
  }
});

it("links every exported top-level section and both pattern views from the home page", () => {
  const origin = "https://weirdrobots.com";

  const home = parseDocument(
    readFileSync(new URL(fileFor("/"), exportRoot), "utf-8")
  );

  const mains = DomUtils.getElementsByTagName("main", home.children);

  const links = new Set(
    DomUtils.getElementsByTagName("a", mains).flatMap(({ attribs }) => {
      const url = URL.parse(attribs.href ?? "", origin);

      return url?.origin === origin ? [url.pathname.replace(/\/$/u, "")] : [];
    })
  );

  expect(links.has("/mcp")).toBe(true);

  const sections = Object.keys(builtFacts).filter(
    (route) =>
      /^\/[^/]+$/u.test(route) ||
      /^\/patterns\/by-(?:creator|pattern)$/u.test(route)
  );

  for (const section of sections) {
    expect(
      links.has(section),
      `${section} is not linked from /. The home page must reach every top-level section. Fix: add a link in .brain/resources/projects/hub.svx`
    ).toBe(true);
  }
});

it("links the Weird Robots notebook and the first bench session from home", () => {
  const html = readFileSync(new URL(fileFor("/"), exportRoot), "utf-8");
  const document = parseDocument(html);
  const links = DomUtils.getElementsByTagName("a", document.children);
  expect(
    links.some(
      (link) =>
        link.attribs.href === "/studio" &&
        DomUtils.textContent(link) === "Weird Robots"
    )
  ).toBe(true);
  expect(
    links.some(
      (link) => link.attribs.href === "/projects/eyeball/four-bar-linkage"
    )
  ).toBe(true);
});

it("exports the studio essay and its lazy YouTube embeds without JavaScript", () => {
  const html = readFileSync(new URL(fileFor("/studio"), exportRoot), "utf-8");
  const document = parseDocument(html);
  const main = DomUtils.getElementsByTagName("main", document.children);
  const frames = DomUtils.getElementsByTagName("iframe", main);
  const ids = ["IeNjttIZtzo", "-Cd_JmKG1SM", "WBT-z_-OPhw"];

  expect(DomUtils.textContent(DomUtils.getElementsByTagName("h1", main))).toBe(
    "Weird Robots"
  );
  expect(DomUtils.textContent(main)).toContain("Miller would love it.");
  expect(DomUtils.textContent(main)).not.toContain("Research date:");
  expect(frames.map(({ attribs }) => attribs.src)).toEqual(
    ids.map((id) => `https://www.youtube-nocookie.com/embed/${id}`)
  );

  for (const frame of frames) {
    expect(frame.attribs.loading).toBe("lazy");

    const fallback = DomUtils.getElementsByTagName("a", main).find(
      (link) => DomUtils.textContent(link) === frame.attribs.title
    );

    expect(fallback?.attribs.href).toBe(
      frame.attribs.src?.replace(
        "https://www.youtube-nocookie.com/embed/",
        "https://www.youtube.com/watch?v="
      )
    );
  }

  expect(
    DomUtils.getElementsByTagName("meta", document.children).find(
      ({ attribs }) => attribs.property === "og:description"
    )?.attribs.content
  ).toBe("Studio: Can I get a ping-pong ball to give me the side-eye?");
});

it("exports related references with inline YouTube players and fallback links", () => {
  const html = readFileSync(
    new URL("references/index.html", exportRoot),
    "utf-8"
  );

  const document = parseDocument(html);

  const players = DomUtils.getElementsByClassName(
    "video-player",
    document.children
  );

  expect(DomUtils.textContent(document.children)).toContain(
    "Research date: Nov 26, 2026"
  );
  expect(
    DomUtils.getElementsByTagName("img", players).map(
      ({ attribs }) => attribs.src
    )
  ).toEqual([
    "https://i.ytimg.com/vi/IeNjttIZtzo/mqdefault.jpg",
    "https://i.ytimg.com/vi/-Cd_JmKG1SM/mqdefault.jpg",
  ]);
  expect(
    DomUtils.getElementsByTagName("a", document.children)
      .filter((link) => DomUtils.textContent(link) === "Watch on YouTube")
      .map(({ attribs }) => attribs.href)
  ).toEqual([
    "https://www.youtube.com/watch?v=IeNjttIZtzo",
    "https://www.youtube.com/watch?v=-Cd_JmKG1SM",
  ]);
});

it("exports an about-me aside with Joel's avatar on the home page only", () => {
  const home = parseDocument(
    readFileSync(new URL(fileFor("/"), exportRoot), "utf-8")
  );

  const [about] = DomUtils.getElementsByClassName("home-about", home.children);
  const [avatar] = DomUtils.getElementsByTagName("img", about?.children ?? []);

  const links = DomUtils.getElementsByTagName("a", about?.children ?? []).map(
    ({ attribs }) => attribs.href
  );

  expect(about?.name).toBe("aside");
  expect(avatar?.attribs.src).toBe("/joel-avatar.jpg");
  expect(
    readFileSync(new URL("joel-avatar.jpg", exportRoot)).byteLength
  ).toBeGreaterThan(0);
  expect(links).toContain("https://x.com/joelhooks");

  const maker = parseDocument(
    readFileSync(new URL(fileFor("/maker"), exportRoot), "utf-8")
  );

  expect(DomUtils.getElementsByClassName("home-about", maker.children)).toEqual(
    []
  );
});

it("rejects an altered figure and a URL that differs only by case", () => {
  const baseline = evidenceOf(
    '<p>265K </p><a href="https://www.youtube.com/@Sea2Shed">YouTube</a>'
  );

  expect(() => {
    checkEvidence(
      "/test",
      baseline,
      evidenceOf(
        '<p>266K </p><a href="https://www.youtube.com/@sea2shed">YouTube</a>'
      )
    );
  }).toThrow(/265K.*Sea2Shed.*266K.*sea2shed/u);
});

it("publishes plain-text .md twins only for the Ratcam course pages", () => {
  const lessons = [
    "/projects/ratcam",
    "/projects/ratcam/make-him-look-at-you",
    "/projects/ratcam/write-down-who-yours-is",
    "/projects/ratcam/draw-him-flat",
    "/projects/ratcam/model-sheet",
  ];

  for (const route of lessons) {
    const html = read(fileFor(route));
    const md = read(`${route.slice(1)}.md`);

    expect(html, route).not.toContain("FOR THE AGENT");
    expect(html, route).not.toContain("The learner judges every picture");
    expect(html, route).not.toContain("NEEDS:");
    expect(html, route).not.toContain("PICTURE NEEDED");
    expect(md, route).toContain("<!-- FOR THE AGENT -->");
    expect(md, route).not.toContain("<nav");
    expect(md, route).not.toContain("<figure");
    expect(md, route).not.toContain("<video-player");
    expect(md, route).not.toContain("<blockquote");
    expect(md, route).not.toContain("<span");
  }

  for (const missing of [
    "index.md",
    "projects/moth-concierge.md",
    "projects/ratcam/making-of.md",
    "projects/ratcam/draw-his-faces.md",
    "projects/ratcam/draw-his-faces/index.html",
  ]) {
    expect(existsSync(new URL(missing, exportRoot)), missing).toBe(false);
  }

  expect(read("projects/ratcam.md")).toContain("[Video:");
  expect(read("projects/ratcam.md")).toContain("[Picture:");
  expect(read("projects/ratcam/model-sheet.md")).toContain("#a19183");
  expect(read("projects/ratcam/model-sheet.md")).toContain("```json");
  expect(read("projects/ratcam/model-sheet.md")).toContain("sheet/index.md");
  expect(read(fileFor("/projects/ratcam/model-sheet"))).not.toContain(
    "What's on our nine pages"
  );
  expect(read(fileFor("/projects/ratcam/make-him-look-at-you"))).not.toContain(
    "Linked from"
  );
  expect(
    read(fileFor("/projects/ratcam/write-down-who-yours-is"))
  ).not.toContain("Linked from");
  expect(read(fileFor("/projects/ratcam/draw-him-flat"))).not.toContain(
    "Linked from"
  );
  expect(read(fileFor("/projects/ratcam/model-sheet"))).not.toContain(
    "Linked from"
  );

  const guide = read("llms.txt");

  const order = lessons.map((route) =>
    guide.indexOf(`https://weirdrobots.com${route}.md`)
  );

  expect(order.every((position) => position > 0)).toBe(true);
  expect(order).toEqual([...order].toSorted((left, right) => left - right));
  expect(guide).not.toContain("/projects/ratcam/draw-his-faces");
  expect(guide).not.toContain("/projects/ratcam/build-a-bust");
  expect(guide).not.toContain("/projects/ratcam/keep-him-himself");
  expect(guide).not.toContain("/projects/ratcam/give-him-a-room");
});
