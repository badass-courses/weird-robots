import { Schema } from "effect";

export const ResearchDate = Schema.String.check(
  Schema.isPattern(/^[A-Z][a-z]{2} [1-9][0-9]?, [0-9]{4}$/u)
);

const Field = Schema.NonEmptyString.check(Schema.isPattern(/^[^\r\n]+$/u));

const Slug = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
);

export const Shops = Schema.Array(
  Schema.Struct({
    slug: Slug,
    name: Field,
    space: Field,
    machines: Field,
    example: Field,
    source: Schema.String.check(
      Schema.isPattern(
        /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/u
      )
    ),
  })
);

export const Channels = Schema.Array(
  Schema.Struct({
    slug: Slug,
    found: ResearchDate,
    creator: Field,
    link: Schema.String.check(
      Schema.isPattern(/^https:\/\/www\.youtube\.com\/@[\w.-]+$/u)
    ),
    avatar: Schema.optionalKey(
      Schema.String.check(
        Schema.isPattern(
          /^https:\/\/yt3\.(?:googleusercontent|ggpht)\.com\/(?:ytc\/)?[\w=.-]+$/u
        )
      )
    ),
    subs: Schema.String.check(Schema.isPattern(/^\d+(?:\.\d+)?[KM]?$/u)),
    growth: Field,
    format: Field,
    why: Field,
    outlier: Field,
    trigger: Field,
  })
);

export type Channel = (typeof Channels.Type)[number];

const ArtPath = Schema.String.check(
  Schema.isPattern(
    /^\/(?:ideas\/blueprints|blueprints|art|eyeball|parol6|ratcam)\/[a-z0-9_-]+\.(?:svg|webp)$/u
  )
);

export const Frontmatter = Schema.Struct({
  title: Schema.NonEmptyString,
  privacy: Schema.optionalKey(Schema.Literal("public")),
  research: Schema.optionalKey(Schema.Boolean),
  preview: Schema.optionalKey(
    Schema.Struct({
      kind: Field,
      detail: Field,
      art: Schema.optionalKey(ArtPath),
      artAlt: Schema.optionalKey(Field),
      headline: Schema.optionalKey(Field),
      subtitle: Schema.optionalKey(Field),
      theme: Schema.optionalKey(Schema.Literals(["paper", "ink", "split"])),
    })
  ),
  found: Schema.optionalKey(ResearchDate),
});
