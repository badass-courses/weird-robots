import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Schema } from "effect";
import { DomUtils, ElementType, parseDocument } from "htmlparser2";

import metadataJson from "../../../.brain/data/channel-watch-metadata.json" with { type: "json" };
import channelsJson from "../../../.brain/data/channels.json" with { type: "json" };
import tagsJson from "../../../.brain/data/pattern-tags.json" with { type: "json" };
import watchEvidence from "../../../.brain/data/watch-evidence.json" with { type: "json" };
import { Channels } from "../scripts/page-schema.ts";
import {
  creatorPatternRows,
  WatchMetadata,
} from "../scripts/pattern-language.ts";
import type { TagRows } from "../scripts/pattern-tags.ts";
import {
  checkPatternTags,
  evidenceUrl,
  patternLink,
  patternConfidence,
  PatternTags,
} from "../scripts/pattern-tags.ts";

const tags = Schema.decodeUnknownSync(PatternTags)(tagsJson);

const channels = Schema.decodeUnknownSync(Channels)(channelsJson);

const metadata = Schema.decodeUnknownSync(WatchMetadata)(metadataJson).videos;

const watchSnapshot: Readonly<
  Record<string, { readonly title: string; readonly channel: string }>
> = watchEvidence.videos;

const creationPatterns = [
  "few-videos",
  "product",
  "industry-voice",
  "shorts",
  "series-arc",
  "numbered-series",
  "one-milestone-per-episode",
  "learning-in-public",
  "second-pass",
  "comments-to-build",
  "ask-the-audience-mid-build",
  "answer-the-comments-on-camera",
  "numbered-build-mailbag",
  "concrete-promise",
] as const;

const routes = new Set([
  ...creationPatterns.map(patternLink),
  "/patterns/ai-and-hardware",
]);

const seaVideo = tags.find(
  (tag) => tag.level === "video" && tag.channel === "sea2shed"
);

it("checks pattern and channel references, video IDs and quote limits", () => {
  if (seaVideo === undefined) {
    throw new Error("The worked example needs a Sea 2 Shed video tag");
  }

  expect(() => {
    checkPatternTags(tags, channels, routes);
  }).not.toThrow();
  expect(() => {
    checkPatternTags([{ ...seaVideo, pattern: "missing" }], channels, routes);
  }).toThrow(/Unknown pattern/u);
  expect(() => {
    checkPatternTags([{ ...seaVideo, channel: "missing" }], channels, routes);
  }).toThrow(/Unknown pattern or channel/u);
  expect(() => {
    checkPatternTags([{ ...seaVideo, video: null }], channels, routes);
  }).toThrow(/needs video evidence/u);
  expect(() => {
    checkPatternTags(
      [{ ...seaVideo, level: "channel", video: null }],
      channels,
      routes
    );
  }).toThrow(/needs channel evidence/u);
  expect(() =>
    Schema.decodeUnknownSync(PatternTags)([
      { ...seaVideo, quote: "word ".repeat(26).trim() },
    ])
  ).toThrow();
});

it("rejects episode tags without a verified package receipt or an in-range source timestamp", () => {
  const tag = tags.find((row) => row.from === "rea-video");

  if (tag === undefined) {
    throw new Error("Expected Sea 2 Shed episode evidence");
  }

  expect(() => {
    checkPatternTags([{ ...tag, video: "a-4_creator" }], channels, routes);
  }).toThrow(/episode receipt/u);
  expect(() => {
    checkPatternTags([{ ...tag, at: "59:59" }], channels, routes);
  }).toThrow(/inside its duration/u);
  expect(() => {
    checkPatternTags([{ ...tag, at: "00:00" }], channels, routes);
  }).toThrow(/not verified/u);
});

it("includes every tagged Sea 2 Shed pattern in the machine-readable creator matrix", () => {
  const sea = creatorPatternRows(channels, tags).find(
    ({ creatorSlug }) => creatorSlug === "sea2shed"
  );

  for (const tag of tags) {
    if (
      tag.channel === "sea2shed" &&
      tag.from === "rea-video" &&
      tag.video !== null
    ) {
      const cell = sea?.cells.find(({ pattern }) => pattern === tag.pattern);

      expect(cell?.urls, tag.pattern).toContain(evidenceUrl(tag.video, tag.at));
    }
  }
});

it("matches every title tag to a verbatim excerpt in the saved feed", () => {
  for (const tag of tags) {
    if (tag.from === "title" && tag.video !== null) {
      expect(watchSnapshot[tag.video]?.channel).toBe(tag.channel);
      expect(watchSnapshot[tag.video]?.title).toContain(tag.quote);
    }
  }
});

