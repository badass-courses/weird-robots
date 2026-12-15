import { expect, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  evidenceStatus,
  libraryProblems,
  PatternLibrary,
} from "../scripts/pattern-library.ts";
import type { Library, LibraryPattern } from "../scripts/pattern-library.ts";

const Count = Schema.Int.check(Schema.isBetween({ minimum: 2, maximum: 12 }));

const videoFor = (i: number) => `abcdefgh${String(i).padStart(3, "0")}`;

const generate = (count: number, salt: string, distinctCreators = true) => {
  const creators: readonly [string, ...string[]] = [
    `${salt}-0`,
    ...Array.from({ length: count - 1 }, (_, i) => `${salt}-${i + 1}`),
  ];

  const patterns = creators.map((slug, i): LibraryPattern => ({
    slug,
    name: slug,
    scale: "scene",
    context: "needs_council",
    problem: "needs_council",
    solution: "needs_council",
    consequences: "needs_council",
    up: creators.slice(Math.max(0, i - 1), i),
    down: creators.slice(i + 1, i + 2),
    status: distinctCreators ? "pattern" : "hypothesis",
    confirms: "Check another independent creator.",
  }));

  const videos = creators.map((_, i) => videoFor(i));

  const library: Library = {
    reviewedOn: "Nov 26, 2026",
    patterns,
    examples: creators.map((creator, i) => ({
      id: creator,
      creator: distinctCreators ? creator : `${salt}-0`,
      channel: creator,
      video: videoFor(i),
      t: i,
      surface: "transcript",
      paraphrase: "The example has a note.",
      patterns: creators,
    })),
    earlierResearch: [],
    corpus: videos,
    redirects: [],
  };

  const known = {
    creators: new Set(creators),
    channels: new Set(creators),
    reviewedVideos: new Set(videos),
    videos: new Map(creators.map((slug, i) => [videoFor(i), slug])),
    legacy: new Set<string>(),
    reserved: new Set<string>(),
  };

  return { library, known };
};

const Gen = { count: Count, token: Count, flip: Schema.Boolean };

it.prop(
  "counts only eligible groups that meet the channel, series and shot floors",
  Gen,
  ({ count, token }) => {
    const { library } = generate(count, `p${token}`);
    const slug = `p${token}-0`;
    const { examples } = library;

    const secondRelease = examples.map((example) => ({
      ...example,
      video: `z${example.video.slice(1)}`,
    }));

    const both = [...examples, ...secondRelease];
    const corpus = new Set(both.map(({ video }) => video));

    const statusAt = (
      scale: LibraryPattern["scale"],
      rows: Library["examples"]
    ) => evidenceStatus({ slug, scale }, rows, corpus);

    const reviewed = (rows: Library["examples"], sequence: string) =>
      rows.map((row) => ({
        ...row,
        receipts: { [slug]: { sequence, shot: "narration" } } as const,
      }));

    expect(statusAt("channel", examples).count).toBe(0);
    expect(statusAt("channel", both).count).toBe(count);
    expect(
      statusAt("series", [
        ...reviewed(examples, "one"),
        ...reviewed(secondRelease, "two"),
      ]).count
    ).toBe(0);
    expect(statusAt("series", reviewed(both, "one")).count).toBe(count);
    expect(statusAt("shot", examples).count).toBe(0);
    expect(statusAt("shot", reviewed(examples, "one")).count).toBe(count);

    const ambiguous = examples.map((example) => ({
      ...example,
      channel: "one-channel",
    }));

    expect(statusAt("scene", ambiguous).count).toBe(0);

    const leads = examples.map((example) => ({
      ...example,
      receipts: { [slug]: { lead: true } },
    }));

    expect(statusAt("scene", leads)).toEqual({
      status: "hypothesis",
      count: 0,
    });
    expect(
      evidenceStatus({ slug, scale: "scene" }, examples, new Set()).count
    ).toBe(0);
  }
);

it.prop(
  "rejects a planted asymmetric edge but accepts mirrored libraries",
  Gen,
  ({ count, token, flip }) => {
    const { library, known } = generate(count, `p${token}`);
    const [top, next, ...rest] = library.patterns;

    if (top === undefined || next === undefined) {
      throw new Error("Generator needs two adjacent patterns");
    }

    expect(libraryProblems(library, known)).toEqual([]);

    const patterns = flip
      ? [top, { ...next, up: [] }, ...rest]
      : [{ ...top, down: [] }, next, ...rest];

    const problems = libraryProblems({ ...library, patterns }, known);
    expect(problems.map(({ what }) => what)).toEqual([
      expect.stringContaining("not mirrored"),
    ]);
  }
);

it.prop(
  "reports planted dangling up, down and example slugs in one pass",
  Gen,
  ({ count, token }) => {
    const { library, known } = generate(count, `p${token}`);

    const invalid: Library = {
      ...library,
      patterns: library.patterns.map((pattern, i) =>
        i === 0
          ? {
              ...pattern,
              up: ["absent-up"],
              down: [...pattern.down, "absent-down"],
            }
          : pattern
      ),
      examples: library.examples.map((example, i) =>
        i === 0
          ? { ...example, patterns: [...example.patterns, "absent-example"] }
          : example
      ),
    };

    expect(libraryProblems(library, known)).toEqual([]);
    const problems = libraryProblems(invalid, known);
    expect(problems.map(({ what }) => what)).toEqual([
      expect.stringContaining("dangling patterns slug absent-example"),
      expect.stringContaining("dangling up slug absent-up"),
      expect.stringContaining("dangling down slug absent-down"),
    ]);

    for (const { message } of problems) {
      expect(message).toContain("Fix:");
      expect(message).toContain(".brain/data/pattern-library.json");
    }
  }
);

it.prop(
  "uses distinct creators rather than example count and rejects a planted status",
  Gen,
  ({ count, token, flip }) => {
    const { library, known } = generate(count, `p${token}`, flip);
    expect(libraryProblems(library, known)).toEqual([]);
    const wrong = flip ? "hypothesis" : "pattern";

    const patterns = library.patterns.map((pattern, i) =>
      i === 0 ? ({ ...pattern, status: wrong } as const) : pattern
    );

    const problems = libraryProblems({ ...library, patterns }, known);
    expect(problems.map(({ what }) => what)).toEqual([
      expect.stringContaining(
        flip
          ? `require pattern.`
          : "1 qualifying makers at scene scale require hypothesis."
      ),
    ]);
  }
);

it.prop(
  "names missing source pages and the patterns left without evidence",
  Gen,
  ({ count, token }) => {
    const { library, known } = generate(count, `p${token}`, false);

    const problems = libraryProblems(library, {
      ...known,
      videos: new Map(),
      channels: new Set(),
      creators: new Set(),
    });

    const messages = problems.map(({ what }) => what).join("\n");

    for (const { id } of library.examples) {
      expect(messages).toContain(`Example ${id} names unknown video`);
      expect(messages).toContain(`Example ${id} names unknown channel`);
      expect(messages).toContain(`Example ${id} names unknown creator`);
    }

    for (const { slug } of library.patterns) {
      expect(messages).toContain(`Pattern ${slug} has no valid examples.`);
    }
  }
);

it("rejects an example with two sentences at the Schema boundary", () => {
  const { library } = generate(2, "two");

  const examples = library.examples.map((example) => ({
    ...example,
    paraphrase: "First sentence. A second sentence.",
  }));

  expect(() =>
    Schema.decodeSync(PatternLibrary)({ ...library, examples })
  ).toThrow("Expected one sentence");
});
