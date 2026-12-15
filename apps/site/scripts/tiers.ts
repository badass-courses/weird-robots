import { Schema } from "effect";

import type { Channel } from "./page-schema.ts";
import { patternConfidence } from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";
import type { WatchRow } from "./watch-data.ts";

export const tierOrder = ["S", "A", "B", "C", "D", "F"] as const;

export type Tier = (typeof tierOrder)[number];

export const tierColors: Readonly<Record<Tier, string>> = {
  S: "#ff7f7f",
  A: "#ffbf7f",
  B: "#ffdf7f",
  C: "#9fe19b",
  D: "#9acaff",
  F: "#d5b5fc",
};

export const TierInput = Schema.Struct({
  overrides: Schema.Array(
    Schema.Struct({
      slug: Schema.NonEmptyString,
      tier: Schema.Literals(tierOrder),
      why: Schema.NonEmptyString,
    })
  ),
});

export interface Placement {
  readonly tier: Tier | null;
  readonly why: string;
  readonly joel: boolean;
}

const seriesPatterns = new Set([
  "series-arc",
  "numbered-series",
  "one-milestone-per-episode",
]);

const channelInputs = (
  channel: Channel,
  tags: TagRows,
  watch: readonly WatchRow[]
) => {
  const tagged = tags.filter(
    (tag) => tag.channel === channel.slug && tag.pattern !== "ai-and-hardware"
  );

  const videoTags = tagged.filter((tag) => tag.video !== null);

  const patterns = [
    ...new Set(videoTags.map(({ pattern }) => pattern)),
  ].toSorted();

  const confidence = patterns.map((pattern) => ({
    pattern,
    confidence: patternConfidence(tags, pattern),
  }));

  const supported = confidence.filter(
    (item) => item.confidence !== "Hypothesis"
  ).length;

  const series = new Set(
    videoTags
      .filter((tag) => seriesPatterns.has(tag.pattern))
      .map(({ video }) => video)
  ).size;

  const sample = watch.filter((row) => row.channel === channel.slug);

  return {
    confidence,
    supported,
    series,
    channelTags: new Set(
      tagged
        .filter(({ level }) => level === "channel")
        .map(({ pattern }) => pattern)
    ).size,
    sample: sample.length,
    breakout: sample.some(({ tier }) => tier === "S"),
    standout: sample.some(({ tier }) => tier === "A"),
    subs: channel.subs,
    growth: channel.growth,
    format: channel.format,
    researchedOn: channel.found,
  };
};

const channelPlacement = (
  inputs: ReturnType<typeof channelInputs>
): Placement => {
  if (inputs.supported >= 2 && inputs.series >= 2 && inputs.breakout) {
    return {
      tier: "S",
      why: "Two or more supported patterns, at least two tagged series videos and an S-tier watch pick.",
      joel: false,
    };
  }

  if (inputs.supported >= 2 || (inputs.series >= 2 && inputs.breakout)) {
    return {
      tier: "A",
      why: "At least two supported patterns, or repeated series craft plus an S-tier watch pick.",
      joel: false,
    };
  }

  if (inputs.confidence.length > 0) {
    return {
      tier: "B",
      why: "At least one creation pattern has video evidence, but the stronger tier thresholds are not met.",
      joel: false,
    };
  }

  if (inputs.channelTags > 0 || inputs.breakout || inputs.standout) {
    return {
      tier: "C",
      why: "A channel tag or standout watch pick gives one place to start, but no creation pattern has video evidence here.",
      joel: false,
    };
  }

  return {
    tier: null,
    why: "The sample does not support a placement. This is not a low score.",
    joel: false,
  };
};

const placementWithOverride = (
  placement: Placement,
  override: (typeof TierInput.Type.overrides)[number] | undefined
): Placement =>
  override === undefined
    ? placement
    : { tier: override.tier, why: override.why, joel: true };

export const deriveTiers = (
  channels: readonly Channel[],
  tags: TagRows,
  watch: readonly WatchRow[],
  data: typeof TierInput.Type
) => {
  const overrides = new Map(data.overrides.map((entry) => [entry.slug, entry]));

  const videoIds = new Set([
    ...watch.map(({ id }) => id),
    ...tags.flatMap(({ video }) => (video === null ? [] : [video])),
  ]);

  const known = new Set([...channels.map(({ slug }) => slug), ...videoIds]);

  if (
    overrides.size !== data.overrides.length ||
    data.overrides.some(
      ({ slug, why }) =>
        !known.has(slug) || /[\r\n]/u.test(why) || why.trim() === ""
    )
  ) {
    throw new Error(
      "Tier overrides require a distinct roster slug or sampled video ID and a one-line reason"
    );
  }

  const channelRows = Object.fromEntries(
    channels.map((channel) => {
      const inputs = channelInputs(channel, tags, watch);

      const placement = placementWithOverride(
        channelPlacement(inputs),
        overrides.get(channel.slug)
      );

      return [channel.slug, { ...placement, inputs }];
    })
  );

  const samples = new Map(watch.map((row) => [row.id, row]));

  const videos = Object.fromEntries(
    [...videoIds].map((id) => {
      const row = samples.get(id);

      const inputs =
        row === undefined
          ? null
          : {
              tier: row.tier,
              views: row.views,
              multiple: row.multiple,
              pattern: row.pattern,
              researchedOn: row.readDate,
            };

      const placement: Placement =
        row?.views === null || row === undefined
          ? {
              tier: null,
              why: "No comparable view snapshot in the ranked watch sample.",
              joel: false,
            }
          : { tier: row.tier, why: row.why, joel: false };

      return [
        id,
        { ...placementWithOverride(placement, overrides.get(id)), inputs },
      ];
    })
  );

  return { channels: channelRows, videos, overrides: data.overrides };
};

export type TierData = ReturnType<typeof deriveTiers>;
