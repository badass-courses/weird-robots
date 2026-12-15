// @effect-diagnostics-next-line nodeBuiltinImport:off -- Static export writes the Vite client directory.
import { mkdir, writeFile } from "node:fs/promises";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Resolve emitted Vite paths within the build directories.
import path from "node:path";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Vite emits a native ESM entry.
import { pathToFileURL } from "node:url";

import { Schema } from "effect";
import type { Plugin } from "vite";

import { prerenderOrigin } from "./src/prerender-origin.js";
import { fetchFromWorker, WorkerModule } from "./worker-fetch.js";

export const prerender = (routes: readonly string[]): Plugin => {
  let serverEntry: string | undefined;

  return {
    name: "joel-build:prerender",
    apply: "build",
    sharedDuringBuild: true,
    generateBundle(_options, bundle) {
      if (this.environment.name !== "ssr") {
        return;
      }

      const entries = Object.values(bundle).flatMap((chunk) =>
        chunk.type === "chunk" && chunk.isEntry ? [chunk.fileName] : []
      );

      if (entries.length !== 1) {
        this.error(`Expected one Worker entry; got ${entries.join(", ")}`);
      }

      [serverEntry] = entries;
    },
    buildApp: {
      order: "post",
      async handler({ environments }) {
        const { client, ssr } = environments;

        if (
          client === undefined ||
          ssr === undefined ||
          serverEntry === undefined
        ) {
          throw new Error(
            "Prerender requires completed client and Worker builds"
          );
        }

        const out = path.resolve(
          client.config.root,
          client.config.build.outDir
        );

        const entry = pathToFileURL(
          path.resolve(ssr.config.root, ssr.config.build.outDir, serverEntry)
        );

        const worker = Schema.decodeUnknownSync(WorkerModule)(
          await import(entry.href)
        );

        for (const route of routes) {
          const url = new URL(route, prerenderOrigin);
          const file = path.resolve(out, `.${route}/index.html`);

          if (
            url.origin !== prerenderOrigin ||
            !file.startsWith(`${out}${path.sep}`)
          ) {
            throw new Error(`Invalid prerender route ${route}`);
          }

          // oxlint-disable-next-line eslint/no-await-in-loop -- Bound the memory used by large reader documents.
          const response = await fetchFromWorker(worker, new Request(url));

          if (
            response.status !== 200 ||
            response.headers.get("Content-Type")?.startsWith("text/html") !==
              true
          ) {
            throw new Error(
              `Prerender returned ${response.status} for ${route}`
            );
          }

          // oxlint-disable-next-line eslint/no-await-in-loop -- Write each document before rendering the next.
          const html = await response.text();
          // oxlint-disable-next-line eslint/no-await-in-loop -- Create the parent directory before writing the document.
          await mkdir(path.dirname(file), { recursive: true });
          // oxlint-disable-next-line eslint/no-await-in-loop -- Refuse collisions with public files.
          await writeFile(file, html, { flag: "wx" });
        }
      },
    },
  };
};
