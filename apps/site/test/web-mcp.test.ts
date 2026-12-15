// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read immutable output files, as in the static export gate.
import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { registerWebMcp } from "@rat-stack/capability/to-web-mcp";
import type {
  WebMcpContext,
  WebMcpTool,
} from "@rat-stack/capability/to-web-mcp";
import {
  listProjectsContract,
  readProjectUnitContract,
  searchCurriculumContract,
  suggestVideoContract,
  suggestionFormId,
  suggestionRoute,
  wikiReadWebMcpContracts,
  wikiWebMcpContracts,
} from "@rat-stack/core/contracts";
import { Effect, Layer, Schema } from "effect";
import * as McpProtocol from "effect/ai/McpProtocol";
import * as McpServer from "effect/ai/McpServer";
import * as McpTest from "effect/ai/McpTest";
import * as Tool from "effect/ai/Tool";
import * as Toolkit from "effect/ai/Toolkit";
import { DomUtils, parseDocument } from "htmlparser2";

import pages from "../dist/pages.json" with { type: "json" };
import { suggestVideoTool } from "../src/suggestion-tool.ts";
import { wikiToolBindings } from "../src/wiki-tools.ts";

const catalog = new Set<string>(wikiWebMcpContracts.map(({ name }) => name));

const readNames = wikiReadWebMcpContracts.map(({ name }) => name).toSorted();

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const checkNames = (names: readonly string[], source: string) => {
  for (const name of names) {
    if (!catalog.has(name)) {
      throw new Error(
        `${source} declares WebMCP tool ${name} without a catalog contract`
      );
    }
  }
};

const checkForms = (html: string, route: string) => {
  const document = parseDocument(html);
  const forms = DomUtils.getElementsByTagName("form", document.children);

  const suggestion = forms.find(
    ({ attribs }) => attribs.id === suggestionFormId
  );

  if (suggestion !== undefined) {
    expect(route).toBe("/patterns");
    expect(suggestion.attribs.action).toBe(suggestionRoute);
    expect(suggestion.attribs.method).toBe("post");
    expect(suggestion.attribs.toolautosubmit).toBeUndefined();
  }

  checkNames(
    forms.flatMap(({ attribs }) =>
      attribs.toolname === undefined ? [] : [attribs.toolname]
    ),
    route
  );
};

it("checks bindings and declarative registrations on every built route", () => {
  const names = Object.values(wikiToolBindings).map(({ name }) => name);
  checkNames(
    [...names, suggestVideoTool(() => true).name],
    "imperative bindings"
  );
  expect(names.toSorted()).toEqual(readNames);

  for (const { path } of pages) {
    const file = path === "/" ? "index.html" : `${path.slice(1)}/index.html`;
    checkForms(readFileSync(new URL(file, exportRoot), "utf-8"), path);
  }
});

it("rejects planted unknown names in an imperative binding and a form", () => {
  expect(() => {
    checkNames(["uncontracted_tool"], "imperative bindings");
  }).toThrow(/uncontracted_tool without a catalog contract/u);
  expect(() => {
    checkForms('<form toolname="uncontracted_tool"></form>', "/patterns");
  }).toThrow(/uncontracted_tool without a catalog contract/u);
});

// @effect-diagnostics-next-line asyncFunction:off -- Exercise the native Promise/AbortSignal registrar seam.
it("registers the wiki read projections and removes them together on abort", async () => {
  const controller = new AbortController();
  const live = new Map<string, WebMcpTool>();

  const modelContext: WebMcpContext = {
    registerTool(tool, { signal }) {
      live.set(tool.name, tool);
      signal.addEventListener(
        "abort",
        () => {
          live.delete(tool.name);
        },
        { once: true }
      );

      return Promise.resolve();
    },
  };

  await registerWebMcp(
    modelContext,
    Object.values(wikiToolBindings),
    controller.signal
  );
  expect([...live.keys()].toSorted()).toEqual(readNames);
  controller.abort();
  expect(live.size).toBe(0);
  await expect(
    registerWebMcp(
      modelContext,
      Object.values(wikiToolBindings),
      controller.signal
    )
  ).rejects.toThrow();
});

