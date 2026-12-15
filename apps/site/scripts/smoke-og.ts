import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Config, Console, Effect, Schema } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";

import {
  briefPath,
  ogImageType,
  siteHost,
  socialOrigin,
} from "../src/social.ts";
import { verifySocialHead, verifySocialPng } from "./og-contract.ts";
import { socialRoutes } from "./og-export.ts";

const decodeLiveBrief = Schema.decodeUnknownEffect(
  Schema.Struct({
    route: Schema.String,
    card: Schema.String,
    alt: Schema.NonEmptyString,
    briefDigest: Schema.String.check(Schema.isPattern(/^[a-f\d]{64}$/u)),
  })
);

const request = { headers: { "User-Agent": "Twitterbot/1.0" } };

const checkRoute = Effect.fn("checkOgRoute")(
  function* checkRoute(route: string, origin: string) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient).pipe(
      HttpClient.retryTransient({ times: 2 })
    );

    const page = yield* client.get(new URL(route, origin), request);

    if (page.status !== 200) {
      return yield* Effect.fail(
        `${route}: Twitterbot expected 200, got ${page.status}`
      );
    }

    const html = yield* page.text;
    const image = verifySocialHead(route, html);

    const response = yield* client.get(
      new URL(image.pathname + image.search, origin),
      request
    );

    const contentType = response.headers["content-type"];

    if (response.status !== 200 || contentType?.split(";")[0] !== ogImageType) {
      return yield* Effect.fail(
        `${image.href}: Twitterbot expected 200 ${ogImageType}, got ${response.status} ${contentType}`
      );
    }

    const bytes = yield* response.arrayBuffer;

    verifySocialPng(image, Buffer.from(bytes));

    const description = yield* client.get(
      new URL(briefPath(image.pathname), origin),
      request
    );

    if (
      description.status !== 200 ||
      description.headers["content-type"]?.split(";")[0] !== "application/json"
    ) {
      return yield* Effect.fail(
        `${route}: expected a public visual brief, got ${description.status}`
      );
    }

    const live = yield* decodeLiveBrief(yield* description.json);

    if (live.route !== route || live.card !== image.href) {
      return yield* Effect.fail(`${route}: mismatched live visual brief`);
    }

    return route;
  },
  Effect.scoped,
  Effect.timeout("30 seconds")
);

const smokeOg = Effect.gen(function* smokeOg() {
  if (socialRoutes.length === 0) {
    return yield* Effect.fail(
      "Build the route inventory before running smoke:og"
    );
  }

  const origin = yield* Config.String("JOEL_BUILD_OG_BASE_URL").pipe(
    Config.withDefault(socialOrigin)
  );

  yield* Effect.forEach(socialRoutes, (route) => checkRoute(route, origin), {
    concurrency: 4,
    discard: true,
  });

  return yield* Console.log(
    `Verified ${socialRoutes.length} ${siteHost} social previews and image descriptions as Twitterbot/1.0`
  );
});

NodeRuntime.runMain(smokeOg.pipe(Effect.provide(FetchHttpClient.layer)));
