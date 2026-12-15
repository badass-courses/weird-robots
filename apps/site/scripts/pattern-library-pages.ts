import { channelPath, literal } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import {
  examplePath,
  libraryPatternPath,
  patternScales,
} from "./pattern-library.ts";
import type {
  Library,
  LibraryExample,
  LibraryPattern,
} from "./pattern-library.ts";
import type { SocialPreview } from "./social-preview.ts";
import type { WatchRow } from "./watch-data.ts";

const examplesPath = "/examples";

const patternArt = ({ scale, slug }: LibraryPattern) => {
  if (slug === "number-in-frame") {
    return "/art/calipers.webp";
  }

  if (slug === "model-before-metal" || slug === "smaller-machine-first") {
    return "/art/bench-light.webp";
  }

  if (slug === "no-narration" || slug === "same-hello") {
    return "/art/microphone-light.webp";
  }

  return {
    shot: "/art/loupe-light.webp",
    scene: "/art/slate-light.webp",
    episode: "/art/camera-light.webp",
    series: "/art/reel-light.webp",
    channel: "/art/viewfinder.webp",
  }[scale];
};

const languagePath = "/patterns";

const link = (label: string, path: string) => `[${literal(label)}](${path})`;

const videoPath = (row: WatchRow) =>
  `/channels/${row.channel}/breakdown/${row.id}`;

const titleCase = (scale: string) =>
  `${scale.charAt(0).toUpperCase()}${scale.slice(1)}`;

const council = (text: string) =>
  text === "needs_council"
    ? "*Awaiting the council.*"
    : text.split("\n\n").map(literal).join("\n\n");

const section = (heading: string, body: string) => `## ${heading}\n\n${body}`;

const bullets = (items: readonly string[]) =>
  items.map((item) => `- ${item}`).join("\n");

interface LibraryPage {
  readonly path: string;
  readonly title: string;
  readonly body: string;
  readonly found?: string;
  readonly verbatim?: boolean;
  readonly preview?: SocialPreview;
}

const lookup = <A>(index: ReadonlyMap<string, A>, key: string) => {
  const value = index.get(key);

  if (value === undefined) {
    throw new Error(`Validated library reference is missing: ${key}`);
  }

  return value;
};

const add = (
  index: Map<string, LibraryExample[]>,
  key: string,
  example: LibraryExample
) => {
  const items = index.get(key) ?? [];
  items.push(example);
  index.set(key, items);
};

const moment = (t: LibraryExample["t"]) =>
  t === null
    ? "title"
    : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

const evidenceText = (example: LibraryExample, slug: string) => {
  const receipt = example.receipts?.[slug];
  const prefix = receipt?.lead === true ? "Lead: " : "";

  return `${prefix}${literal(receipt?.paraphrase ?? example.paraphrase)}`;
};

