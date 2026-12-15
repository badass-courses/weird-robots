import { FateDB, layerFromBinding } from "alchemy-fatedb/client";
import type {
  FactInput,
  FateDBServiceBinding,
  QueryOptions,
  TransactionOptions,
  TransactionReceipt,
} from "alchemy-fatedb/client";
import { Effect, Schema } from "effect";

import type { WikiPage } from "../../../site/src/page.js";

export const WIKI_GRAPH_ID = "wiki";

const WIKI_FACT_SOURCE = "app:joel-build-web";

const DEFAULT_BATCH_SIZE = 250;

export class WikiGraphUnavailable extends Schema.TaggedError<
  WikiGraphUnavailable,
  { readonly brand: unique symbol }
>()("WikiGraphUnavailable", { cause: Schema.Defect() }) {}

export const loadFateDbBinding: Effect.Effect<
  FateDBServiceBinding | undefined,
  WikiGraphUnavailable
> = Effect.tryPromise({
  try: () => import("cloudflare:workers"),
  catch: (cause) => new WikiGraphUnavailable({ cause }),
}).pipe(Effect.map(({ env }) => env.FATEDB));

export const wikiGraphLayer = (binding: FateDBServiceBinding) =>
  layerFromBinding(binding, WIKI_GRAPH_ID);

const normalizeRoute = (raw: string): string => {
  const trimmed = raw.trim();

  if (trimmed === "" || trimmed === "/") {
    return "/";
  }

  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
};

export const wikiEntityId = (path: string): string =>
  `page:${normalizeRoute(path)}`;

export const wikiSection = (path: string): string => {
  const route = normalizeRoute(path);

  if (route === "/") {
    return "home";
  }

  const segments = route.slice(1).split("/");

  if (segments[0] === "projects" && segments[1] === "ideas") {
    return "ideas";
  }

  return segments[0] ?? "other";
};

export const wikiPagesToFacts = (
  pages: readonly Pick<WikiPage, "path" | "title" | "found" | "related">[]
): readonly FactInput[] => {
  const facts: FactInput[] = [];
  const outgoing = new Map<string, Set<string>>();

  for (const page of pages) {
    const route = normalizeRoute(page.path);
    const entity = wikiEntityId(route);

    facts.push(
      {
        entity,
        field: "wiki:path",
        source: WIKI_FACT_SOURCE,
        value: { type: "text", value: route },
      },
      {
        entity,
        field: "wiki:title",
        source: WIKI_FACT_SOURCE,
        value: { type: "text", value: page.title },
      },
      {
        entity,
        field: "wiki:section",
        source: WIKI_FACT_SOURCE,
        value: { type: "text", value: wikiSection(route) },
      }
    );

    if (page.found.trim() !== "") {
      facts.push({
        entity,
        field: "wiki:found",
        source: WIKI_FACT_SOURCE,
        value: { type: "text", value: page.found.trim() },
      });
    }

    for (const backlink of page.related) {
      const sourceEntity = wikiEntityId(backlink.url);
      let targets = outgoing.get(sourceEntity);

      if (targets === undefined) {
        targets = new Set<string>();
        outgoing.set(sourceEntity, targets);
      }

      targets.add(entity);
    }
  }

  for (const [sourceEntity, targets] of outgoing) {
    facts.push({
      entity: sourceEntity,
      field: "wiki:links_to",
      source: WIKI_FACT_SOURCE,
      value: {
        type: "list",
        value: [...targets].map((target) => ({
          type: "reference",
          value: target,
        })),
      },
    });
  }

  return facts;
};

const batchTransactionOptions = (
  options:
    | Pick<TransactionOptions, "clientRequestToken" | "readToken">
    | undefined,
  offset: number
): Pick<TransactionOptions, "clientRequestToken" | "readToken"> => {
  const token = options?.clientRequestToken;
  const readToken = options?.readToken;

  if (token !== undefined && readToken !== undefined) {
    return { clientRequestToken: `${token}:${offset}`, readToken };
  }

  if (token !== undefined) {
    return { clientRequestToken: `${token}:${offset}` };
  }

  if (readToken !== undefined) {
    return { readToken };
  }

  return {};
};

export const syncWikiGraph = (
  pages: readonly Pick<WikiPage, "path" | "title" | "found" | "related">[],
  options?: Pick<TransactionOptions, "clientRequestToken" | "readToken"> & {
    readonly batchSize?: number;
  }
) =>
  Effect.gen(function* syncWiki() {
    const db = yield* FateDB;
    const facts = wikiPagesToFacts(pages);
    const batchSize = Math.max(1, options?.batchSize ?? DEFAULT_BATCH_SIZE);
    let lastReceipt: TransactionReceipt | null = null;

    for (let offset = 0; offset < facts.length; offset += batchSize) {
      const chunk = facts.slice(offset, offset + batchSize);
      const txOptions = batchTransactionOptions(options, offset);

      lastReceipt = yield* db.transact(chunk, txOptions);
    }

    return {
      factsWritten: facts.length,
      receipt: lastReceipt,
    } as const;
  });

export const queryWikiGraph = (
  datalog: string,
  options?: Pick<QueryOptions, "readToken" | "consistency" | "maxStalenessMs">
) =>
  Effect.gen(function* runWikiQuery() {
    const db = yield* FateDB;

    return yield* db.query(datalog, options);
  });
