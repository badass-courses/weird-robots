import { Schema } from "effect";

import { Page } from "../../../../site/src/page.js";

export const ReaderHandoff = Schema.Struct({
  props: Page,
  state: Schema.Record(Schema.String, Schema.Unknown),
});

export const readerHandoffId = "reader-effect-ui-handoff";

export const readerRootId = "reader-effect-ui";