export const patternLibraryPages = (
  library: Library,
  watch: readonly WatchRow[],
  rows: readonly Channel[],
  existing: readonly LibraryPage[]
) => {
  const patterns = new Map(library.patterns.map((item) => [item.slug, item]));
  const videos = new Map(watch.map((item) => [item.id, item]));
  const channels = new Map(rows.map((item) => [item.slug, item]));
  const source = new Map(existing.map((item) => [item.path, item]));
  const local = new Map<string, LibraryExample[]>();
  const localPatterns = new Map<string, LibraryExample[]>();

  const label = ({ video, t }: LibraryExample) =>
    `${lookup(videos, video).title} (${moment(t)})`;

  const showExample = (example: LibraryExample) =>
    link(label(example), examplePath(example.id));

  const showPattern = (slug: string) =>
    link(lookup(patterns, slug).name, libraryPatternPath(slug));

  const examples = library.examples.map((example): LibraryPage => {
    const { id, video, t, creator, channel } = example;
    const row = lookup(videos, video);
    const maker = lookup(channels, creator);
    const station = lookup(channels, channel);
    const route = videoPath(row);
    const mainPattern = lookup(patterns, example.patterns[0]);

    for (const key of new Set([
      route,
      channelPath(maker),
      `${channelPath(station)}/breakdown`,
      channelPath(station),
    ])) {
      add(local, key, example);
    }

    for (const slug of example.patterns) {
      add(localPatterns, slug, example);
    }

    const original =
      t === null
        ? link("read the title on YouTube", row.url)
        : link("watch this moment on YouTube", `${row.url}&t=${t}s`);

    return {
      path: examplePath(id),
      title: label(example),
      verbatim: true,
      body: [
        `The creator profile is ${link(maker.creator, channelPath(maker))}.`,
        `Find other uploads in the ${link(`${station.creator} channel breakdown`, `${channelPath(station)}/breakdown`)}.`,
        `Read the ${link("video breakdown", route)} or ${original}.`,
        section(
          "Patterns shown",
          bullets(
            example.patterns.map(
              (slug) =>
                `See this example under ${showPattern(slug)}. ${evidenceText(example, slug)}`
            )
          )
        ),
      ].join("\n\n"),
      preview: {
        kind: "Pattern example",
        detail: `${maker.creator} · ${mainPattern.name}`,
        headline: mainPattern.name,
        subtitle: `${maker.creator} · ${row.title}`,
        art: patternArt(mainPattern),
      },
    };
  });

  const directions = (pattern: LibraryPattern, direction: "up" | "down") => {
    const items = pattern[direction];

    return items.length === 0
      ? "None recorded."
      : bullets(
          items.map(
            (slug) =>
              `Read ${showPattern(slug)} for ${direction === "up" ? "the larger setting" : "a smaller pattern"}.`
          )
        );
  };

  const replacements: LibraryPage[] = library.patterns.map((pattern) => {
    const {
      slug,
      name,
      scale,
      context,
      problem,
      solution,
      consequences,
      status,
      confirms,
      councilNote,
      note,
    } = pattern;

    const path = libraryPatternPath(slug);
    const evidence = localPatterns.get(slug) ?? [];

    return {
      path,
      title: name,
      found: library.reviewedOn,
      verbatim: true,
      body: [
        section("Context", council(context)),
        section("Problem", council(problem)),
        section("Solution", council(solution)),
        section("Consequences", council(consequences)),
        section("Larger patterns", directions(pattern, "up")),
        section("Smaller patterns", directions(pattern, "down")),
        section(
          "Examples",
          [
            status === "hypothesis" ? "These are leads, not confirmation." : "",
            bullets(
              evidence.map(
                (example) =>
                  `Read the example from ${showExample(example)}: ${evidenceText(example, slug)}`
              )
            ),
          ]
            .filter(Boolean)
            .join("\n\n")
        ),
        section(
          "Scale",
          `${titleCase(scale)} · ${status === "hypothesis" ? "Hypothesis" : "Pattern"}`
        ),
        ...(note === undefined ? [] : [literal(note)]),
        ...(status === "hypothesis"
          ? [section("Confirmation", council(confirms ?? "needs_council"))]
          : []),
        ...(councilNote === undefined
          ? []
          : [section("Council note", literal(councilNote))]),
      ].join("\n\n"),
      preview: {
        kind: "Creation pattern",
        art: patternArt(pattern),
        subtitle: solution === "needs_council" ? problem : solution,
        detail: `${titleCase(scale)} · ${status === "hypothesis" ? "Hypothesis" : "Pattern"}`,
      },
    };
  });

  replacements.push({
    path: languagePath,
    title: "Patterns",
    preview: {
      kind: "Maker research",
      detail:
        "How makers tell a story, from a whole series down to a single shot.",
    },
    found: library.reviewedOn,
    body: [
      "An Alexandrian pattern language for maker videos. Read the [research method](/method) for what was checked and what remains unknown.",
      "Browse [by creator](/patterns/by-creator), [by pattern tag](/patterns/by-pattern), or start with the [video examples](/examples).",
      ...patternScales.flatMap((scale) => {
        const entries = library.patterns.filter(
          (pattern) => pattern.scale === scale
        );

        return entries.length === 0
          ? []
          : [
              section(
                titleCase(scale),
                bullets(
                  entries.map(({ slug, status, up, down }) =>
                    [
                      `${showPattern(slug)}${status === "hypothesis" ? " (hypothesis)." : "."}`,
                      up.length === 0
                        ? ""
                        : `Larger patterns: ${up.map(showPattern).join(", ")}.`,
                      down.length === 0
                        ? ""
                        : `Smaller patterns: ${down.map(showPattern).join(", ")}.`,
                    ]
                      .filter(Boolean)
                      .join(" ")
                  )
                )
              ),
            ];
      }),
      ...(library.earlierResearch.length === 0
        ? []
        : [
            section(
              "Earlier research",
              bullets(
                library.earlierResearch.map(({ slug, reason }) => {
                  const path = libraryPatternPath(slug);

                  return `${link(lookup(source, path).title, path)}: ${literal(reason)}`;
                })
              )
            ),
          ]),
    ].join("\n\n"),
  });

  const samplePages = watch.flatMap((row): LibraryPage[] => {
    const path = videoPath(row);

    return source.has(path) || !local.has(path)
      ? []
      : [
          {
            path,
            title: row.title,
            body: `[Watch on YouTube](${row.url}). This sampled upload is listed in the ${link("channel breakdown", `/channels/${row.channel}/breakdown`)}.`,
            preview: {
              kind: "Sampled upload",
              detail: lookup(channels, row.channel).creator,
            },
          },
        ];
  });

  const appendSections = (page: LibraryPage) => {
    const shown = local.get(page.path);

    if (shown === undefined) {
      return "";
    }

    const slugs = new Set(shown.flatMap((item) => item.patterns));

    const notes = shown.map((example) => {
      const isVideoPage =
        page.path === videoPath(lookup(videos, example.video));

      const shortLabel =
        example.t === null ? "the title" : `the moment at ${moment(example.t)}`;

      const note = isVideoPage
        ? link(shortLabel, examplePath(example.id))
        : showExample(example);

      return `Read the evidence note for ${note}.`;
    });

    return `\n\n${section("Examples here", bullets(notes))}\n\n${section("Patterns shown", bullets([...slugs].map((slug) => `The linked examples are filed under ${showPattern(slug)}.`)))}`;
  };

  return {
    replacements,
    appendSections,
    generated: [
      ...examples,
      ...samplePages,
      {
        path: examplesPath,
        title: "Pattern examples",
        body: `These notes link the [pattern language](/patterns) to public maker videos. An example marked “title” links to the upload title, not a timestamp.\n\n${bullets(library.examples.map((item) => `Read the evidence note for ${showExample(item)}.`))}`,
      },
    ] satisfies LibraryPage[],
  };
};
