// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read the immutable static export for browser-independent checks.
import { readFileSync } from "node:fs";

import { Schema } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";
import { expect, it } from "vitest";

import channelsJson from "../../../.brain/data/channels.json" with { type: "json" };
import watchEvidenceJson from "../../../.brain/data/watch-evidence.json" with { type: "json" };
import watchJson from "../../../.brain/data/watch.json" with { type: "json" };
import redirectsJson from "../dist/redirects.json" with { type: "json" };
import { Channels } from "../scripts/page-schema.ts";
import { checkWatch, WatchEvidence, WatchRows } from "../scripts/watch-data.ts";
import { displayWatchDate } from "../scripts/watch-page.ts";
import baselinePlaylists from "./watch-playlists.json" with { type: "json" };

const channels = Schema.decodeSync(Channels)(channelsJson);

const watch = Schema.decodeUnknownSync(WatchRows)(watchJson);

const evidence = Schema.decodeSync(WatchEvidence)(watchEvidenceJson);

const redirects = new Map(Object.entries(redirectsJson));

it("checks the entire watch list against the retained feed and subscriber snapshot", () => {
  expect(() => {
    checkWatch(watch, channels, evidence);
  }).not.toThrow();
});

it("rejects a planted view count even when the rounded multiple is unchanged", () => {
  const [first, ...rest] = watch;

  if (first === undefined || first.views === null) {
    throw new Error("The regression needs a video with known views");
  }

  const { views } = first;
  expect(() => {
    checkWatch([{ ...first, views: views + 1 }, ...rest], channels, evidence);
  }).toThrow(`Watch views disagree with the feed for ${first.id}`);
});

it("rejects a planted multiple and a missing channel", () => {
  const [first, ...rest] = watch;
  const [channel] = channels;

  if (first === undefined || first.multiple === null || channel === undefined) {
    throw new Error("The regression needs a video with a known multiple");
  }

  const { multiple } = first;
  expect(() => {
    checkWatch(
      [{ ...first, multiple: multiple + 1 }, ...rest],
      channels,
      evidence
    );
  }).toThrow(
    `Watch multiple disagrees with views and subscribers for ${first.id}`
  );
  expect(() => {
    checkWatch(
      watch,
      [
        ...channels,
        {
          ...channel,
          slug: "unrepresented",
        },
      ],
      evidence
    );
  }).toThrow("Watch needs 1–6 picks for unrepresented; found 0");
});

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const documentFor = (file: string) =>
  parseDocument(readFileSync(new URL(file, exportRoot), "utf-8"));

type Card = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const checkPoster = (item: Card, pick: (typeof watch)[number]) => {
  const [button] = DomUtils.getElementsByTagName("button", item.children);
  expect(button?.attribs["aria-label"]?.trimEnd()).toBe(
    `Play: ${pick.title.trim()}`
  );
  const [thumbnail] = DomUtils.getElementsByTagName("img", item.children);
  expect(thumbnail?.attribs.width).toBe("320");
  expect(thumbnail?.attribs.height).toBe("180");
  expect(thumbnail?.attribs.alt).toContain(pick.title.trim());
  expect(thumbnail?.attribs.src).toBe(
    `https://i.ytimg.com/vi/${pick.id}/mqdefault.jpg`
  );
  expect(thumbnail?.attribs.loading).toBe("lazy");
};

