import { suggestionRoute } from "@rat-stack/core/contracts";
import pagesJson from "@rat-stack/site/content" with { type: "json" };
import markdownJson from "@rat-stack/site/markdown" with { type: "json" };
import redirectsJson from "@rat-stack/site/redirects" with { type: "json" };
import { Effect, Option, Schema } from "effect";
import effectUiAssets from "virtual:joel-build-effect-ui-assets";

import { serveAgentSkill } from "../../site/src/agent-skills.js";
import { mcpPath, serveMcp } from "../../site/src/mcp.js";
import { PublishedPage } from "../../site/src/page.js";
import type { PublishedWikiPage } from "../../site/src/page.js";
import { serveWiki } from "../../site/src/worker.js";
import {
  lightThemeColor,
  themeInitScript,
} from "./features/theme-toggle-effect-ui.js";
import { escapeAttribute, readerMetadataHead } from "./reader-metadata.js";
import { negotiateDocument } from "./server/document-request.js";
import { renderNotFoundResponse } from "./server/not-found.js";
import { renderEffectUiReader } from "./server/reader-effect-ui.js";
import { workshopMove } from "./server/workshop-move.js";
import { suggestionEnabled } from "./suggestion-config.js";
import {
  loadSuggestionDatabase,
  serveSuggestion,
} from "./suggestion-intake.js";

const DocumentAssets = Schema.Struct({
  entryScript: Schema.String,
  modulePreloads: Schema.Array(Schema.String),
  stylesheets: Schema.Array(Schema.String),
});

const readerAssets = Schema.decodeUnknownSync(
  Schema.Struct({
    blueprints: DocumentAssets,
    reader: DocumentAssets,
    skills: DocumentAssets,
  })
)(effectUiAssets);

const redirects = new Map(Object.entries(redirectsJson));

const markdownByPath = new Map<string, string>(
  Object.entries(markdownJson).map(([route, text]) => [
    route === "/" ? "/index.md" : `${route}.md`,
    text,
  ])
);

const serveMarkdownTwin = (request: Request, pathname: string) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }

  const twin = markdownByPath.get(pathname);

  if (twin === undefined) {
    return null;
  }

  return new Response(request.method === "HEAD" ? null : twin, {
    status: 200,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};

const decodePublishedPage = Schema.decodeUnknownSync(PublishedPage);

const rawByPath = new Map<string, unknown>(
  pagesJson.map((entry) => [entry.path, entry] as const)
);

const decodedByPath = new Map<string, PublishedWikiPage>();

const findPageByPath = (path: string): Option.Option<PublishedWikiPage> => {
  const cached = decodedByPath.get(path);

  if (cached !== undefined) {
    return Option.some(cached);
  }

  const raw = rawByPath.get(path);

  if (raw === undefined) {
    return Option.none();
  }

  const decoded = decodePublishedPage(raw);

  decodedByPath.set(path, decoded);

  return Option.some(decoded);
};

const link = (rel: string, href: string) =>
  `<link rel="${rel}" crossorigin href="${escapeAttribute(href)}">`;

export const renderWikiPage = Effect.fn("reader.renderPage")(
  function* renderWiki(page: PublishedWikiPage) {
    const { title, canonical, effectUiVariant, html, handoff } =
      yield* renderEffectUiReader(page);

    const assets = readerAssets[effectUiVariant];

    return new Response(
      [
        "<!doctype html>",
        '<html lang="en">',
        `<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeAttribute(title)}</title>`,
        `<link rel="canonical" href="${escapeAttribute(canonical)}" />`,
        `<meta property="og:url" content="${escapeAttribute(canonical)}" />`,
        `<meta name="color-scheme" content="light dark"><meta name="theme-color" content="${lightThemeColor}"><script>${themeInitScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
        `${readerMetadataHead(title, page.social)}${handoff}`,
        ...assets.modulePreloads.map((href) => link("modulepreload", href)),
        ...assets.stylesheets.map((href) => link("stylesheet", href)),
        `</head><body>${html}`,
        `<script type="module" crossorigin src="${escapeAttribute(assets.entryScript)}"></script>`,
        "</body></html>",
      ].join("\n"),
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
);

const route = (request: Request, pathname: string) => {
  const target = redirects.get(pathname.replace(/\/$/u, ""));

  if (target !== undefined) {
    return Promise.resolve(
      new Response(null, { status: 301, headers: { Location: target } })
    );
  }

  if (pathname === mcpPath) {
    return serveMcp(request);
  }

  return Effect.runPromise(
    pathname === suggestionRoute
      ? serveSuggestion(request, loadSuggestionDatabase, suggestionEnabled)
      : serveWiki(request, findPageByPath, renderWikiPage, (path) =>
          renderNotFoundResponse(path, readerAssets.reader)
        )
  );
};

interface WebsiteBindings {
  readonly ASSETS?: { readonly fetch: (request: Request) => Promise<Response> };
}

// @effect-diagnostics-next-line asyncFunction:off -- Worker fetch is a native promise boundary.
export const fetchPage = async (
  request: Request,
  bindings?: WebsiteBindings
) => {
  const url = new URL(request.url);
  const move = workshopMove(url, request.method);

  if (move) {
    return move;
  }

  const { pathname } = url;

  if (
    bindings?.ASSETS &&
    (request.method === "GET" || request.method === "HEAD") &&
    pathname !== mcpPath &&
    pathname !== suggestionRoute
  ) {
    const asset = await bindings.ASSETS.fetch(request);

    if (asset.status !== 404) {
      return asset;
    }

    await asset.body?.cancel();
  }

  const agentSkill = serveAgentSkill(request, pathname);

  if (agentSkill !== null) {
    if (request.method === "HEAD") {
      await agentSkill.body?.cancel();

      return new Response(null, {
        status: agentSkill.status,
        headers: agentSkill.headers,
      });
    }

    return agentSkill;
  }

  const markdownTwin = serveMarkdownTwin(request, pathname);

  if (markdownTwin !== null) {
    return markdownTwin;
  }

  const document = negotiateDocument(request, pathname);

  if (document instanceof Response) {
    return document;
  }

  const response = await route(request, pathname);
  const headers = new Headers(response.headers);

  if (document !== null) {
    headers.append("Vary", document);
  }

  if (request.method === "HEAD") {
    await response.body?.cancel();

    return new Response(null, { status: response.status, headers });
  }

  return document === null
    ? response
    : new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
};

export default { fetch: fetchPage };
