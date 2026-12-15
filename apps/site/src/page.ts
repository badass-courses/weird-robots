import { Schema } from "effect";

import { ReaderNodeSchema } from "./reader-node.js";
import { SocialMetadataSchema } from "./social.js";

export const Page = Schema.Struct({
  path: Schema.String,
  title: Schema.String,
  found: Schema.String,
  nodes: Schema.Array(ReaderNodeSchema),
  related: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      url: Schema.String,
      context: Schema.String,
    })
  ),
});

export const Pages = Schema.Array(
  Schema.Struct({ ...Page.fields, social: SocialMetadataSchema })
);

export type WikiPage = typeof Page.Type;
