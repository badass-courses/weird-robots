import { Schema } from "effect";

import { YouTubeVideoId } from "../src/video-source.ts";
import { channelPath, literal } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import { evidenceUrl } from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";
import type { WatchRow } from "./watch-data.ts";
import { displayWatchDate } from "./watch-page.ts";

const date = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u));

const nonnegative = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const chapter = Schema.Struct({
  at: Schema.String.check(Schema.isPattern(/^(?:\d+:)?\d{1,2}:[0-5]\d$/u)),
  title: Schema.NonEmptyString,
});

export const WatchMetadata = Schema.Struct({
  videos: Schema.Record(
    YouTubeVideoId,
    Schema.Struct({
      title: Schema.NonEmptyString,
      read: date,
      published: Schema.NullOr(date),
      views: Schema.NullOr(nonnegative),
      seconds: Schema.NullOr(nonnegative),
      chapters: Schema.Array(chapter),
    })
  ),
});

export type VideoSnapshots = typeof WatchMetadata.Type.videos;

const link = (label: string, href: string) => `[${literal(label)}](${href})`;

const tableLine = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;

const table = (head: readonly string[], rows: readonly (readonly string[])[]) =>
  [
    tableLine(head),
    tableLine(head.map(() => "---")),
    ...rows.map(tableLine),
  ].join("\n");

const viewCount = new Intl.NumberFormat("en-US");

const duration = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined) {
    return "Not recorded";
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = String(seconds % 60).padStart(2, "0");

  return hours === 0
    ? `${minutes}:${remainder}`
    : `${hours}:${String(minutes).padStart(2, "0")}:${remainder}`;
};

const watchMetadataRow = (
  row: WatchRow,
  snapshot: VideoSnapshots[string] | undefined
) => {
  const views = snapshot?.views ?? row.views;

  const viewsDate =
    snapshot?.views === null ? row.readDate : (snapshot?.read ?? row.readDate);

  const chapters = snapshot?.chapters ?? [];

  const markers = chapters.map(({ at, title }) =>
    link(`${at} ${title}`, evidenceUrl(row.id, at))
  );

  return [
    link(snapshot?.title ?? row.title, row.url),
    displayWatchDate(snapshot?.published ?? row.published),
    duration(snapshot?.seconds),
    views === null
      ? "Not recorded"
      : `${viewCount.format(views)} · ${displayWatchDate(viewsDate)}`,
    markers.length === 0 ? "Not recorded" : markers.join("; "),
    `<!-- video-patterns: ${row.id} -->`,
  ];
};

const breakdownPage = (
  channel: Channel,
  picks: readonly WatchRow[],
  snapshots: VideoSnapshots,
  episodes: readonly { readonly path: string; readonly title: string }[]
) => ({
  path: `${channelPath(channel)}/breakdown`,
  title: `${channel.creator.replace(/ \(above range\)$/u, "")}: channel breakdown`,
  found: "Nov 24, 2026",
  verbatim: true,
  body: [
    `${link("Channel profile", channelPath(channel))} · ${link("YouTube channel", channel.link)} · [Who uses which pattern](/patterns/by-creator)`,
    "## Channel card",
    `- **Subscribers:** ${literal(channel.subs)} (${literal(channel.found)})\n- **Growth:** ${literal(channel.growth)}\n- **Format:** ${literal(channel.format)}`,
    "## Channel tags",
    `<!-- channel-patterns: ${channel.slug} -->`,
    "A channel tag needs a channel-level source or two supporting videos. The table also shows tags for specific uploads.",
    ...(episodes.length === 0
      ? []
      : [
          "## Reviewed videos",
          episodes
            .map((episode) => `- ${link(episode.title, episode.path)}`)
            .join("\n"),
        ]),
    "## Sampled uploads",
    "These are saved long-form picks, not the full upload history. The dates describe the sample, not a regular publishing schedule. Lengths and chapter labels appear only when recorded. Chapter labels do not establish what the footage shows.",
    table(
      [
        "Video",
        "Published",
        "Length",
        "Views and read date",
        "Description chapters",
        "Video tags",
      ],
      picks
        .toSorted((a, b) => b.published.localeCompare(a.published))
        .map((row) => watchMetadataRow(row, snapshots[row.id]))
    ),
  ].join("\n\n"),
});

export const channelBreakdowns = (
  channels: readonly Channel[],
  picks: readonly WatchRow[],
  snapshots: VideoSnapshots,
  authored: readonly { readonly path: string; readonly title: string }[]
) =>
  channels.flatMap((channel) =>
    channel.slug === "sea2shed"
      ? []
      : [
          breakdownPage(
            channel,
            picks.filter((pick) => pick.channel === channel.slug),
            snapshots,
            authored.filter(({ path }) =>
              path.startsWith(`${channelPath(channel)}/breakdown/`)
            )
          ),
        ]
  );

const patterns: readonly string[] = [
  "few-videos",
  "product",
  "industry-voice",
  "series-arc",
  "numbered-series",
  "one-milestone-per-episode",
  "learning-in-public",
  "second-pass",
  "concrete-promise",
  "ai-and-hardware",
];

const cellUrls = (tags: TagRows, pattern: string, channel: Channel) => {
  const sources = tags.flatMap((tag) => {
    if (tag.channel !== channel.slug || tag.pattern !== pattern) {
      return [];
    }

    return [
      tag.video === null
        ? channelPath(channel)
        : evidenceUrl(tag.video, tag.at),
    ];
  });

  return [...new Set(sources)];
};

export const creatorPatternRows = (
  channels: readonly Channel[],
  tags: TagRows
) => {
  const additional = [...new Set(tags.map(({ pattern }) => pattern))]
    .filter((pattern) => !patterns.includes(pattern))
    .toSorted();

  const columns = [...patterns, ...additional];

  return channels
    .toSorted((a, b) => a.creator.localeCompare(b.creator, "en"))
    .map((channel) => ({
      creator: channel.creator,
      creatorSlug: channel.slug,
      url: `${channelPath(channel)}/breakdown`,
      cells: columns.map((pattern) => ({
        pattern,
        urls: cellUrls(tags, pattern, channel),
      })),
    }));
};
