import { Effect } from "effect";

import { startWikiWebMcp } from "../web-mcp.js";
import type { ReaderPage } from "./component.js";
import { hydrateReader } from "./hydration.js";

import "@rat-stack/site/rat.css";
import "../reader.css";

export const startReader = (component: typeof ReaderPage) => {
  startWikiWebMcp();

  Effect.runFork(
    hydrateReader(document, component).pipe(
      Effect.scoped,
      Effect.tapCause((cause) =>
        Effect.logError("Reader hydration failed", cause)
      )
    )
  );
};