it("derives the confidence threshold from distinct video creators, never channel tags", () => {
  const pattern = "series-arc";

  const videoTag = (index: number): TagRows[number] => ({
    pattern,
    level: "video",
    channel: `test-creator-${index}`,
    video: `fixture000${index}`,
    at: null,
    quote: "Example build installment",
    from: "title",
    read: "2026-11-24",
  });

  const first = videoTag(0);
  const second = videoTag(1);
  const third = videoTag(2);
  const fourth = videoTag(3);

  const channelOnly = {
    ...first,
    level: "channel",
    channel: "test-channel-only",
    video: null,
    from: "channel-row",
  } satisfies TagRows[number];

  const repeatCreator = { ...first, video: "fixture0004" };
  const differentPattern = { ...fourth, pattern: "concrete-promise" };

  expect(patternConfidence([channelOnly], pattern)).toBe("Hypothesis");
  expect(patternConfidence([first, repeatCreator, channelOnly], pattern)).toBe(
    "Hypothesis"
  );
  expect(patternConfidence([first, second], pattern)).toBe("*");

  const threeCreators = [first, second, third, channelOnly, differentPattern];

  expect(patternConfidence(threeCreators, pattern)).toBe("*");
  expect(patternConfidence([...threeCreators, fourth], pattern)).toBe("**");
});

const readExport = Effect.fnUntraced(function* readExport(path: string) {
  const fs = yield* FileSystem.FileSystem;

  const url = new URL(
    `../../web/dist/client${path}/index.html`,
    import.meta.url
  );

  return parseDocument(yield* fs.readFileString(url.pathname));
});

const readMain = Effect.fnUntraced(function* readMain(path: string) {
  const { children } = yield* readExport(path);
  const [main] = DomUtils.getElementsByTagName("main", children);

  if (main === undefined) {
    throw new Error(`Missing exported route body: ${path}`);
  }

  return main;
});

it.effect(
  "exports all three Sea 2 Shed parts, figures, chapter links and the profile link",
  () =>
    Effect.gen(function* checkBreakdown() {
      const main = yield* readMain("/channels/sea2shed/breakdown");
      const [table] = DomUtils.getElementsByTagName("tbody", main.children);
      const rows = DomUtils.getElementsByTagName("tr", table?.children ?? []);

      expect(
        rows.map((row) =>
          DomUtils.getElementsByTagName("td", row.children)
            .slice(0, 4)
            .map((cell) =>
              DomUtils.textContent(
                cell.children.filter(
                  (node) =>
                    node.type !== ElementType.Tag ||
                    node.attribs["data-tier-for"] === undefined
                )
              )
            )
        )
      ).toEqual([
        ["1", "Sep 12, 2026", "20:32", "71,001"],
        ["2", "Oct 10, 2026", "18:20", "62,283"],
        ["3", "Nov 7, 2026", "26:50", "15,817"],
      ]);
      expect(
        DomUtils.getElementsByTagName("a", main.children)
          .filter((link) => /^\d+:\d{2}$/u.test(DomUtils.textContent(link)))
          .map(({ attribs }) => attribs.href)
          .flatMap((href) => (href?.includes("&t=") === true ? [href] : []))
      ).toHaveLength(17);
      const prose = DomUtils.textContent(main);

      expect(prose).toContain("7.108 cuts/min");
      expect(prose).toContain("8.292 cuts/min");
      expect(prose).toContain("8.869 cuts/min");
      expect(prose).toContain("voice share were not measured");
      expect(prose).toContain("our transcription");

      const profile = yield* readMain("/channels/sea2shed");

      expect(
        DomUtils.getElementsByTagName("a", profile.children).map(
          ({ attribs }) => attribs.href
        )
      ).toContain("/channels/sea2shed/breakdown");
    }).pipe(Effect.provide(NodeServices.layer))
);

it.effect("keeps roster notes out of every breakdown title", () =>
  Effect.gen(function* checkBreakdownTitles() {
    for (const { slug } of channels) {
      const { children } = yield* readExport(`/channels/${slug}/breakdown`);
      const [title] = DomUtils.getElementsByTagName("title", children);
      const text = title === undefined ? "" : DomUtils.textContent(title);

      expect(text, slug).toContain("breakdown");
      expect(text, slug).not.toContain("(above range)");
    }
  }).pipe(Effect.provide(NodeServices.layer))
);

