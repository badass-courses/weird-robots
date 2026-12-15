// @effect-diagnostics nodeBuiltinImport:off -- Exercise the production migration and SQL against a real in-memory SQLite database.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { expect, it } from "@effect/vitest";
import {
  canonicalYouTubeUrl,
  suggestionRoute,
} from "@rat-stack/core/contracts";
import { Effect } from "effect";

import { serveSuggestion } from "../src/suggestion-intake.js";
import type { SuggestionDatabase } from "../src/suggestion-intake.js";

const origin = "https://weirdrobots.com";

const videoUrl = "https://youtu.be/lFhifZHkn7Q?si=example";

const canonical = "https://www.youtube.com/watch?v=lFhifZHkn7Q";

const migration = readFileSync(
  new URL(
    "../../infra/migrations/suggestions/0001_pending_suggestions.sql",
    import.meta.url
  ),
  "utf-8"
);

const post = (body: URLSearchParams | string, from = origin) =>
  new Request(`${origin}${suggestionRoute}`, {
    method: "POST",
    headers: {
      Origin: from,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

const draft = (url: string = videoUrl) =>
  new URLSearchParams({ url, why: "  Evidence for an ongoing build.  " });

const inMemoryDatabase = (db: DatabaseSync): SuggestionDatabase => ({
  prepare: (sql) => ({
    bind: (url, why) => ({
      run: () =>
        Promise.resolve({
          success: true,
          meta: { changes: Number(db.prepare(sql).run(url, why).changes) },
        }),
    }),
  }),
});

it.each([
  [videoUrl, canonical],
  ["https://m.youtube.com/shorts/lFhifZHkn7Q", canonical],
  [
    "https://youtube.com/@Sea2Shed/?si=example",
    "https://www.youtube.com/@sea2shed",
  ],
  ["https://www.youtube.com@evil.example/watch?v=lFhifZHkn7Q", null],
  ["https://www.youtube.com.evil.example/watch?v=lFhifZHkn7Q", null],
  ["https://www.youtube.com/redirect?q=example", null],
  ["http://youtu.be/lFhifZHkn7Q", null],
])("canonicalizes %s", (url, expected) => {
  expect(canonicalYouTubeUrl(url)).toBe(expected);
});

it.effect(
  "rejects disabled, cross-origin and malformed submissions without touching storage",
  () =>
    Effect.gen(function* checkGuards() {
      const database = Effect.die("guarded request must not read storage");

      const disabled = yield* serveSuggestion(post(draft()), database, false);
      expect(disabled.status).toBe(404);

      const crossOrigin = yield* serveSuggestion(
        post(draft(), "https://other.example"),
        database,
        true
      );

      expect(crossOrigin.status).toBe(403);

      const get = yield* serveSuggestion(
        new Request(`${origin}${suggestionRoute}`),
        database,
        true
      );

      expect(get.status).toBe(405);

      const wrongType = yield* serveSuggestion(
        new Request(`${origin}${suggestionRoute}`, {
          method: "POST",
          headers: { Origin: origin },
          body: "{}",
        }),
        database,
        true
      );

      expect(wrongType.status).toBe(415);

      const invalid = yield* serveSuggestion(
        post(draft("https://example.com")),
        database,
        true
      );

      expect(invalid.status).toBe(400);

      const extraFields = yield* serveSuggestion(
        post(`${draft().toString()}&url=https://youtu.be/6Jzi2Pz9KOU`),
        database,
        true
      );

      expect(extraFields.status).toBe(400);

      const oversized = yield* serveSuggestion(
        post(`url=${encodeURIComponent(videoUrl)}&why=${"x".repeat(17_000)}`),
        database,
        true
      );

      expect(oversized.status).toBe(413);
    })
);

it.effect(
  "writes only to pending moderation and enforces the limits in SQLite",
  () =>
    Effect.gen(function* verifyPersistence() {
      const db = new DatabaseSync(":memory:");

      try {
        db.exec(migration);
        const binding = Effect.succeed(inMemoryDatabase(db));
        const saved = yield* serveSuggestion(post(draft()), binding, true);
        expect(saved.status).toBe(201);
        expect(
          db
            .prepare(
              "SELECT youtube_url, why, review_state FROM pending_suggestions"
            )
            .all()
        ).toEqual([
          {
            youtube_url: canonical,
            why: "Evidence for an ongoing build.",
            review_state: "pending",
          },
        ]);

        const duplicate = yield* serveSuggestion(
          post(draft(canonical)),
          binding,
          true
        );

        expect(duplicate.status).toBe(429);

        db.exec(`WITH RECURSIVE fill(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM fill WHERE i < 29)
      INSERT INTO pending_suggestions(youtube_url, why) SELECT 'https://www.youtube.com/@creator' || i, 'seed' FROM fill`);

        const blocked = yield* serveSuggestion(
          post(draft("https://www.youtube.com/@newcreator")),
          binding,
          true
        );

        expect(blocked.status).toBe(429);
        expect(blocked.headers.get("Retry-After")).toBe("3600");

        db.exec(
          "UPDATE pending_suggestions SET submitted_at = unixepoch() - 3601"
        );

        const afterWindow = yield* serveSuggestion(
          post(draft(canonical)),
          binding,
          true
        );

        expect(afterWindow.status).toBe(201);
      } finally {
        db.close();
      }
    })
);
