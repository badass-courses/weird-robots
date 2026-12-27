import { Data, Schema } from "effect";

import { VideoSourceSchema } from "./video-source.ts";
import type { VideoSource } from "./video-source.ts";

export const ReaderTag = Schema.Literals([
  "a",
  "abbr",
  "aside",
  "blockquote",
  "br",
  "caption",
  "cite",
  "code",
  "dd",
  "del",
  "details",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "img",
  "input",
  "kbd",
  "label",
  "li",
  "mark",
  "nav",
  "ol",
  "option",
  "p",
  "picture",
  "pre",
  "s",
  "section",
  "select",
  "small",
  "source",
  "span",
  "strong",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "time",
  "tr",
  "ul",
  "wbr",
]);

export const ReaderAttributeName = Schema.Literals([
  "align",
  "alt",
  "aria-label",
  "aria-labelledby",
  "aria-describedby",
  "aria-hidden",
  "aria-current",
  "autocomplete",
  "class",
  "colspan",
  "data-label",
  "data-line",
  "data-evidence",
  "data-pattern",
  "data-channel",
  "data-tier",
  "data-tier-for",
  "data-tone",
  "datetime",
  "disabled",
  "height",
  "href",
  "id",
  "loading",
  "media",
  "name",
  "open",
  "rel",
  "role",
  "rowspan",
  "scope",
  "src",
  "srcset",
  "start",
  "style",
  "tabindex",
  "target",
  "title",
  "type",
  "value",
  "width",
  "checked",
]);

export const ReaderNodeAttribute = Schema.Struct({
  name: ReaderAttributeName,
  value: Schema.String,
});

export const BlueprintSimKind = Schema.Literals([
  "eyeball-quad",
  "four-bar",
  "hand-eye",
  "blink-lid",
  "concentric-section",
  "jumper-xray",
  "box-swarm",
]);

export const BlueprintSimSpecSchema = Schema.Struct({
  kind: BlueprintSimKind,
  fallback: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  caption: Schema.optionalKey(Schema.String),
});

export type BlueprintSimSpec = typeof BlueprintSimSpecSchema.Type;

export type ReaderNodeValue = Data.TaggedEnum<{
  BlueprintSim: { readonly sim: BlueprintSimSpec };
  Element: {
    readonly attributes: readonly (typeof ReaderNodeAttribute.Type)[];
    readonly children: readonly ReaderNodeValue[];
    readonly tag: typeof ReaderTag.Type;
  };
  SkillTree: { readonly graph: "skills" };
  Text: { readonly value: string };
  Video: { readonly source: VideoSource };
}>;

export const ReaderNode = Data.taggedEnum<ReaderNodeValue>();

export const ReaderNodeSchema: Schema.Codec<ReaderNodeValue> = Schema.suspend(
  () =>
    Schema.Union([
      Schema.TaggedStruct("BlueprintSim", { sim: BlueprintSimSpecSchema }),
      Schema.TaggedStruct("Text", { value: Schema.String }),
      Schema.TaggedStruct("SkillTree", { graph: Schema.Literal("skills") }),
      Schema.TaggedStruct("Video", { source: VideoSourceSchema }),
      Schema.TaggedStruct("Element", {
        attributes: Schema.Array(ReaderNodeAttribute),
        children: Schema.Array(ReaderNodeSchema),
        tag: ReaderTag,
      }),
    ])
);