it("exports every video in tier order with its exact title, views, channel and YouTube thumbnail", () => {
  const document = documentFor("watch/index.html");

  const lists = DomUtils.getElementsByClassName(
    "watch-cards",
    document.children
  );

  expect(lists).toHaveLength(4);
  const seen = new Set<string>();

  for (const [index, tier] of ["S", "A", "B", "C"].entries()) {
    const list = lists[index];

    if (list === undefined) {
      throw new Error(`Missing list for tier ${tier}`);
    }

    let previous = Number.POSITIVE_INFINITY;

    for (const item of DomUtils.getElementsByTagName("li", list.children)) {
      const anchors = DomUtils.getElementsByTagName("a", item.children).filter(
        ({ attribs }) => attribs["data-tier-for"] === undefined
      );

      const [video, channel, pattern] = anchors;
      const pick = watch.find(({ url }) => url === video?.attribs.href);

      if (pick === undefined || video === undefined) {
        throw new Error("Watch card must link to a retained video");
      }

      expect(pick.tier).toBe(tier);
      expect(pick.multiple ?? -1).toBeLessThanOrEqual(previous);
      expect(seen.has(pick.id)).toBe(false);
      previous = pick.multiple ?? -1;
      seen.add(pick.id);
      const [heading] = DomUtils.getElementsByTagName("h3", item.children);
      expect(heading && DomUtils.textContent(heading)).toBe(pick.title.trim());
      expect(DomUtils.textContent(video)).toBe("Watch on YouTube");
      expect(channel?.attribs.href).toBe(`/channels/${pick.channel}`);

      const target =
        pick.pattern === null
          ? null
          : (redirects.get(pick.pattern) ?? pick.pattern);

      expect(pattern?.attribs.href ?? null).toBe(target);
      const paragraphs = DomUtils.getElementsByTagName("p", item.children);
      const views = DomUtils.textContent(paragraphs.slice(2, 3));
      const date = displayWatchDate(pick.readDate);

      const exact =
        pick.views === null
          ? `Views on ${date}: not recorded`
          : `${pick.views.toLocaleString("en-US")} views on ${date}`;

      expect(views).toBe(
        pick.multiple === null
          ? exact
          : `${exact} · ${pick.multiple.toFixed(1)}× subs`
      );
      checkPoster(item, pick);
    }
  }

  expect(seen.size).toBe(watch.length);
});

it("gives every channel its own set of playable watch picks", () => {
  for (const { slug } of channels) {
    const document = documentFor(`channels/${slug}/index.html`);

    const cards = DomUtils.getElementsByClassName(
      "watch-cards",
      document.children
    );

    const links = DomUtils.getElementsByTagName("a", cards).filter(
      (link) => DomUtils.textContent(link) === "Watch on YouTube"
    );

    expect(links.map(({ attribs }) => attribs.href ?? "").toSorted()).toEqual(
      watch
        .filter((pick) => pick.channel === slug)
        .map(({ url }) => url)
        .toSorted()
    );
    expect(DomUtils.getElementsByTagName("button", cards)).toHaveLength(
      links.length
    );
  }
});

it("links to /watch from home and builds capped playlists in actual page order", () => {
  const home = documentFor("index.html");
  const homeLinks = DomUtils.getElementsByTagName("a", home.children);
  expect(
    homeLinks
      .filter(({ attribs }) => attribs.href === "/watch")
      .map((element) => DomUtils.textContent(element))
  ).toEqual(["Watch", "Ranked watch list"]);

  const document = documentFor("watch/index.html");

  const lists = DomUtils.getElementsByClassName(
    "watch-cards",
    document.children
  );

  const orderedIds = lists.map(({ children }) =>
    DomUtils.getElementsByTagName("a", children).flatMap(({ attribs }) => {
      const pick = watch.find(({ url }) => url === attribs.href);

      return pick === undefined ? [] : [pick.id];
    })
  );

  const links = DomUtils.getElementsByTagName("a", document.children);

  const playlists = links.filter(
    ({ attribs }) =>
      attribs.href?.startsWith("https://www.youtube.com/watch_videos?") === true
  );

  expect(playlists.map(({ attribs }) => attribs.href)).toEqual(
    baselinePlaylists
  );
  expect(playlists.map((link) => DomUtils.textContent(link))).toEqual([
    "Play the watch list",
    ...Array.from({ length: 4 }, () => "Play this tier on YouTube"),
  ]);
  expect(
    playlists.map(({ attribs }) =>
      new URL(attribs.href ?? "").searchParams.get("video_ids")?.split(",")
    )
  ).toEqual([orderedIds.flat(), ...orderedIds].map((ids) => ids.slice(0, 50)));
});
