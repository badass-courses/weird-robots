import { Schema } from "effect";

import episodeReceipts from "../../../.brain/data/episode-evidence.json" with { type: "json" };
import { YouTubeVideoId } from "../src/video-source.ts";
import { literal } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import { videoUrl } from "./watch-data.ts";

const slug = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
);

export const PatternTags = Schema.Array(
  Schema.Struct({
    pattern: slug,
    level: Schema.Literals(["channel", "video"]),
    channel: slug,
    video: Schema.NullOr(YouTubeVideoId),
    at: Schema.NullOr(
      Schema.String.check(
        Schema.isPattern(/^(?:\d+:)?\d{1,2}:[0-5]\d(?:\.\d{1,3})?$/u)
      )
    ),
    quote: Schema.String.check(
      Schema.isPattern(/^(?:\S+(?:[ \t]+\S+){0,24})?$/u)
    ),
    observation: Schema.optionalKey(Schema.NonEmptyString),
    from: Schema.Literals([
      "title",
      "description",
      "chapters",
      "captions",
      "pinned-comment",
      "rea-video",
      "video-review",
      "channel-row",
    ]),
    read: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)),
  })
);

export type TagRows = typeof PatternTags.Type;

export const patternLink = (pattern: string) => `/patterns/${pattern}`;

export const patternCreatorCount = (tags: TagRows, pattern: string) =>
  new Set(
    tags.flatMap((tag) =>
      tag.pattern === pattern && tag.level === "video" ? [tag.channel] : []
    )
  ).size;

export const patternConfidence = (tags: TagRows, pattern: string) => {
  const count = patternCreatorCount(tags, pattern);

  if (count >= 4) {
    return "**";
  }

  return count >= 2 ? "*" : "Hypothesis";
};

const episodes = new Map(Object.entries(episodeReceipts));

const checkEvidenceText = (tag: TagRows[number]) => {
  const observation = tag.from === "video-review";

  if (
    observation
      ? tag.observation === undefined || tag.quote !== ""
      : tag.observation !== undefined || tag.quote === ""
  ) {
    throw new Error(
      `Expected an observation or a verbatim quote, not both: ${tag.pattern}`
    );
  }
};

const evidenceText = (tag: TagRows[number]) => tag.observation ?? tag.quote;

const checkEpisodeTag = (tag: TagRows[number], key: string) => {
  const episode = tag.video === null ? undefined : episodes.get(tag.video);

  if (
    episode === undefined ||
    tag.level !== "video" ||
    tag.channel !== episode.channel ||
    tag.at === null ||
    timestampSeconds(tag.at) >= episode.durationSeconds
  ) {
    throw new Error(
      `rea-video tag needs an episode receipt and a timestamp inside its duration: ${key}`
    );
  }

  if (!episode.timestamps.includes(tag.at)) {
    throw new Error(`Timestamp not verified in the episode evidence: ${key}`);
  }
};

export const checkPatternTags = (
  tags: TagRows,
  channels: readonly Channel[],
  routes: ReadonlySet<string>
) => {
  const channelRows = new Map(
    channels.map((channel) => [channel.slug, channel])
  );

  const owners = new Map<string, string>();
  const keys = new Set<string>();

  for (const tag of tags) {
    const route = patternLink(tag.pattern).split("#")[0] ?? "";
    const channel = channelRows.get(tag.channel);

    checkEvidenceText(tag);

    const key = [
      tag.pattern,
      tag.channel,
      tag.video,
      tag.at,
      evidenceText(tag),
    ].join("\n");

    if (!routes.has(route) || channel === undefined || keys.has(key)) {
      throw new Error(`Unknown pattern or channel, or duplicate tag: ${key}`);
    }

    keys.add(key);

    if (tag.from === "rea-video" || tag.from === "video-review") {
      checkEpisodeTag(tag, key);
    }

    if (tag.level === "video") {
      if (
        tag.video === null ||
        tag.from === "channel-row" ||
        (tag.from === "chapters" && tag.at === null)
      ) {
        throw new Error(`Video tag needs video evidence: ${key}`);
      }

      const owner = owners.get(tag.video);

      if (owner !== undefined && owner !== tag.channel) {
        throw new Error(`Video tag has conflicting channels: ${key}`);
      }

      owners.set(tag.video, tag.channel);
    } else {
      const supportingVideos = new Set(
        tags.flatMap((other) =>
          other.channel === tag.channel &&
          other.pattern === tag.pattern &&
          other.level === "video" &&
          other.video !== null
            ? [other.video]
            : []
        )
      );

      const channelEvidence =
        tag.from === "channel-row" &&
        Object.values(channel).some((field) => field.includes(tag.quote));

      if (
        tag.video !== null ||
        tag.at !== null ||
        (!channelEvidence && supportingVideos.size < 2)
      ) {
        throw new Error(
          `Channel tag needs channel evidence or two tagged videos: ${key}`
        );
      }
    }
  }
};