for (const contract of wikiWebMcpContracts) {
  it.effect(
    `advertises the same input and output schemas as MCP for ${contract.name}`,
    () =>
      Effect.gen(function* compareAdvertisedSchemas() {
        // oxlint-disable-next-line rat-stack-boundaries/no-hand-rolled-surface -- Test only: ask the pinned Effect MCP transport how it advertises the same contract codecs.
        const tool = Tool.make("schema_parity", {
          parameters: contract.input,
          success: contract.output,
        });

        // oxlint-disable-next-line rat-stack-boundaries/no-hand-rolled-surface -- Test only: a scoped in-memory MCP transport exercises tools/list, never a server route.
        const toolkit = Toolkit.make(tool);

        const registration = McpServer.toolkit(toolkit).pipe(
          Layer.provide(
            toolkit.toLayer({
              schema_parity: () =>
                Effect.die("schema parity test: do not call tools"),
            })
          )
        );

        const client = yield* McpTest.makeClient(registration, {
          protocols: [McpProtocol.v2025_11_25],
        });

        const result = yield* client.listTools({});

        const projection =
          contract.name === suggestVideoContract.name
            ? suggestVideoTool(() => true)
            : wikiToolBindings[contract.name];

        expect(
          result.tools.map(({ name, inputSchema, outputSchema }) => ({
            name,
            inputSchema,
            outputSchema,
          }))
        ).toEqual([
          {
            name: "schema_parity",
            inputSchema: projection.inputSchema,
            outputSchema: projection.outputSchema,
          },
        ]);
      }).pipe(Effect.scoped)
  );
}

// @effect-diagnostics-next-line asyncFunction:off -- Exercise the native execute Promise, not a handler directly.
it("marks a draft consequential and rejects a non-YouTube link before filling it", async () => {
  const drafts: string[] = [];

  const tool = suggestVideoTool(({ url, why }) => {
    drafts.push(`${url}: ${why}`);

    return true;
  });

  expect(tool.annotations.consequentialHint).toBe(true);
  await expect(
    tool.execute({ url: "https://example.com/video", why: "test" })
  ).rejects.toThrow(/Invalid input/u);
  expect(drafts).toEqual([]);

  const result = await tool.execute({
    url: "https://youtu.be/lFhifZHkn7Q",
    why: "  Series evidence  ",
  });

  expect(result).toMatchObject({ submitted: false });
  expect(drafts).toEqual(["https://youtu.be/lFhifZHkn7Q: Series evidence"]);
});

// @effect-diagnostics-next-line asyncFunction:off -- Exercise the native execute Promise, not a handler directly.
it("rejects bad input before reading data and preserves empty results for unobserved evidence", async () => {
  await expect(
    wikiToolBindings.pattern_videos.execute({ pattern: 1 })
  ).rejects.toThrow(/Invalid input/u);
  await expect(
    wikiToolBindings.pattern_videos.execute({ pattern: "COMMENTS TO BUILD" })
  ).resolves.toEqual({ videos: [] });
});

const listProjects = () =>
  Effect.promise(() => wikiToolBindings.list_projects.execute({})).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(listProjectsContract.output))
  );

const searchCurriculum = (query: string) =>
  Effect.promise(() =>
    wikiToolBindings.search_curriculum.execute({ query })
  ).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(searchCurriculumContract.output))
  );

const readProjectUnit = (project: string, unit: string) =>
  Effect.promise(() =>
    wikiToolBindings.read_project_unit.execute({ project, unit })
  ).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(readProjectUnitContract.output))
  );

