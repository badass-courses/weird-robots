import { fileURLToPath } from "node:url";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Console, Effect, FileSystem, Layer, Schema } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import { Parser } from "htmlparser2";

const pathPattern = /^\/(?:[\w.-]+\/)*[\w.-]*$/u;

const TargetPath = Schema.String.check(Schema.isPattern(pathPattern));

const SourcePath = Schema.Union([
  TargetPath,
  Schema.Literals(["/api/*", "/rpc*", "/operator/*"]),
]);

const Fragment = Schema.String.check(Schema.isPattern(/^#[\w-]+$/u));

const RedirectMap = Schema.NonEmptyArray(
  Schema.Struct({
    evidence: Schema.NonEmptyArray(Schema.NonEmptyString),
    fragments: Schema.optionalKey(Schema.NonEmptyArray(Fragment)),
    from: SourcePath,
    note: Schema.optionalKey(Schema.NonEmptyString),
    rule: Schema.Literals([
      "council 3/3",
      "council 2/3",
      "desk IA",
      "open: needs Joel",
    ]),
    status: Schema.Literals([301, 410, "keep", "none"]),
    to: Schema.NullOr(TargetPath),
  })
);

const collectTargets = (rows: typeof RedirectMap.Type, base: URL) => {
  const sources = new Set<string>();
  const targets = new Map<string, Set<string>>();

  for (const { fragments, from, status, to } of rows) {
    if (sources.has(from)) {
      throw new Error(`Duplicate source: ${from}`);
    }

    sources.add(from);

    if ((status === 301) !== (to !== null) || (fragments && to === null)) {
      throw new Error(`Only a 301 row may have a target or fragments: ${from}`);
    }

    if (to === null) {
      continue;
    }

    if (new URL(to, base).pathname !== to) {
      throw new Error(`Target must be a canonical path: ${to}`);
    }

    const ids = targets.get(to) ?? new Set<string>();

    for (const fragment of fragments ?? []) {
      ids.add(fragment.slice(1));
    }

    targets.set(to, ids);
  }

  return targets;
};

const checkTarget = Effect.fnUntraced(
  function* checkTarget(
    base: URL,
    path: string,
    expectedIds: ReadonlySet<string>
  ) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient);

    const response = yield* client.get(new URL(path, base), {
      headers: { accept: "text/html" },
    });

    if (response.status !== 200 || expectedIds.size === 0) {
      return response.status === 200
        ? []
        : [`${path}: HTTP ${response.status}`];
    }

    const missing = new Set(expectedIds);

    const parser = new Parser({
      onopentag(_tag, attributes) {
        if (attributes.id !== undefined) {
          missing.delete(attributes.id);
        }
      },
    });

    parser.end(yield* response.text);

    return [...missing].map((id) => `${path}: missing #${id}`);
  },
  Effect.scoped,
  Effect.timeout("10 seconds")
);

const readBase = () => {
  const [input] = process.argv.slice(2);

  if (input === undefined || input === "" || process.argv.length !== 3) {
    throw new Error(
      "Usage: pnpm --filter @rat-stack/site check:parol6-redirects <base URL>"
    );
  }

  const base = new URL(input);

  if (
    (base.protocol !== "http:" && base.protocol !== "https:") ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw new Error(
      "Base URL must be an HTTP(S) origin without credentials, path, query or fragment."
    );
  }

  return base;
};

const check = Effect.gen(function* check() {
  const base = yield* Effect.try({ try: readBase, catch: String });
  const fs = yield* FileSystem.FileSystem;

  const file = fileURLToPath(
    new URL("../../../.brain/data/parol6-redirects/map.json", import.meta.url)
  );

  const decode = Schema.decodeUnknownEffect(
    Schema.fromJsonString(RedirectMap),
    {
      onExcessProperty: "error",
    }
  );

  const rows = yield* fs.readFileString(file).pipe(Effect.flatMap(decode));

  const targets = yield* Effect.try({
    try: () => collectTargets(rows, base),
    catch: String,
  });

  yield* Console.log(
    `${rows.length} unique sources; checking ${targets.size} targets on ${base.origin}`
  );

  const failures: string[] = [];

  for (const [path, ids] of targets) {
    const problems = yield* checkTarget(base, path, ids).pipe(
      Effect.catch((error) => Effect.succeed([`${path}: ${error.message}`]))
    );

    failures.push(...problems);
  }

  if (failures.length > 0) {
    return yield* Effect.fail(failures.join("\n"));
  }

  return yield* Console.log("All targets and fragment IDs verified.");
});

NodeRuntime.runMain(
  check.pipe(
    Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer)),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
    Effect.tapError(Console.error)
  ),
  { disableErrorReporting: true }
);
