// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read immutable output files in the export gate.
import { readFileSync } from "node:fs";

import { DomUtils, ElementType, parseDocument } from "htmlparser2";
import { expect, it } from "vitest";

import roster from "../../../.brain/data/channels.json" with { type: "json" };
import facts from "../dist/figures.json" with { type: "json" };
import data from "../dist/tiers.json" with { type: "json" };
import { exportFileFor } from "../scripts/og-contract.ts";
import { channelSlug, linkedVideo } from "../scripts/tier-badges.ts";
import {
  channelReason,
  initials,
  tierBoard,
  videoReason,
} from "../scripts/tier-board.ts";
import { deriveTiers, tierOrder } from "../scripts/tiers.ts";

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const readPage = (route: string) =>
  parseDocument(
    readFileSync(new URL(exportFileFor(route), exportRoot), "utf-8")
  );

const channels = new Map(roster.map(({ slug, link }) => [slug, link]));

const channelData = new Map(Object.entries(data.channels));

const videoData = new Map(Object.entries(data.videos));

const className = (value: string | undefined, name: string) =>
  value?.split(/\s+/u).includes(name) === true;

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const nextElement = (element: Element) => {
  let { next } = element;

  while (next?.type === ElementType.Text && next.data.trim() === "") {
    ({ next } = next);
  }

  return next?.type === ElementType.Tag ? next : undefined;
};

const assertBadge = (
  element: Element | undefined,
  kind: "channel" | "video",
  id: string,
  route: string
) => {
  const entry = (kind === "channel" ? channelData : videoData).get(id);
  const context = `${route}: ${kind}:${id}`;

  expect(entry, context).toBeDefined();

  if (entry?.tier === null) {
    expect(element?.attribs["data-tier-for"], context).not.toBe(
      `${kind}:${id}`
    );
  } else {
    expect(element?.attribs["data-tier-for"], context).toBe(`${kind}:${id}`);
    expect(element?.attribs["data-tier"], context).toBe(entry?.tier);
    expect(element?.attribs.href, context).toBe(
      kind === "channel" ? channelReason(id) : videoReason(id)
    );
  }
};

const youtubePicture = /^https:\/\/i\.ytimg\.com\/vi\/(?<id>[\w-]{11})\//u;

const muxPicture = /^https:\/\/image\.mux\.com\/(?<id>[a-z\d]+)\//iu;

const assertPlayer = (player: Element, route: string) => {
  const [img] = DomUtils.getElementsByTagName("img", player.children);
  const src = img?.attribs.src ?? "";

  if (src.startsWith("/")) {
    return;
  }

  const youtube = youtubePicture.exec(src)?.groups?.id;
  const mux = muxPicture.exec(src)?.groups?.id;
  const key = youtube ?? (mux === undefined ? undefined : `mux:${mux}`);

  expect(key, route).toBeDefined();
  assertBadge(nextElement(player), "video", key ?? "", route);
};

it("uses only letters and digits as initials, even after opening brackets", () => {
  expect(initials("I (Carve)")).toBe("IC");
  expect(initials("J [Builds]")).toBe("JB");
  expect(initials("  (  Sea 2 Shed ) ")).toBe("S2");
  expect(initials("[Établi] 桌")).toBe("É桌");
});

it("keeps the Unranked row when the sample cannot place a channel", () => {
  const result = tierBoard(
    roster,
    deriveTiers(roster, [], [], { overrides: [] }),
    []
  );

  expect(result.body).toContain('class="tier-mark" data-tier="Unranked"');
});

