import { HtmlHydrate } from "@effect/ui/html";
import { Effect, Schema } from "effect";

import type { ReaderPage } from "./component.js";
import { mountLoopPosters } from "./loop-poster.js";
import { ReaderHandoff, readerHandoffId, readerRootId } from "./model.js";

const decodeHandoff = Schema.decodeEffect(Schema.fromJsonString(ReaderHandoff));

export const hydrateReader = Effect.fn("reader.hydrate")(function* hydrate(
  page: Document,
  component: typeof ReaderPage
) {
  const container = page.querySelector<HTMLElement>(`#${readerRootId}`);
  const payload = page.querySelector(`#${readerHandoffId}`);

  if (container === null || payload === null) {
    return yield* Effect.die(
      new Error("Missing Effect UI reader root or handoff")
    );
  }

  const { props, state } = yield* decodeHandoff(payload.textContent ?? "");

  const root = yield* HtmlHydrate.hydrateEffect(
    component,
    props,
    container,
    state
  );

  yield* root.adopted;

  container.dataset.hydrated = "true";

  const disposeLoopPosters = mountLoopPosters(container);

  yield* Effect.addFinalizer(() => Effect.sync(disposeLoopPosters));

  return yield* Effect.never;
});