it.effect("exports two pattern views with named evidence links", () =>
  Effect.gen(function* checkPatternViews() {
    const byCreator = yield* readMain("/patterns/by-creator");
    const byPattern = yield* readMain("/patterns/by-pattern");

    const creatorCards = DomUtils.getElementsByClassName(
      "pattern-card",
      byCreator.children
    );

    const patternCards = DomUtils.getElementsByClassName(
      "pattern-card",
      byPattern.children
    );

    expect(creatorCards).toHaveLength(channels.length);
    expect(patternCards).toHaveLength(routes.size);
    expect(DomUtils.textContent(byPattern)).toContain("Confidence: **");

    for (const view of [byCreator, byPattern]) {
      const links = DomUtils.getElementsByTagName("a", view.children);

      const labels = new Map(
        links.map((link) => [link.attribs.href, DomUtils.textContent(link)])
      );

      for (const tag of tags) {
        const href =
          tag.video === null
            ? `/channels/${tag.channel}/breakdown#channel-tags`
            : evidenceUrl(tag.video, tag.at);

        const label = labels.get(href);

        if (tag.video === null) {
          expect(label, href).toContain("Channel evidence:");
        } else {
          const title =
            metadata[tag.video]?.title ?? watchSnapshot[tag.video]?.title;

          expect(label, href).toBe(
            `${title}${tag.at === null ? "" : ` at ${tag.at}`}`
          );
        }
      }
    }

    const urls = new Set(
      DomUtils.getElementsByTagName("a", byCreator.children).map(
        ({ attribs }) => attribs.href
      )
    );

    for (const { slug } of channels) {
      expect(urls).toContain(`/channels/${slug}/breakdown`);
    }
  }).pipe(Effect.provide(NodeServices.layer))
);

it.effect(
  "combines both evidence levels and retains the public creator avatar",
  () =>
    Effect.gen(function* checkCombinedChip() {
      const main = yield* readMain("/patterns/by-creator");

      const cards = DomUtils.getElementsByClassName(
        "pattern-card",
        main.children
      );

      const brett = cards.find((card) =>
        DomUtils.textContent(card).startsWith("Build it with Brett")
      );

      expect(brett).toBeDefined();

      const chips = DomUtils.getElementsByClassName(
        "evidence-chip",
        brett?.children ?? []
      ).filter(({ attribs }) => attribs["data-pattern"] === "series-arc");

      const [chip] = chips;

      expect(chips).toHaveLength(1);
      expect(chip?.attribs["data-evidence"]).toBe("video channel");
      expect(DomUtils.textContent(chip?.children ?? [])).toContain(
        "** · 2 videos · 1 channel record"
      );

      const [avatar] = DomUtils.getElementsByTagName(
        "img",
        brett?.children ?? []
      );

      expect(avatar?.attribs.src).toBe(
        channels.find(({ slug }) => slug === "builditwithbrett")?.avatar
      );
      expect(avatar?.attribs.alt).toBe("Build it with Brett avatar");
    }).pipe(Effect.provide(NodeServices.layer))
);

it.effect("exports every roster breakdown and its recorded metadata", () =>
  Effect.gen(function* checkChannelCoverage() {
    for (const { slug } of channels) {
      const path = `/channels/${slug}/breakdown`;
      const page = yield* readMain(path);
      const profile = yield* readMain(`/channels/${slug}`);

      const [body] = DomUtils.getElementsByTagName("tbody", page.children);

      const videoRows = DomUtils.getElementsByTagName(
        "tr",
        body?.children ?? []
      );

      expect(videoRows.length).toBeGreaterThanOrEqual(1);
      expect(videoRows.length).toBeLessThanOrEqual(6);

      for (const videoRow of videoRows) {
        const [video] = DomUtils.getElementsByTagName("a", videoRow.children);

        const url = new URL(video?.attribs.href ?? "https://www.youtube.com/");

        const id = url.searchParams.get("v") ?? "";
        const snapshot = metadata[id];

        expect(watchSnapshot[id]?.channel, id).toBe(slug);

        if (snapshot !== undefined && video !== undefined) {
          const chapterCell = DomUtils.getElementsByTagName(
            "td",
            videoRow.children
          ).at(4);

          const links = DomUtils.getElementsByTagName(
            "a",
            chapterCell?.children ?? []
          ).filter(({ attribs }) => attribs["data-tier-for"] === undefined);

          expect(DomUtils.textContent(video), id).toBe(snapshot.title);
          expect(
            links.map(({ attribs }) => attribs.href),
            id
          ).toEqual(snapshot.chapters.map(({ at }) => evidenceUrl(id, at)));
        }
      }

      expect(
        DomUtils.getElementsByTagName("a", profile.children).map(
          ({ attribs }) => attribs.href
        )
      ).toContain(path);
    }
  }).pipe(Effect.provide(NodeServices.layer))
);
