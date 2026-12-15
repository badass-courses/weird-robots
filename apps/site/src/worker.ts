import { Effect, Option } from "effect";

import type { WikiPage } from "./page.js";

export const serveWiki = <Page extends WikiPage, E, R>(
  request: Request,
  findPage: (path: string) => Option.Option<Page>,
  render: (page: Page) => Effect.Effect<Response, E, R>,
  renderNotFound?: (path: string) => Effect.Effect<Response, E, R>
): Effect.Effect<Response, E, R> => {
  const { pathname } = new URL(request.url);
  const headers = new Headers();

  if (request.method !== "GET" && request.method !== "HEAD") {
    headers.set("Allow", "GET, HEAD");

    return Effect.succeed(new Response(null, { headers, status: 405 }));
  }

  const path = pathname === "/" ? pathname : pathname.replace(/\/$/u, "");

  return Option.match(findPage(path), {
    onNone: () =>
      renderNotFound === undefined
        ? Effect.succeed(
            new Response(request.method === "HEAD" ? null : "Page not found", {
              headers,
              status: 404,
            })
          )
        : renderNotFound(path),
    onSome: render,
  });
};
