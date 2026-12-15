// @effect-diagnostics-next-line nodeBuiltinImport:off -- Compare served bytes with the checked-in test fixtures.
import { readdirSync, readFileSync, statSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { wikiToolBindings } from "@rat-stack/site/wiki-tools";
import { Effect, Schema } from "effect";
import * as McpSchema from "effect/ai/McpSchema";

import { fetchPage } from "../src/entry.server.js";

const endpoint = "https://weirdrobots.com/mcp";

const modern = "2026-07-28";

const extension = "io.modelcontextprotocol/skills";

const clientInfo = { name: "joel-build-test", version: "1.0.0" };

const meta = {
  "io.modelcontextprotocol/protocolVersion": modern,
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": clientInfo,
};

const handle = (request: Request) => Effect.promise(() => fetchPage(request));

type Params = Readonly<Record<string, Schema.Json>>;

const post = (
  method: string,
  params: Params,
  headers: Record<string, string>
) =>
  handle(
    new Request(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
  );

const rpc = (method: string, params: Params = {}, name?: string) => {
  const headers = { "MCP-Protocol-Version": modern, "Mcp-Method": method };

  return post(
    method,
    { ...params, _meta: meta },
    name === undefined ? headers : { ...headers, "Mcp-Name": name }
  );
};

const Envelope = Schema.fromJsonString(
  Schema.Union([
    Schema.Struct({ result: Schema.Json }),
    Schema.Struct({
      error: Schema.Struct({ code: Schema.Int, message: Schema.String }),
    }),
  ])
);

const readJson = (response: Response) =>
  Effect.promise(() => response.text()).pipe(
    Effect.flatMap((body) =>
      Schema.decodeUnknownEffect(Envelope)(
        response.headers.get("content-type")?.includes("text/event-stream") ===
          true
          ? body
              .split("\n")
              .findLast((line) => line.startsWith("data: "))
              ?.slice(6)
          : body
      )
    )
  );

const result =
  <S extends Schema.Top>(schema: S) =>
  (response: Response) => {
    expect(response.status).toBe(200);

    return readJson(response).pipe(
      Effect.flatMap((message) =>
        Schema.decodeUnknownEffect(schema)(
          "result" in message ? message.result : message
        )
      )
    );
  };

const discovery = result(
  Schema.Struct({
    capabilities: Schema.Struct({
      resources: Schema.Record(Schema.String, Schema.Unknown),
      extensions: Schema.Record(Schema.String, Schema.Unknown),
    }),
  })
);

const cacheFields = {
  ttlMs: Schema.Int,
  cacheScope: Schema.Literals(["private", "public"]),
};

const listing = result(
  Schema.Struct({ skills: Schema.Array(McpSchema.Skill), ...cacheFields })
);

const read = result(
  Schema.Struct({
    contents: Schema.Array(
      Schema.Struct({ uri: Schema.String, text: Schema.String })
    ),
  })
);

const AgentSkillsIndexSchema = Schema.fromJsonString(
  Schema.Struct({
    $schema: Schema.Literal(
      "https://schemas.agentskills.io/discovery/0.2.0/schema.json"
    ),
    skills: Schema.Array(
      Schema.Struct({
        name: Schema.NonEmptyString,
        type: Schema.Literal("skill-md"),
        description: Schema.NonEmptyString,
        url: Schema.NonEmptyString,
        digest: Schema.NonEmptyString,
      })
    ),
  })
);

const verifyBytes = (
  resource: McpSchema.SkillResource,
  bytes: Uint8Array<ArrayBuffer>
) =>
  Effect.gen(function* verifyResourceIntegrity() {
    const hash = yield* Effect.promise(() =>
      crypto.subtle.digest("SHA-256", bytes)
    );

    expect(`sha256:${Buffer.from(hash).toString("hex")}`).toBe(resource.digest);
    expect(bytes.byteLength).toBe(resource.size);
  });

const listSkillFilesOnDisk = (name: string) => {
  const dirUrl = new URL(`../../../skills/${name}/`, import.meta.url);
  const raw = readdirSync(dirUrl, { recursive: true, encoding: "utf-8" });

  return raw
    .flatMap((entry) => {
      const normalized = entry.replaceAll("\\", "/");
      const full = new URL(normalized, dirUrl);

      return statSync(full).isFile() ? [normalized] : [];
    })
    .toSorted();
};

it.effect(
  "declares Skills and resources in modern discovery and legacy initialization",
  () =>
    Effect.gen(function* discoverSkills() {
      const current = yield* rpc("server/discover").pipe(
        Effect.flatMap(discovery)
      );

      const legacy = yield* post(
        "initialize",
        { clientInfo, capabilities: {}, protocolVersion: "2025-11-25" },
        {}
      ).pipe(Effect.flatMap(discovery));

      for (const { capabilities } of [current, legacy]) {
        expect(capabilities.resources).toBeDefined();
        expect(capabilities.extensions[extension]).toEqual({
          directoryRead: true,
        });
      }
    })
);

it.effect(
  "serves every authored skill file (including nested references) byte for byte with verified manifests",
  () =>
    Effect.gen(function* verifySkillManifest() {
      const { skills, ttlMs, cacheScope } = yield* rpc("skills/list").pipe(
        Effect.flatMap(listing)
      );

      const names = [
        "eyeball-build",
        "joel-build-mentor",
        "pattern-language",
        "research-a-build-video",
        "suggest-a-video",
      ];

      expect(ttlMs).toBeGreaterThanOrEqual(0);
      expect(cacheScope).toBe("private");
      expect(
        skills.map(({ frontmatter }) => frontmatter.name).toSorted()
      ).toEqual(names);

      for (const skill of skills) {
        const { name } = skill.frontmatter;
        const directory = `skill://joel-build/${name}`;
        const uri = `${directory}/SKILL.md`;
        expect(skill.uri).toBe(uri);

        const expectedFiles = listSkillFilesOnDisk(name);

        const source = readFileSync(
          new URL(`../../../skills/${name}/SKILL.md`, import.meta.url),
          "utf-8"
        );

        const description = /^description: (?<description>.+)$/mu.exec(source)
          ?.groups?.description;

        expect(skill.frontmatter).toEqual({ name, description });
        expect(skill.resources).not.toBe("dynamic");

        if (skill.resources === "dynamic") {
          throw new Error(`Expected a static manifest for ${uri}`);
        }

        const expectedUris = expectedFiles.map(
          (relativePath) => `${directory}/${relativePath}`
        );

        expect(
          skill.resources.map((resource) => resource.uri).toSorted()
        ).toEqual(expectedUris);

        if (name === "eyeball-build") {
          expect(expectedFiles).toEqual([
            "SKILL.md",
            "references/bench-safety-and-firmware.md",
            "references/class-1-cardboard.md",
            "references/class-2-alpha-1.md",
            "references/solidcraft-cad-bridge.md",
            "references/teardown-and-troubleshoot.md",
          ]);
        }

        const fetched = yield* rpc("skills/get", { uri }).pipe(
          Effect.flatMap(
            result(Schema.Struct({ skill: McpSchema.Skill, ...cacheFields }))
          )
        );

        expect(fetched).toEqual({ skill, ttlMs, cacheScope });

        const children = yield* rpc("resources/directory/read", {
          uri: directory,
        }).pipe(
          Effect.flatMap(
            result(
              Schema.Struct({ resources: Schema.Array(McpSchema.Resource) })
            )
          )
        );

        expect(children.resources.map((child) => child.uri)).toContain(uri);

        if (name === "eyeball-build") {
          const references = yield* rpc("resources/directory/read", {
            uri: `${directory}/references`,
          }).pipe(
            Effect.flatMap(
              result(
                Schema.Struct({ resources: Schema.Array(McpSchema.Resource) })
              )
            )
          );

          expect(
            references.resources.map((child) => child.uri).toSorted()
          ).toEqual(
            expectedFiles
              .filter((file) => file.startsWith("references/"))
              .map((file) => `${directory}/${file}`)
          );
        }

        for (const resource of skill.resources) {
          const relativePath = resource.uri.slice(`${directory}/`.length);

          const expectedText = readFileSync(
            new URL(`../../../skills/${name}/${relativePath}`, import.meta.url),
            "utf-8"
          );

          const { contents } = yield* rpc(
            "resources/read",
            { uri: resource.uri },
            resource.uri
          ).pipe(Effect.flatMap(read));

          expect(contents).toEqual([{ uri: resource.uri, text: expectedText }]);

          for (const { text } of contents) {
            yield* verifyBytes(resource, new TextEncoder().encode(text));
          }
        }
      }
    })
);

it.effect(
  "serves /.well-known/agent-skills/index.json and skill files matching the static export and SHA-256 digests",
  () =>
    Effect.gen(function* verifyWellKnownSkills() {
      const response = yield* handle(
        new Request(
          "https://weirdrobots.com/.well-known/agent-skills/index.json"
        )
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "application/json"
      );

      const body = yield* Effect.promise(() => response.text());

      const exported = readFileSync(
        new URL(
          "../dist/client/.well-known/agent-skills/index.json",
          import.meta.url
        ),
        "utf-8"
      );

      expect(body).toBe(exported);

      const decoded = yield* Schema.decodeEffect(AgentSkillsIndexSchema)(body);

      expect(decoded.skills.map((skill) => skill.name).toSorted()).toEqual([
        "eyeball-build",
        "joel-build-mentor",
        "pattern-language",
        "research-a-build-video",
        "suggest-a-video",
      ]);

      for (const skill of decoded.skills) {
        expect(skill.url).toBe(
          `/.well-known/agent-skills/${skill.name}/SKILL.md`
        );

        const skillResponse = yield* handle(
          new Request(`https://weirdrobots.com${skill.url}`)
        );

        expect(skillResponse.status).toBe(200);
        const skillText = yield* Effect.promise(() => skillResponse.text());

        const onDisk = readFileSync(
          new URL(`../../../skills/${skill.name}/SKILL.md`, import.meta.url),
          "utf-8"
        );

        expect(skillText).toBe(onDisk);

        const hash = yield* Effect.promise(() =>
          crypto.subtle.digest("SHA-256", new TextEncoder().encode(skillText))
        );

        expect(`sha256:${Buffer.from(hash).toString("hex")}`).toBe(
          skill.digest
        );
      }

      const referenceResponse = yield* handle(
        new Request(
          "https://weirdrobots.com/.well-known/agent-skills/eyeball-build/references/class-1-cardboard.md"
        )
      );

      expect(referenceResponse.status).toBe(200);

      const head = yield* handle(
        new Request(
          "https://weirdrobots.com/.well-known/agent-skills/index.json",
          {
            method: "HEAD",
          }
        )
      );

      expect(head.status).toBe(200);
      expect(head.body).toBeNull();

      const missing = yield* handle(
        new Request(
          "https://weirdrobots.com/.well-known/agent-skills/unknown/SKILL.md"
        )
      );

      expect(missing.status).toBe(404);
    })
);

it.effect(
  "detects a single changed byte in a file returned after listing",
  () =>
    Effect.gen(function* detectTampering() {
      const { skills } = yield* rpc("skills/list").pipe(
        Effect.flatMap(listing)
      );

      const files = skills[0]?.resources;
      const resource = files === "dynamic" ? undefined : files?.[0];

      if (resource === undefined) {
        throw new Error("Expected a manifest with at least one file");
      }

      const { uri } = resource;

      const { contents } = yield* rpc("resources/read", { uri }, uri).pipe(
        Effect.flatMap(read)
      );

      const bytes = new TextEncoder().encode(contents[0]?.text);
      const [first] = bytes;

      if (first === undefined) {
        throw new Error("Empty served skill");
      }

      yield* verifyBytes(resource, bytes);
      bytes[0] = first === 0 ? 1 : 0;
      expect(bytes.byteLength).toBe(resource.size);
      const detected = yield* Effect.exit(verifyBytes(resource, bytes));
      expect(detected._tag).toBe("Failure");
    })
);

it.effect("returns invalid params for an unknown skill URI", () =>
  Effect.gen(function* unknownSkill() {
    const response = yield* rpc("skills/get", {
      uri: "skill://joel-build/unknown/SKILL.md",
    });

    const message = yield* readJson(response);
    expect(message).toMatchObject({ error: { code: -32_602 } });
  })
);

it.effect(
  "returns reviewed video sections and keeps observations separate from quotes",
  () =>
    Effect.gen(function* checkReviewedEvidence() {
      const breakdown = yield* rpc(
        "tools/call",
        {
          name: "channel_breakdown",
          arguments: { slug: "robert-skinner" },
        },
        "channel_breakdown"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      const evidence = yield* rpc(
        "tools/call",
        {
          name: "pattern_videos",
          arguments: { pattern: "ask-the-audience-mid-build" },
        },
        "pattern_videos"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      expect(JSON.stringify(breakdown.structuredContent)).toContain(
        "/channels/robert-skinner/breakdown/HHRPS41m8eU#build-and-payoff"
      );
      expect(JSON.stringify(breakdown.structuredContent)).toContain(
        "/channels/robert-skinner/breakdown/mKsrxO2bM0c#build-and-payoff"
      );
      expect(JSON.stringify(evidence.structuredContent)).toContain(
        '"observation":"The maker leaves the acrylic finish undecided'
      );
      expect(JSON.stringify(evidence.structuredContent)).toContain(
        '"quote":""'
      );
    })
);

it.effect(
  "exposes eyeball curriculum units, spoiler-guarded agent instructions, and asset search over MCP",
  () =>
    Effect.gen(function* checkCurriculumTools() {
      const projects = yield* rpc(
        "tools/call",
        { name: "list_projects", arguments: {} },
        "list_projects"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      const projectsJson = JSON.stringify(projects.structuredContent);
      expect(projectsJson).toContain('"slug":"eyeball"');
      expect(projectsJson).toContain('"id":"1.1"');
      expect(projectsJson).toContain('"id":"2.3"');
      expect(projectsJson).toContain('"print-tolerances"');

      const unit11 = yield* rpc(
        "tools/call",
        {
          name: "read_project_unit",
          arguments: { project: "eyeball", unit: "1.1" },
        },
        "read_project_unit"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      const unit11Json = JSON.stringify(unit11.structuredContent);
      expect(unit11Json).toContain("cardboard-four-bar.svg");
      expect(unit11Json).toContain("first-build.pdf");
      expect(unit11Json).toContain("rocker-mat-a4.svg");
      expect(unit11Json).toContain("SPOILER LOCK");
      expect(unit11Json).toContain("51.77 deg");
      expect(unit11Json).toContain("65 mm");
      expect(unit11Json).toContain(
        '"predictPrompts":["Roughly how many degrees'
      );
      expect(unit11Json).toContain('"doneCheck":"Bench test:');
      expect(unit11Json).not.toContain("Cold overhead clip");

      const unit22 = yield* rpc(
        "tools/call",
        {
          name: "read_project_unit",
          arguments: { project: "eyeball", unit: "2.2" },
        },
        "read_project_unit"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      const unit22Json = JSON.stringify(unit22.structuredContent);
      expect(unit22Json).toContain("instructables.com");
      expect(unit22Json).toContain("Notion 2019 dual-eye zip trap");
      expect(unit22Json).toContain(
        '"predictPrompts":["When the eyeball looks upward'
      );
      expect(unit22Json).toContain('"doneCheck":"Bench test:');

      const search = yield* rpc(
        "tools/call",
        {
          name: "search_curriculum",
          arguments: { project: "eyeball", query: "stage1-servo-mount" },
        },
        "search_curriculum"
      ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

      const searchJson = JSON.stringify(search.structuredContent);
      expect(searchJson).toContain("stage1-servo-mount.3mf");
      expect(searchJson).toContain("/projects/eyeball/first-servo");
      expect(searchJson).toContain("/projects/eyeball/cad-specs");
    })
);

it.effect(
  "serves exactly the WebMCP read tools and returns the same results",
  () =>
    Effect.gen(function* assertToolParity() {
      const { tools } = yield* rpc("tools/list").pipe(
        Effect.flatMap(result(McpSchema.ListToolsResult))
      );

      expect(tools.map(({ name }) => name).toSorted()).toEqual(
        Object.keys(wikiToolBindings).toSorted()
      );

      for (const { annotations } of tools) {
        expect(annotations?.readOnlyHint).toBe(true);
      }

      const cases = [
        [wikiToolBindings.read_pattern_library, {}],
        [wikiToolBindings.search_patterns, { query: "series" }],
        [wikiToolBindings.pattern_videos, { pattern: "series-arc" }],
        [wikiToolBindings.channel_breakdown, { slug: "sea2shed" }],
        [wikiToolBindings.channel_breakdown, { slug: "robert-skinner" }],
        [
          wikiToolBindings.pattern_videos,
          { pattern: "ask-the-audience-mid-build" },
        ],
        [wikiToolBindings.creator_pattern_matrix, { creator: "sea2shed" }],
        [wikiToolBindings.playbook_sections, { query: "title" }],
        [wikiToolBindings.list_projects, {}],
        [
          wikiToolBindings.read_project_unit,
          { project: "eyeball", unit: "1.1" },
        ],
        [
          wikiToolBindings.read_project_unit,
          { project: "eyeball", unit: "2.2" },
        ],
        [
          wikiToolBindings.search_curriculum,
          { project: "eyeball", query: "PCA9685" },
        ],
      ] as const;

      for (const [tool, args] of cases) {
        const output = yield* rpc(
          "tools/call",
          { name: tool.name, arguments: args },
          tool.name
        ).pipe(Effect.flatMap(result(McpSchema.CallToolResult)));

        expect(output.isError).not.toBe(true);
        const browser = yield* Effect.promise(() => tool.execute(args));
        expect(output.structuredContent).toEqual(browser);
      }
    })
);
