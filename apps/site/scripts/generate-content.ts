import { fileURLToPath } from "node:url";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { FenceHighlighter, shikiLayer } from "@rat-stack/code-snippets/shiki";
import { Effect, FileSystem, Layer, Schema } from "effect";

import { SkillTreeSchema } from "../src/skill-tree.ts";
import { violation } from "./content-rule-violation.ts";
import {
  browserCatalog,
  browserFiltersCss,
  creatorPatternPages,
} from "./creator-patterns.ts";
import { BenchGearCatalog, gearPages } from "./gear.ts";
import { MachineCatalog, machinePages } from "./machines.ts";
import { loadMcpSkills } from "./mcp-skills.ts";
import { loadOgWriter } from "./og-image.ts";
import { Channels, Shops } from "./page-schema.ts";
import { channelBreakdowns, WatchMetadata } from "./pattern-language.ts";
import { libraryRedirects, PatternLibrary } from "./pattern-library.ts";
import { PatternTags } from "./pattern-tags.ts";
import { renderShopIndex } from "./shops.ts";
import { skillTreePage } from "./skill-tree.ts";
import { deriveTiers, TierInput } from "./tiers.ts";
import {
  checkWatch,
  watchDate,
  WatchEvidence,
  WatchRows,
} from "./watch-data.ts";
import { displayWatchDate, watchPage } from "./watch-page.ts";
import { webMcpData } from "./web-mcp-data.ts";
import { Evidence, readWikiPage, wikiPages } from "./wiki.ts";

const brain = fileURLToPath(new URL("../../../.brain/", import.meta.url));

const dist = fileURLToPath(new URL("../dist/", import.meta.url));

const loadPages = (directory: string) =>
  Effect.gen(function* readContentDirectory() {
    const fs = yield* FileSystem.FileSystem;
    const paths = yield* fs.readDirectory(directory, { recursive: true });

    return yield* Effect.forEach(
      paths.filter((path) => path.endsWith(".svx")).toSorted(),
      (path) =>
        Effect.map(
          fs.readFileString(`${directory}/${path}`),
          (text) => [path, text] as const
        )
    );
  });

