import { Schema } from "effect";

import { YouTubeVideoId } from "../src/video-source.ts";
import { violation } from "./content-rule-violation.ts";
import { ResearchDate } from "./page-schema.ts";

export const patternScales = [
  "channel",
  "series",
  "episode",
  "scene",
  "shot",
] as const;

const Slug = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
);

const PatternStatus = Schema.Literals(["pattern", "hypothesis"]);

const Pattern = Schema.Struct({
  slug: Slug,
  name: Schema.NonEmptyString,
  scale: Schema.Literals(patternScales),
  context: Schema.NonEmptyString,
  problem: Schema.NonEmptyString,
  solution: Schema.NonEmptyString,
  consequences: Schema.NonEmptyString,
  up: Schema.Array(Slug),
  down: Schema.Array(Slug),
  status: PatternStatus,
  confirms: Schema.optionalKey(Schema.NonEmptyString),
  councilNote: Schema.optionalKey(Schema.NonEmptyString),
  note: Schema.optionalKey(Schema.NonEmptyString),
});

const sentenceSegments = new Intl.Segmenter("en", { granularity: "sentence" });

const Paraphrase = Schema.NonEmptyString.check(
  Schema.makeFilter((text) =>
    !text.includes("\n") &&
    !text.includes("\r") &&
    text.trim().length > 0 &&
    [...sentenceSegments.segment(text.replaceAll("Ep. ", "Episode "))]
      .length === 1
      ? undefined
      : "Expected one sentence of paraphrase"
  )
);

const Receipt = Schema.Struct({
  paraphrase: Schema.optionalKey(Paraphrase),
  lead: Schema.optionalKey(Schema.Boolean),
  sequence: Schema.optionalKey(Slug),
  shot: Schema.optionalKey(
    Schema.Literals(["narration", "frames", "breakdown"])
  ),
});

const exampleFields = {
  id: Slug,
  video: YouTubeVideoId,
  creator: Slug,
  channel: Slug,
  paraphrase: Paraphrase,
  patterns: Schema.NonEmptyArray(Slug),
  receipts: Schema.optionalKey(Schema.Record(Slug, Receipt)),
};