it.effect(
  "separates optional sideQuests from required units in list_projects",
  () =>
    Effect.gen(function* checkListProjectsSideQuests() {
      const result = yield* listProjects();

      const eyeball = result.projects.find(({ slug }) => slug === "eyeball");
      const parol6 = result.projects.find(({ slug }) => slug === "parol6");

      expect(eyeball).toBeDefined();
      expect(parol6).toBeDefined();

      const eyeballSideQuestSlugs = (eyeball?.sideQuests ?? [])
        .map(({ slug }) => slug)
        .toSorted();

      expect(eyeballSideQuestSlugs).toEqual([
        "electronics-and-pcb",
        "linkages-and-transmission",
        "materials-and-manufacturing",
        "servo-types",
      ]);
      expect(
        eyeball?.sideQuests.every(({ kind }) => kind === "side_quest")
      ).toBe(true);
      expect(
        eyeball?.units.every(
          ({ id, kind }) =>
            kind === "unit" && !eyeballSideQuestSlugs.includes(id)
        )
      ).toBe(true);

      expect(parol6?.sideQuests.map(({ slug }) => slug)).toEqual([
        "steppers-vs-foc",
      ]);
      expect(parol6?.sideQuests[0]?.kind).toBe("side_quest");
      expect(
        parol6?.units.every(
          ({ id, kind }) => kind === "unit" && id !== "steppers-vs-foc"
        )
      ).toBe(true);
    })
);

it.effect(
  "tags side_quest search matches cleanly for piezo, PCB, and FOC queries",
  () =>
    Effect.gen(function* checkSearchCurriculumSideQuests() {
      const piezo = yield* searchCurriculum("piezo");
      const pcb = yield* searchCurriculum("PCB");
      const foc = yield* searchCurriculum("FOC");

      expect(
        piezo.matches.some(
          ({ project, unit, kind }) =>
            project === "eyeball" &&
            unit === "servo-types" &&
            kind === "side_quest"
        )
      ).toBe(true);

      expect(
        pcb.matches.some(
          ({ project, unit, kind }) =>
            project === "eyeball" &&
            unit === "electronics-and-pcb" &&
            kind === "side_quest"
        )
      ).toBe(true);

      expect(
        foc.matches.some(
          ({ project, unit, kind }) =>
            project === "parol6" &&
            unit === "steppers-vs-foc" &&
            kind === "side_quest"
        )
      ).toBe(true);
    })
);

it.effect(
  "includes calibration after a prediction and keeps optional examples out of bench steps",
  () =>
    Effect.gen(function* checkBenchSteps() {
      const unit22 = yield* readProjectUnit("eyeball", "2.2");
      const steps = unit22.unit?.benchSteps.join(" ") ?? "";
      expect(steps).toMatch(
        /eyeball_zero\.center\(\).*eyeball_zero\.limits\(\).*gaze_grid\(\)/su
      );
      const unit23 = yield* readProjectUnit("eyeball", "2.3");
      expect(unit23.unit?.benchSteps.join(" ")).not.toContain(
        "Hypothetical result"
      );
    })
);

it.effect(
  "exposes relatedSideQuests on units and reads side quests directly via read_project_unit",
  () =>
    Effect.gen(function* checkReadProjectUnitSideQuests() {
      const unit21 = yield* readProjectUnit("eyeball", "2.1");
      expect(unit21.unit?.kind).toBe("unit");
      expect(unit21.unit?.relatedSideQuests.map(({ slug }) => slug)).toEqual([
        "servo-types",
        "electronics-and-pcb",
      ]);
      expect(
        unit21.unit?.relatedSideQuests.every(
          ({ kind }) => kind === "side_quest"
        )
      ).toBe(true);

      const servoTypes = yield* readProjectUnit("eyeball", "servo-types");
      expect(servoTypes.unit?.id).toBe("servo-types");
      expect(servoTypes.unit?.kind).toBe("side_quest");
      expect(servoTypes.unit?.url).toBe("/projects/eyeball/servo-types");
      expect((servoTypes.unit?.sections.length ?? 0) > 0).toBe(true);

      const steppersVsFoc = yield* readProjectUnit("parol6", "steppers-vs-foc");
      expect(steppersVsFoc.unit?.id).toBe("steppers-vs-foc");
      expect(steppersVsFoc.unit?.kind).toBe("side_quest");
      expect(steppersVsFoc.unit?.url).toBe("/projects/parol6/steppers-vs-foc");
    })
);
