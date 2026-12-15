import {
  canonicalYouTubeUrl,
  VideoSuggestion,
} from "@rat-stack/core/contracts";
import { Effect, Option, Schema } from "effect";

const maxBodyBytes = 16_384;

const formContentType = "application/x-www-form-urlencoded";

class IntakeUnavailable extends Schema.TaggedError<
  IntakeUnavailable,
  { readonly brand: unique symbol }
>()("IntakeUnavailable", { cause: Schema.Defect() }) {}

export interface SuggestionDatabase {
  readonly prepare: (sql: string) => {
    readonly bind: (
      url: string,
      why: string
    ) => {
      readonly run: () => Promise<{
        readonly success: boolean;
        readonly meta: { readonly changes: number };
      }>;
    };
  };
}

export const insertSuggestionSql = `
INSERT INTO pending_suggestions (youtube_url, why)
SELECT ?1, ?2
WHERE (SELECT count(*) FROM pending_suggestions WHERE submitted_at > unixepoch() - 3600) < 30
  AND NOT EXISTS (
    SELECT 1 FROM pending_suggestions WHERE youtube_url = ?1 AND submitted_at > unixepoch() - 3600
  )`;

const respond = (status: number, body: string, headers?: HeadersInit) => {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "text/plain; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("X-Content-Type-Options", "nosniff");

  return new Response(body, { status, headers: responseHeaders });
};

// @effect-diagnostics-next-line asyncFunction:off -- Read a Web Stream at its native Promise boundary and hard-cap bytes before decoding.
const readSmallForm = async (request: Request) => {
  const reader = request.body?.getReader();

  if (reader === undefined) {
    return null;
  }

  const bytes = new Uint8Array(maxBodyBytes);
  let used = 0;

  try {
    for (;;) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Read at most one stream chunk at a time and cancel as soon as the request is too large.
      const { value, done } = await reader.read();

      if (done) {
        return new URLSearchParams(
          new TextDecoder().decode(bytes.subarray(0, used))
        );
      }

      if (used + value.byteLength > maxBodyBytes) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Stop reading oversize input.
        await reader.cancel();

        return null;
      }

      bytes.set(value, used);
      used += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
};

export const serveSuggestion = (
  request: Request,
  database: Effect.Effect<SuggestionDatabase | undefined, IntakeUnavailable>,
  enabled: boolean
) =>
  Effect.gen(function* acceptSuggestion() {
    if (!enabled) {
      return respond(404, "Page not found.");
    }

    if (request.method !== "POST") {
      return respond(405, "Use the suggestion form to submit.", {
        Allow: "POST",
      });
    }

    if (request.headers.get("Origin") !== new URL(request.url).origin) {
      return respond(403, "Submit from the patterns page on this site.");
    }

    const contentType = request.headers
      .get("Content-Type")
      ?.split(";")[0]
      ?.trim();

    if (contentType !== formContentType) {
      return respond(415, "Use the suggestion form to submit.");
    }

    const fields = yield* Effect.tryPromise({
      try: () => readSmallForm(request),
      catch: () => null,
    }).pipe(Effect.orElseSucceed(() => null));

    if (fields === null) {
      return respond(413, "The suggestion is too large or incomplete.");
    }

    const [url] = fields.getAll("url");
    const [why] = fields.getAll("why");
    const draft = Schema.decodeUnknownOption(VideoSuggestion)({ url, why });

    if (fields.size !== 2 || Option.isNone(draft)) {
      return respond(
        400,
        "Add a YouTube video or channel URL and a reason of 500 characters or fewer."
      );
    }

    const canonical = canonicalYouTubeUrl(draft.value.url);

    if (canonical === null) {
      return respond(400, "Add a YouTube video or channel URL.");
    }

    const binding = yield* database;

    if (binding === undefined) {
      return respond(503, "Suggestions are temporarily unavailable.");
    }

    const result = yield* Effect.tryPromise({
      try: () =>
        binding
          .prepare(insertSuggestionSql)
          .bind(canonical, draft.value.why.trim())
          .run(),
      catch: (cause) => new IntakeUnavailable({ cause }),
    });

    if (!result.success) {
      return respond(503, "Suggestions are temporarily unavailable.");
    }

    if (result.meta.changes === 0) {
      return respond(
        429,
        "Too many suggestions or this link was recently suggested. Try again later.",
        { "Retry-After": "3600" }
      );
    }

    return respond(201, "Thanks. Your suggestion was saved for review.");
  }).pipe(
    Effect.catchTag("IntakeUnavailable", () =>
      Effect.succeed(respond(503, "Suggestions are temporarily unavailable."))
    )
  );

export const loadSuggestionDatabase = Effect.tryPromise({
  try: () => import("cloudflare:workers"),
  catch: (cause) => new IntakeUnavailable({ cause }),
}).pipe(Effect.map(({ env }) => env.SUGGESTIONS));