const Example = Schema.Union([
  Schema.Struct({
    ...exampleFields,
    surface: Schema.Literal("title"),
    t: Schema.Null,
  }),
  Schema.Struct({
    ...exampleFields,
    surface: Schema.Literal("transcript"),
    t: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
]);

const Redirect = Schema.Struct({
  slug: Slug,
  target: Schema.String.check(
    Schema.isPattern(/^\/[a-z0-9-]+(?:\/[a-z0-9_-]+)*(?:#[a-z0-9-]+)?$/iu)
  ),
});

export const PatternLibrary = Schema.Struct({
  reviewedOn: ResearchDate,
  patterns: Schema.Array(Pattern),
  examples: Schema.Array(Example),
  corpus: Schema.Array(YouTubeVideoId),
  redirects: Schema.Array(Redirect),
  earlierResearch: Schema.Array(
    Schema.Struct({ slug: Slug, reason: Schema.NonEmptyString })
  ),
});

export type Library = typeof PatternLibrary.Type;

export type LibraryExample = typeof Example.Type;

export type LibraryPattern = typeof Pattern.Type;

export const libraryPatternPath = (slug: string) => `/patterns/${slug}`;

export const examplePath = (id: string) => `/examples/${id}`;

export const libraryRedirects = (library: Library) =>
  new Map(
    library.redirects.map(({ slug, target }) => [
      libraryPatternPath(slug),
      target,
    ])
  );

type EvidenceInput = Pick<LibraryPattern, "slug" | "scale">;

type ReviewReceipt = typeof Receipt.Type;

const countsForShot = (examples: readonly LibraryExample[], slug: string) =>
  examples.some(
    (example) =>
      example.surface === "transcript" &&
      example.receipts?.[slug]?.shot !== undefined
  );

const countsForSeries = (examples: readonly LibraryExample[], slug: string) => {
  const sequences = new Map<string, Set<string>>();

  for (const example of examples) {
    const sequence = example.receipts?.[slug]?.sequence;

    if (sequence !== undefined) {
      const videos = sequences.get(sequence) ?? new Set<string>();
      videos.add(example.video);
      sequences.set(sequence, videos);
    }
  }

  return [...sequences.values()].some((videos) => videos.size >= 2);
};

const meetsScaleFloor = (
  group: readonly LibraryExample[],
  { scale, slug }: EvidenceInput
) => {
  switch (scale) {
    case "channel": {
      return new Set(group.map(({ video }) => video)).size >= 2;
    }

    case "series": {
      return countsForSeries(group, slug);
    }

    case "shot": {
      return countsForShot(group, slug);
    }

    case "episode":
    case "scene": {
      return true;
    }

    default: {
      const unknownScale: never = scale;
      throw new Error(`Unhandled pattern scale ${String(unknownScale)}`);
    }
  }
};

export const evidenceStatus = (
  pattern: EvidenceInput,
  examples: readonly LibraryExample[],
  corpus: ReadonlySet<string>
) => {
  const groups = new Map<string, LibraryExample[]>();

  for (const example of examples) {
    if (
      corpus.has(example.video) &&
      example.receipts?.[pattern.slug]?.lead !== true &&
      example.patterns.includes(pattern.slug)
    ) {
      const group = groups.get(example.channel) ?? [];
      group.push(example);
      groups.set(example.channel, group);
    }
  }

  const makers = new Set<string>();

  for (const group of groups.values()) {
    const [first] = group;

    if (
      first !== undefined &&
      group.every(({ creator }) => creator === first.creator) &&
      meetsScaleFloor(group, pattern)
    ) {
      makers.add(first.creator);
    }
  }

  const status: typeof PatternStatus.Type =
    makers.size >= 2 ? "pattern" : "hypothesis";

  return { status, count: makers.size };
};

interface KnownPages {
  readonly creators: ReadonlySet<string>;
  readonly channels: ReadonlySet<string>;
  readonly reviewedVideos: ReadonlySet<string>;
  readonly videos: ReadonlyMap<string, string>;
  readonly legacy: ReadonlySet<string>;
  readonly reserved: ReadonlySet<string>;
}

export const libraryProblems = (library: Library, known: KnownPages) => {
  const problems: ReturnType<typeof violation>[] = [];

  const add = (what: string, why: string, fix: string) => {
    problems.push(
      violation(what, why, `${fix} in .brain/data/pattern-library.json.`)
    );
  };

  const unique = (ids: readonly string[], field: string) => {
    const seen = new Set<string>();

    for (const id of ids) {
      if (seen.has(id)) {
        add(
          `Duplicate ${field} ${id}.`,
          "Library links must resolve unambiguously.",
          "Keep one entry per identifier"
        );
      }

      seen.add(id);
    }
  };

  const patterns = new Map(
    library.patterns.map((pattern) => [pattern.slug, pattern])
  );

  const earlier = new Set(library.earlierResearch.map(({ slug }) => slug));
  const corpus = new Set(library.corpus);
  const retired = new Set(library.redirects.map(({ slug }) => slug));
  const examples = new Map<string, LibraryExample[]>();

  unique(
    library.patterns.map(({ slug }) => slug),
    "pattern slug"
  );
  unique(
    library.examples.map(({ id }) => id),
    "example id"
  );
  unique(
    library.earlierResearch.map(({ slug }) => slug),
    "earlier research slug"
  );

  for (const { slug } of library.earlierResearch) {
    if (!known.legacy.has(slug) || patterns.has(slug)) {
      add(
        `Invalid earlier research slug ${slug}.`,
        "Earlier research must link to a retained legacy page outside the library.",
        "Remove the stale entry or use the retained page slug"
      );
    }
  }

  unique(
    library.redirects.map(({ slug }) => slug),
    "retired slug"
  );
  unique(library.corpus, "reviewed corpus video");

  for (const slug of retired) {
    if (!known.legacy.has(slug) || patterns.has(slug) || earlier.has(slug)) {
      add(
        `Invalid retired slug ${slug}.`,
        "Only a legacy route outside the library and earlier research may redirect.",
        "Correct the disposition"
      );
    }
  }

  for (const slug of known.legacy) {
    if (!patterns.has(slug) && !earlier.has(slug) && !retired.has(slug)) {
      add(
        `Unlisted legacy pattern ${slug}.`,
        "Retained pages must be discoverable from the language index.",
        "Add a library record, an earlierResearch entry or a redirect"
      );
    }
  }

  const checkReceipts = (example: LibraryExample) => {
    const receipts: Readonly<Record<string, ReviewReceipt>> =
      example.receipts ?? {};

    for (const [slug, receipt] of Object.entries(receipts)) {
      if (!example.patterns.includes(slug)) {
        add(
          `Example ${example.id} has an unlinked receipt for ${slug}.`,
          "Review receipts belong to a linked pattern.",
          "Correct the evidence slug"
        );
      }

      if (
        receipt.shot !== undefined &&
        (example.surface !== "transcript" ||
          (receipt.shot === "breakdown" &&
            !known.reviewedVideos.has(example.video)))
      ) {
        add(
          `Example ${example.id} has an unsupported shot receipt for ${slug}.`,
          "Shot evidence requires a timed anchor, and a breakdown receipt needs an authored review.",
          "Correct the evidence surface or review receipt"
        );
      }
    }
  };

  const checkExamples = () => {
    const ownerByChannel = new Map<string, string>();

    for (const example of library.examples) {
      const { id, video, creator, channel } = example;
      const watchChannel = known.videos.get(video);

      if (watchChannel === undefined) {
        add(
          `Example ${id} names unknown video ${video}.`,
          "Examples must use a video in .brain/data/watch.json.",
          "Choose a retained watch video"
        );
      } else if (watchChannel !== channel) {
        add(
          `Example ${id} puts ${video} on channel ${channel}, not ${watchChannel}.`,
          "The channel link must point to the video's channel.",
          "Use the channel recorded in watch.json"
        );
      }

      if (!known.creators.has(creator)) {
        add(
          `Example ${id} names unknown creator ${creator}.`,
          "Readers need a creator page for this example.",
          "Use a known creator slug"
        );
      }

      if (!known.channels.has(channel)) {
        add(
          `Example ${id} names unknown channel ${channel}.`,
          "Readers need a channel breakdown for this example.",
          "Use a known channel slug"
        );
      }

      if (!corpus.has(video)) {
        add(
          `Example ${id} names video ${video} outside the reviewed corpus.`,
          "The council only accepts reviewed source videos.",
          "Use a corpus video"
        );
      }

      const previousCreator = ownerByChannel.get(channel);

      if (previousCreator !== undefined && previousCreator !== creator) {
        add(
          `Example ${id} gives channel ${channel} both ${previousCreator} and ${creator} as its maker.`,
          "A channel evidence group needs one canonical maker.",
          "Use the same creator slug for the channel's examples"
        );
      }

      ownerByChannel.set(channel, creator);
      checkReceipts(example);
      unique(example.patterns, `patterns target on example ${id}:`);

      for (const slug of example.patterns) {
        if (!patterns.has(slug)) {
          add(
            `Example ${id} has dangling patterns slug ${slug}.`,
            "Pattern links must resolve to library records.",
            "Add the pattern or correct the slug"
          );
        } else if (
          watchChannel === channel &&
          known.channels.has(channel) &&
          known.creators.has(creator)
        ) {
          const supporting = examples.get(slug) ?? [];
          supporting.push(example);
          examples.set(slug, supporting);
        }
      }
    }
  };

  const checkPatterns = () => {
    for (const pattern of library.patterns) {
      const { slug, status } = pattern;

      if (known.reserved.has(slug)) {
        add(
          `Pattern ${slug} collides with a browser route.`,
          "Pattern pages cannot replace a built-in route.",
          "Choose another pattern slug"
        );
      }

      for (const [direction, reverse] of [
        ["up", "down"],
        ["down", "up"],
      ] as const) {
        unique(pattern[direction], `${direction} target on pattern ${slug}:`);

        for (const target of pattern[direction]) {
          const other = patterns.get(target);

          if (other === undefined) {
            add(
              `Pattern ${slug} has dangling ${direction} slug ${target}.`,
              "Pattern links must resolve to library records.",
              "Add the pattern or correct the slug"
            );
          } else if (target === slug || !other[reverse].includes(slug)) {
            add(
              `Pattern ${slug} ${direction} ${target} is not mirrored by a distinct ${target} ${reverse} ${slug}.`,
              "Larger and smaller pattern links must agree in both directions.",
              "Correct both ends of the link"
            );
          }
        }
      }

      const supporting = examples.get(slug) ?? [];

      const { status: expected, count } = evidenceStatus(
        pattern,
        supporting,
        corpus
      );

      if (supporting.length === 0) {
        add(
          `Pattern ${slug} has no valid examples.`,
          "Every library record needs a watch example, even a hypothesis.",
          "Add a sourced example or retain the page as earlier research"
        );
      }

      if (status !== expected) {
        add(
          `Pattern ${slug} is marked ${status}; ${count} qualifying makers at ${pattern.scale} scale require ${expected}.`,
          "Only checked evidence that meets the scale floor counts, once per maker.",
          `Set status to ${expected} or correct the evidence`
        );
      }

      if (status === "hypothesis" && (pattern.confirms ?? "").trim() === "") {
        add(
          `Hypothesis ${slug} has no confirmation test.`,
          "Readers need to know what evidence could confirm the hypothesis.",
          "Set confirms"
        );
      }
    }
  };

  checkExamples();
  checkPatterns();

  return problems;
};
