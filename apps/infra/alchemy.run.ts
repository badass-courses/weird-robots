import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { fateDb, fateDbBinding } from "alchemy-fatedb";
import { Config, Effect } from "effect";

const pageSourcesOutsideWeb = [
  "**/*",
  "../site/**",
  "../../packages/*/src/**",
  "../../.brain/**",
];

export default Alchemy.Stack(
  "JoelBuild",
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* stack() {
    const suggestionFlag = yield* Config.String("VITE_SUGGEST_VIDEO").pipe(
      Config.withDefault("0")
    );

    const suggestions = yield* Cloudflare.D1.Database("Suggestions", {
      migrations: "./migrations/suggestions",
    });

    const graphDb = yield* fateDb("GraphDB", {
      bucketName: "joel-build-fatedb-index",
      grants: {
        console: { "*": ["read", "write"] },
        "joel-build-web": { wiki: ["read", "write"] },
      },
      main: "./src/fatedb.worker.ts",
      name: "joel-build-fatedb",
    });

    const bindings = {
      FATEDB: fateDbBinding(graphDb.worker, {
        clientId: "joel-build-web",
        entrypoint: "JoelBuildWebClient",
      }),
      SUGGESTIONS: suggestions,
    };

    const website = yield* Cloudflare.Website.Vite("Website", {
      main: "./src/entry.server.ts",
      name: "joel-build",
      rootDir: "../web",
      memo: { include: pageSourcesOutsideWeb, lockfile: true },
      domain: {
        name: "weirdrobots.com",
        aliases: ["www.weirdrobots.com", "joel.build"],
      },
      workersDev: false,
      env:
        suggestionFlag === "1"
          ? { ...bindings, VITE_SUGGEST_VIDEO: "1" }
          : bindings,
      assets: { htmlHandling: "drop-trailing-slash", runWorkerFirst: true },
    });

    return { url: website.url };
  })
);