const generate = Effect.gen(function* generate() {
  const fs = yield* FileSystem.FileSystem;
  const highlight = yield* FenceHighlighter;
  const sources = yield* loadPages(`${brain}resources/wiki`);
  const projects = yield* loadPages(`${brain}resources/projects`);

  const rows = yield* fs
    .readFileString(`${brain}data/channels.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(Channels))
      )
    );

  const seed = yield* fs
    .readFileString(`${brain}data/seed-evidence.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(Evidence))
      )
    );

  const watch = yield* fs
    .readFileString(`${brain}data/watch.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(WatchRows))
      )
    );

  const watchEvidence = yield* fs
    .readFileString(`${brain}data/watch-evidence.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(WatchEvidence))
      )
    );

  const tags = yield* fs
    .readFileString(`${brain}data/pattern-tags.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(PatternTags))
      )
    );

  const patternEvidence = yield* fs
    .readFileString(`${brain}data/pattern-language-evidence.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(Evidence))
      )
    );

  const library = yield* fs
    .readFileString(`${brain}data/pattern-library.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(PatternLibrary), {
          errors: "all",
          onExcessProperty: "error",
        })
      ),
      Effect.mapError((error) =>
        violation(
          "Invalid .brain/data/pattern-library.json.",
          "The library build needs named patterns and timestamped examples in the documented shape.",
          `Correct the reported fields. ${error.message}`,
          error
        )
      )
    );

  const metadata = yield* fs
    .readFileString(`${brain}data/channel-watch-metadata.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(WatchMetadata))
      )
    );

  checkWatch(watch, rows, watchEvidence);

  const rankedPage = watchPage(
    watch,
    rows,
    displayWatchDate(watchDate(watchEvidence.readAt))
  );

  const tierInput = yield* fs
    .readFileString(`${brain}data/tiers.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(TierInput))
      )
    );

  const tierData = deriveTiers(rows, tags, watch, tierInput);

  const skillTree = yield* fs
    .readFileString(`${brain}data/skill-tree.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(SkillTreeSchema))
      )
    );

  const benchGear = yield* fs
    .readFileString(`${brain}data/bench-gear.json`)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(BenchGearCatalog), {
          errors: "all",
          onExcessProperty: "error",
        })
      ),
      Effect.mapError((error) =>
        violation(
          "Invalid .brain/data/bench-gear.json.",
          "The bench gear catalog requires valid slugs, categories, statuses, ASINs, and local-only photos.",
          `Correct the reported fields. ${error.message}`,
          error
        )
      )
    );

  const shops = yield* fs
    .readFileString(`${brain}data/shops.json`)
    .pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Shops)))
    );

  const machines = yield* fs.readFileString(`${brain}data/machines.json`).pipe(
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.fromJsonString(MachineCatalog), {
        errors: "all",
        onExcessProperty: "error",
      })
    ),
    Effect.mapError((error) =>
      violation(
        "Invalid .brain/data/machines.json.",
        "The machine catalog requires valid slugs, tiers, statuses, facility specs, cross-links, and local sketches.",
        `Correct the reported fields. ${error.message}`,
        error
      )
    )
  );

  const authored = renderShopIndex(sources.map(readWikiPage), shops);
  const catalog = browserCatalog(authored);

  const pages = yield* wikiPages(
    authored,
    projects,
    rows,
    highlight.render,
    seed,
    [
      rankedPage,
      skillTreePage(skillTree),
      ...gearPages(benchGear),
      ...machinePages(machines, shops),
      ...creatorPatternPages(rows, tags, catalog, watch, metadata.videos),
      ...channelBreakdowns(rows, watch, metadata.videos, authored),
    ],
    watch,
    tags,
    patternEvidence,
    tierData,
    library
  );

  const videoTitles = new Map(
    watch.map(({ id, title }) => [id, metadata.videos[id]?.title ?? title])
  );

  const skills = yield* loadMcpSkills;

  yield* fs.makeDirectory(dist, { recursive: true });
  const descriptions = new Map<string, string>();

  for (const { preview } of pages) {
    if (preview.art !== undefined && preview.artAlt !== undefined) {
      descriptions.set(preview.art, preview.artAlt);
    }
  }

  const writeOgImage = yield* loadOgWriter(descriptions);

  const rendered = yield* Effect.forEach(
    pages.toSorted(
      (left, right) => Number(right.path === "/") - Number(left.path === "/")
    ),
    ({
      renderedFacts: _rendered,
      plainNodes: _plainNodes,
      markdown: _markdown,
      preview,
      ...page
    }) =>
      Effect.map(
        writeOgImage({ path: page.path, title: page.title, preview }, dist),
        ({ social, print }) => ({ page: { ...page, social }, print })
      )
  );

  yield* fs.writeFileString(
    `${dist}pages.json`,
    JSON.stringify(rendered.map(({ page }) => page))
  );
  yield* fs.writeFileString(
    `${dist}prints.json`,
    JSON.stringify(
      Object.fromEntries(rendered.map(({ print }) => [print.route, print]))
    )
  );
  yield* fs.writeFileString(
    `${dist}redirects.json`,
    JSON.stringify(Object.fromEntries(libraryRedirects(library)))
  );
  yield* fs.writeFileString(`${dist}mcp-skills.json`, JSON.stringify(skills));
  yield* fs.writeFileString(
    `${dist}skill-tree.json`,
    JSON.stringify(skillTree)
  );
  yield* fs.writeFileString(`${dist}tiers.json`, JSON.stringify(tierData));
  yield* fs.writeFileString(
    `${dist}pattern-browser.css`,
    browserFiltersCss(catalog)
  );
  yield* fs.writeFileString(
    `${dist}web-mcp-data.json`,
    JSON.stringify(
      webMcpData(
        pages.map(({ plainNodes, ...page }) => ({
          ...page,
          nodes: plainNodes,
        })),
        rows,
        tags,
        videoTitles,
        library
      )
    )
  );
  yield* fs.writeFileString(
    `${dist}figures.json`,
    JSON.stringify(
      Object.fromEntries(
        pages.map(({ path, renderedFacts }) => [path, renderedFacts])
      )
    )
  );
  yield* fs.writeFileString(
    `${dist}markdown.json`,
    JSON.stringify(
      Object.fromEntries(
        pages.flatMap(({ path, markdown }) =>
          markdown === undefined ? [] : [[path, markdown] as const]
        )
      )
    )
  );
});

NodeRuntime.runMain(
  generate.pipe(Effect.provide(Layer.merge(shikiLayer(), NodeServices.layer)))
);
