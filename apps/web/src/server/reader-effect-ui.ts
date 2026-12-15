import { HtmlServer } from "@effect/ui/html";
import { Effect, Schema } from "effect";

import type { WikiPage } from "../../../site/src/page.js";
import { BlueprintsPage } from "../client/effect-ui/blueprints-page.js";
import { ReaderPage } from "../client/effect-ui/component.js";
import {
  ReaderHandoff,
  readerHandoffId,
  readerRootId,
} from "../client/effect-ui/model.js";
import { SkillsPage } from "../client/effect-ui/skills-page.js";
import { readerVariant } from "../effect-ui-routes.js";
import { readerDocumentFields } from "../features/reader-layout.js";

const pageComponents = {
  blueprints: BlueprintsPage,
  reader: ReaderPage,
  skills: SkillsPage,
} as const;

export const renderEffectUiReader = Effect.fn("reader.renderEffectUi")(
  function* renderReader(page: WikiPage) {
    const props = {
      path: page.path,
      title: page.title,
      found: page.found,
      nodes: page.nodes,
      related: page.related,
    };

    const effectUiVariant = readerVariant(page);

    const rendered = yield* HtmlServer.renderToHtml(
      pageComponents[effectUiVariant],
      props
    );

    const handoff = yield* Schema.encodeEffect(ReaderHandoff)({
      props,
      state: rendered.state,
    });

    const head = readerDocumentFields(page.path, page.title);

    return {
      ...head,
      effectUiVariant,
      html: `<div id="${readerRootId}">${rendered.html}</div>`,
      handoff: `<script type="application/json" id="${readerHandoffId}">${HtmlServer.serializeState(handoff)}</script>`,
    } as const;
  }
);