it("exports all ranked rows, all roster tiles and an anchor for each reason", () => {
  const { children } = readPage("/channels");
  const labels = DomUtils.getElementsByClassName("tier-mark", children);
  const tiles = DomUtils.getElementsByClassName("tier-tile", children);

  const ids = new Set(
    DomUtils.getElementsByTagName(() => true, children).map(
      ({ attribs }) => attribs.id
    )
  );

  const expectedLabels = [...channelData.values()].some(
    ({ tier }) => tier === null
  )
    ? [...tierOrder, "Unranked"]
    : tierOrder;

  expect(labels.map(DomUtils.textContent)).toEqual(expectedLabels);
  expect(tiles).toHaveLength(channels.size);
  expect(new Set(tiles.map(({ attribs }) => attribs["data-channel"]))).toEqual(
    new Set(channels.keys())
  );

  for (const tile of tiles) {
    const slug = tile.attribs["data-channel"] ?? "";
    const entry = channelData.get(slug);
    const [avatar] = DomUtils.getElementsByTagName("img", tile.children);
    const source = roster.find((row) => row.slug === slug);

    expect(entry, slug).toBeDefined();
    expect(tile.attribs.href, slug).toBe(channelReason(slug));
    expect(tile.attribs["aria-label"], slug).toContain(
      entry?.tier === null ? "Unranked" : `Tier ${entry?.tier}`
    );
    expect(avatar?.attribs.src, slug).toBe(source?.avatar);

    const row = tile.parent?.parent;

    const [label] =
      row?.type === ElementType.Tag
        ? DomUtils.getElementsByClassName("tier-mark", row.children)
        : [];

    expect(label?.attribs["data-tier"], slug).toBe(entry?.tier ?? "Unranked");
    expect(ids.has(`tier-${slug}`), slug).toBe(true);
  }

  for (const [id, entry] of videoData) {
    if (entry.tier !== null) {
      expect(ids.has(`tier-video-${id}`), id).toBe(true);
    }
  }
});

it("accounts for each exported channel and video reference with a linked tier badge or an unranked record", () => {
  let references = 0;

  for (const route of Object.keys(facts)) {
    const { children } = readPage(route);
    const mains = DomUtils.getElementsByTagName("main", children);

    const body = mains.flatMap((main) =>
      main.children.filter(
        (node) =>
          node.type !== ElementType.Tag ||
          node.attribs["aria-label"] !== "Breadcrumb"
      )
    );

    const slugForRoute = channelSlug(
      new URL(route, "https://weirdrobots.com"),
      channels
    );

    if (route === "/studio") {
      expect(DomUtils.getElementsByClassName("tier-badge", body)).toEqual([]);
      continue;
    }

    const [heading] = DomUtils.getElementsByTagName("h1", body);

    if (slugForRoute !== undefined && heading !== undefined) {
      assertBadge(nextElement(heading), "channel", slugForRoute, route);
    }

    for (const link of DomUtils.getElementsByTagName("a", body)) {
      const url = URL.parse(link.attribs.href ?? "", "https://weirdrobots.com");

      if (url === null || className(link.attribs.class, "tier-tile")) {
        continue;
      }

      const slug = channelSlug(url, channels);
      const video = linkedVideo(url);

      if (slug !== undefined) {
        assertBadge(nextElement(link), "channel", slug, route);
        references += 1;
      } else if (video !== undefined && /^[\w-]{11}$/u.test(video)) {
        assertBadge(nextElement(link), "video", video, route);
        references += 1;
      }
    }

    for (const player of DomUtils.getElementsByClassName(
      "video-player",
      mains
    )) {
      assertPlayer(player, route);
      references += 1;
    }

    for (const summary of DomUtils.getElementsByTagName("summary", mains)) {
      const slug = summary.attribs["data-channel"];

      if (slug !== undefined) {
        const badge = DomUtils.getElementsByTagName(
          () => true,
          summary.children
        ).find(({ attribs }) => attribs["data-tier-for"] !== undefined);

        assertBadge(badge, "channel", slug, route);
        references += 1;
      }
    }
  }

  expect(references).toBeGreaterThan(100);
});

it("makes a one-line override visible with its own reason and rejects an unknown slug", () => {
  const result = deriveTiers(roster, [], [], {
    overrides: [
      { slug: "sea2shed", tier: "F", why: "Joel’s sample placement" },
    ],
  });

  expect(result.channels.sea2shed).toMatchObject({
    tier: "F",
    joel: true,
    why: "Joel’s sample placement",
  });
  expect(() =>
    deriveTiers(roster, [], [], {
      overrides: [{ slug: "no-such-channel", tier: "A", why: "Not supported" }],
    })
  ).toThrow(/distinct roster slug/u);
});