const patternNames = new Map([
  ["series-arc", "Series arc with stakes"],
  ["ai-and-hardware", "AI and hardware"],
]);

export const patternName = (pattern: string) =>
  patternNames.get(pattern) ??
  pattern
    .replaceAll("-", " ")
    .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());

const timestampSeconds = (at: string) =>
  at.split(":").reduce((total, part) => 60 * total + Number(part), 0);

export const evidenceUrl = (video: string, at: string | null) =>
  videoUrl(video) +
  (at === null ? "" : `&t=${Math.floor(timestampSeconds(at))}s`);

const escapeQuote = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const sourceLabels = new Map([
  ["rea-video", "our transcription"],
  ["video-review", "video review"],
]);

export const evidenceLabel = (source: TagRows[number]["from"]) =>
  sourceLabels.get(source) ?? source;

const renderEvidence = (
  tag: TagRows[number],
  channels: ReadonlyMap<string, Channel>
) => {
  const creator = escapeQuote(
    channels.get(tag.channel)?.creator ?? tag.channel
  );

  const source =
    tag.video === null
      ? `<a href="/channels/${tag.channel}">channel row</a>`
      : `<a href="${escapeQuote(evidenceUrl(tag.video, tag.at))}">${evidenceLabel(tag.from)}${tag.at === null ? "" : ` at ${tag.at}`}</a>`;

  const evidence =
    tag.observation === undefined
      ? `<blockquote><p>${escapeQuote(tag.quote)}</p></blockquote>`
      : `<p>${escapeQuote(tag.observation)}</p>`;

  return `<p><a href="/channels/${tag.channel}/breakdown">${creator}</a> · ${source} · ${tag.read}</p>\n\n${evidence}`;
};

export const renderPatternTags = (
  body: string,
  tags: TagRows,
  channelRows: readonly Channel[]
) => {
  const channels = new Map(channelRows.map((row) => [row.slug, row]));

  return body
    .replaceAll(
      /<!-- pattern-confidence: (?<pattern>[a-z0-9-]+) -->/gu,
      (_, pattern: string) =>
        `Confidence: ${literal(patternConfidence(tags, pattern))}`
    )
    .replaceAll(
      /<!-- channel-patterns: (?<channel>[a-z0-9-]+) -->/gu,
      (_, channel: string) =>
        tags
          .flatMap((tag) =>
            tag.channel === channel && tag.level === "channel"
              ? [
                  `- [${patternName(tag.pattern)}](${patternLink(tag.pattern)}): “${literal(tag.quote)}” ([channel row](/channels/${tag.channel}))`,
                ]
              : []
          )
          .join("\n") || "No channel-level tag recorded."
    )
    .replaceAll(
      /<!-- pattern-evidence: (?<pattern>[a-z0-9-]+) -->/gu,
      (_, pattern: string) =>
        tags
          .flatMap((tag) =>
            tag.pattern === pattern ? [renderEvidence(tag, channels)] : []
          )
          .join("\n\n")
    )
    .replaceAll(
      /<!-- video-patterns: (?<video>[a-zA-Z0-9_-]{11}) -->/gu,
      (_, video: string) =>
        tags
          .flatMap((tag) =>
            tag.video === video
              ? [
                  `[${patternName(tag.pattern)}](${patternLink(tag.pattern)}): [${literal(tag.observation ?? `“${tag.quote}”`)}](${evidenceUrl(video, tag.at)}) (${evidenceLabel(tag.from)})`,
                ]
              : []
          )
          .join("; ") || "—"
    );
};
