// @effect-diagnostics-next-line nodeBuiltinImport:off -- Bridge Vite's Node HTTP server to the Worker's Fetch handler.
import { Readable } from "node:stream";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Stream the Worker response with backpressure.
import { pipeline } from "node:stream/promises";

import { Schema } from "effect";
import type { Plugin } from "vite";

import { fetchFromWorker, WorkerModule } from "./worker-fetch.js";

const forbiddenMethods = new Set(["CONNECT", "TRACE", "TRACK"]);

const requestUrl = (scheme: string, host: string, target: string) => {
  const base = URL.parse(`${scheme}://${host}`);

  if (base === null) {
    return null;
  }

  const url = URL.parse(target, base);

  return url?.origin === base.origin ? url : null;
};

export const readerDev = (): Plugin => ({
  name: "joel-build:reader-dev",
  apply: "serve",
  configureServer(server) {
    return () => {
      if (process.env.ALCHEMY_CLOUDFLARE_VITE_INJECTED === "1") {
        return;
      }

      server.middlewares.use((incoming, outgoing, next) => {
        const send = async () => {
          try {
            const url = requestUrl(
              server.config.server.https === undefined ? "http" : "https",
              incoming.headers.host ?? "localhost",
              incoming.url ?? "/"
            );

            const method = incoming.method ?? "GET";

            if (url === null || forbiddenMethods.has(method)) {
              outgoing.statusCode = url === null ? 400 : 405;

              if (outgoing.statusCode === 405) {
                outgoing.setHeader(
                  "Allow",
                  "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS"
                );
              }

              outgoing.end();

              return;
            }

            const headers = new Headers();

            for (
              let index = 0;
              index < incoming.rawHeaders.length;
              index += 2
            ) {
              const key = incoming.rawHeaders[index];
              const value = incoming.rawHeaders[index + 1];

              if (key !== undefined && value !== undefined) {
                headers.append(key, value);
              }
            }

            const body: unknown =
              method === "GET" || method === "HEAD"
                ? undefined
                : Readable.toWeb(incoming);

            const common = { method, headers };

            const init =
              body instanceof ReadableStream
                ? { ...common, body, duplex: "half" }
                : common;

            const worker = Schema.decodeUnknownSync(WorkerModule)(
              await server.ssrLoadModule("/src/entry.server.ts")
            );

            const response = await fetchFromWorker(
              worker,
              new Request(url, init)
            );

            outgoing.writeHead(
              response.status,
              Object.fromEntries(response.headers)
            );

            if (response.body === null) {
              outgoing.end();
            } else {
              await pipeline(response.body, outgoing);
            }
          } catch (error) {
            // oxlint-disable-next-line node/callback-return -- The callback is the final statement of this async catch.
            next(error);
          }
        };

        void send();
      });
    };
  },
});
