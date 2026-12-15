import { expect, it } from "@effect/vitest";
import pagesJson from "@rat-stack/site/content" with { type: "json" };
import { FateDB, layerMemory } from "alchemy-fatedb/client";
import { Effect, Option, Schema } from "effect";

import { Pages } from "../../site/src/page.js";
import {
  queryWikiGraph,
  syncWikiGraph,
  WIKI_GRAPH_ID,
  wikiEntityId,
  wikiPagesToFacts,
  wikiSection,
} from "../src/server/fatedb.js";

const pages = Schema.decodeUnknownSync(Pages)(pagesJson);

const decodePathRow = Schema.decodeUnknownOption(
  Schema.Struct({ Path: Schema.String })
);

const ideaAndGlossaryPages = pages.filter(
  (page) =>
    page.path === "/" ||
    page.path === "/projects/ideas" ||
    page.path.startsWith("/projects/ideas/") ||
    page.path.startsWith("/glossary/")
);

it("classifies wiki routes into graph entity IDs and sections", () => {
  expect(wikiEntityId("/")).toBe("page:/");
  expect(wikiEntityId("/projects/ideas/bstrip/")).toBe(
    "page:/projects/ideas/bstrip"
  );
  expect(wikiSection("/")).toBe("home");
  expect(wikiSection("/projects/ideas/bstrip")).toBe("ideas");
  expect(wikiSection("/glossary/electronic-leadscrew")).toBe("glossary");
  expect(wikiSection("/channels/clough42")).toBe("channels");
});

it("projects compiled wiki pages into deduplicated FateDB list-reference facts", () => {
  const facts = wikiPagesToFacts(ideaAndGlossaryPages);

  expect(facts.length).toBeGreaterThan(200);
  expect(
    facts.some(
      (fact) =>
        fact.entity === "page:/projects/ideas/modulathe-nanoels" &&
        fact.field === "wiki:links_to" &&
        fact.value.type === "list" &&
        fact.value.value.some(
          (item) =>
            item.type === "reference" &&
            item.value === "page:/glossary/electronic-leadscrew"
        )
    )
  ).toBe(true);
});

it.effect("syncs wiki pages and answers Datalog link joins via FateDB", () =>
  Effect.gen(function* testWikiDatalog() {
    const sync = yield* syncWikiGraph(ideaAndGlossaryPages, {
      batchSize: 150,
    });

    expect(sync.factsWritten).toBeGreaterThan(200);
    expect(sync.receipt?.txId.length).toBeGreaterThan(0);

    const elsPages = yield* queryWikiGraph(
      'wiki:links_to(Page, Target), wiki:path(Target, "/glossary/electronic-leadscrew"), wiki:path(Page, Path), wiki:section(Page, "ideas")'
    );

    const elsPaths = elsPages.rows.flatMap((row) =>
      Option.match(decodePathRow(row), {
        onNone: () => [],
        onSome: ({ Path }) => [Path],
      })
    );

    expect(elsPaths).toContain("/projects/ideas/modulathe-nanoels");
    expect(elsPaths).toContain("/projects/ideas/openactuator-coilwinder");

    const scaraPages = yield* queryWikiGraph(
      'wiki:links_to(Page, Target), wiki:path(Target, "/glossary/selective-compliance"), wiki:path(Page, Path), wiki:section(Page, "ideas")'
    );

    const scaraPaths = scaraPages.rows.flatMap((row) =>
      Option.match(decodePathRow(row), {
        onNone: () => [],
        onSome: ({ Path }) => [Path],
      })
    );

    expect(scaraPaths).toContain("/projects/ideas/openscara-delta");

    const db = yield* FateDB;
    const schema = yield* db.getSchema();
    const fieldNames = schema.fields.map((field) => field.field);

    expect(fieldNames).toContain("wiki:path");
    expect(fieldNames).toContain("wiki:title");
    expect(fieldNames).toContain("wiki:section");
    expect(fieldNames).toContain("wiki:links_to");
  }).pipe(Effect.provide(layerMemory(WIKI_GRAPH_ID)))
);
