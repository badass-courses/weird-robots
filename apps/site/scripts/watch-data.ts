import { Schema } from "effect";

import { YouTubeVideoId } from "../src/video-source.ts";
import { subsCount } from "./channels.ts";
import type { Channel } from "./page-schema.ts";

export const tiers = ["S", "A", "B", "C"] as const;

const DateLabel = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u));

const Timestamp = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u)
);

const PatternPath = Schema.String.check(
  Schema.isPattern(/^\/patterns\/[a-z-]+$/u)
);

const Why = Schema.NonEmptyString.check(Schema.isPattern(/^[^\r\n]+$/u));

const FeedVideo = Schema.Struct({
  channel: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  published: DateLabel,
  views: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
});

export const WatchEvidence = Schema.Struct({
  readAt: Timestamp,
  videos: Schema.Record(YouTubeVideoId, FeedVideo),
});

export const WatchRows = Schema.Array(
  Schema.Struct({
    ...FeedVideo.fields,
    id: YouTubeVideoId,
    url: Schema.String,
    readDate: DateLabel,
    multiple: Schema.NullOr(
      Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
    ),
    tier: Schema.Literals(tiers),
    why: Why,
    pattern: Schema.NullOr(PatternPath),
  })
);

export type WatchRow = (typeof WatchRows.Type)[number];

const breakoutPatterns = new Set([
  "/patterns/series-arc",
  "/patterns/concrete-promise",
  "/patterns/ai-and-hardware",
  "/patterns/learning-in-public",
]);

export const watchDate = (readAt: string) => readAt.slice(0, 10);

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const rankWatch = (rows: readonly WatchRow[]) =>
  rows.toSorted(
    (a, b) =>
      tiers.indexOf(a.tier) - tiers.indexOf(b.tier) ||
      (b.multiple ?? -1) - (a.multiple ?? -1) ||
      a.id.localeCompare(b.id, "en-US")
  );

export const playlistUrl = (rows: readonly WatchRow[]) =>
  `https://www.youtube.com/watch_videos?video_ids=${rows
    .slice(0, 50)
    .map(({ id }) => id)
    .join(",")}`;

const checkTier = (
  row: WatchRow,
  ratio: number,
  editorialPicks: Set<string>
) => {
  const breakout =
    ratio >= 10 && row.pattern !== null && breakoutPatterns.has(row.pattern);

  if (
    breakout !== (row.tier === "S") ||
    (ratio >= 3 && row.tier !== "S" && row.tier !== "A")
  ) {
    throw new Error(`Watch tier disagrees with the rubric for ${row.id}`);
  }

  if (row.tier === "A" && ratio < 3) {
    if (row.pattern === null || editorialPicks.has(row.channel)) {
      throw new Error(
        `Watch tier A needs one best pattern example for ${row.channel}: ${row.id}`
      );
    }

    editorialPicks.add(row.channel);
  }
};

const checkSource = (
  row: WatchRow,
  source: typeof FeedVideo.Type | undefined,
  readDate: string
) => {
  if (source === undefined || source.views !== row.views) {
    throw new Error(
      `Watch views disagree with the feed for ${row.id}: ${row.views} instead of ${source?.views}`
    );
  }

  if (
    source.title !== row.title ||
    source.channel !== row.channel ||
    source.published !== row.published ||
    readDate !== row.readDate
  ) {
    throw new Error(`Watch metadata disagrees with the feed for ${row.id}`);
  }
};

export const checkWatch = (
  rows: readonly WatchRow[],
  channels: readonly Channel[],
  evidence: typeof WatchEvidence.Type
) => {
  const counts = new Map(
    channels.map((row) => [row.slug, subsCount(row.subs)])
  );

  const coverage = new Map<string, number>();
  const ids = new Set<string>();
  const editorialPicks = new Set<string>();

  if (
    rows.length < 60 ||
    rows.length > 100 ||
    rows.length !== Object.keys(evidence.videos).length
  ) {
    throw new Error("Watch needs 60–100 picks with one evidence row per video");
  }

  for (const row of rows) {
    const { id, channel, views, multiple, url } = row;
    const source = evidence.videos[id];
    const subs = counts.get(channel);

    if (subs === undefined || ids.has(id) || url !== videoUrl(id)) {
      throw new Error(`Invalid or duplicate watch entry: ${id} (${channel})`);
    }

    checkSource(row, source, watchDate(evidence.readAt));
    const ratio = views === null || subs <= 0 ? null : views / subs;
    const rounded = ratio === null ? null : Math.round(ratio * 10) / 10;

    if (multiple !== rounded) {
      throw new Error(
        `Watch multiple disagrees with views and subscribers for ${id}`
      );
    }

    checkTier(row, ratio ?? -1, editorialPicks);
    ids.add(id);
    coverage.set(channel, (coverage.get(channel) ?? 0) + 1);
  }

  for (const channel of counts.keys()) {
    const count = coverage.get(channel) ?? 0;

    if (count < 1 || count > 6) {
      throw new Error(`Watch needs 1–6 picks for ${channel}; found ${count}`);
    }
  }
};
