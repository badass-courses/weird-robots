import { DateTime } from "effect";

import { channelPath, literal } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import type { WatchRow } from "./watch-data.ts";
import { playlistUrl, rankWatch, tiers } from "./watch-data.ts";

export const watchPath = "/watch";

const tierLabels = {
  S: "Watch first",
  A: "Standouts",
  B: "Representative episodes",
  C: "One thing to watch for",
};

const rubric = [
  "**S:** At least 10×, with a series arc with stakes, a concrete promise (a price, spec or transformation), learning in public, or the AI and hardware subject field.",
  "**A:** At least 3×, or the best example of a research pattern on its channel.",
  "**B:** A solid episode that shows the channel’s usual format.",
  "**C:** Worth a look for one specific thing, named on the card.",
];

export const displayWatchDate = (date: string) =>
  DateTime.formatUtc(DateTime.makeUnsafe(date), {
    dateStyle: "medium",
    locale: "en-US",
  });

const viewFormat = new Intl.NumberFormat("en-US");

const card = (row: WatchRow, channel: Channel) => {
  const date = displayWatchDate(row.readDate);

  const views =
    row.views === null
      ? `Views on ${date}: not recorded`
      : `${viewFormat.format(row.views)} views on ${date}`;

  const multiple =
    row.multiple === null ? "" : ` · ${row.multiple.toFixed(1)}× subs`;

  const pattern =
    row.pattern === null
      ? ""
      : `\n\n    [${row.pattern === "/patterns/ai-and-hardware" ? "Field" : "Pattern"}: ${row.pattern.slice("/patterns/".length).replaceAll("-", " ")}](${row.pattern})`;

  const title = literal(row.title.trim()).replaceAll('"', "&quot;");
  const player = `<video-player provider="youtube" video-id="${row.id}" title="${title}"></video-player>`;

  return `-   ### ${literal(row.title)}\n\n    ${player}\n\n    [Watch on YouTube](${row.url})\n\n    [${literal(channel.creator)}](${channelPath(channel)}) · Published ${displayWatchDate(row.published)}\n\n    ${views}${multiple}\n\n    ${literal(row.why)}${pattern}`;
};

export const channelWatch = (rows: readonly WatchRow[], channel: Channel) =>
  rankWatch(rows.filter((row) => row.channel === channel.slug))
    .map((row) => card(row, channel))
    .join("\n\n");

export const watchPage = (
  rows: readonly WatchRow[],
  channels: readonly Channel[],
  found: string
) => {
  const videos = rankWatch(rows);
  const bySlug = new Map(channels.map((row) => [row.slug, row]));

  const sections = tiers.map((tier) => {
    const picks = videos.filter((row) => row.tier === tier);

    const cards = picks.map((row) => {
      const channel = bySlug.get(row.channel);

      if (channel === undefined) {
        throw new Error(`No watch channel for ${row.id}`);
      }

      return card(row, channel);
    });

    return `## ${tier} · ${tierLabels[tier]}\n\n[Play this tier on YouTube](${playlistUrl(picks)})\n\n${cards.join("\n\n")}`;
  });

  return {
    path: watchPath,
    title: "The maker watch list",
    preview: {
      kind: "Maker research",
      detail: "Long-form builds, ranked by their reach and what to watch for.",
      art: "/art/reel-light.webp",
    },
    found,
    body: [
      `${rows.length} long-form picks across ${channels.length} channels: workshop builds, machining, robots and AI hardware. Each pick tells you what to watch for.`,
      `[Play the watch list](${playlistUrl(videos)}) · First 50 picks in page order`,
      "## How the tiers work",
      "This is an early ranking based on public YouTube numbers and the [research patterns](/patterns). A shot-by-shot structure study will refine it.",
      ...rubric,
      "The multiple is views divided by the channel’s recorded subscriber count. Tiers use the unrounded ratio. Within each tier, the highest displayed multiple comes first; unrecorded multiples come last.",
      ...sections,
    ].join("\n\n"),
  };
};
