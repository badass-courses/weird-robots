import { Schema } from "effect";

export const YouTubeVideoId = Schema.String.check(
  Schema.isPattern(/^[\w-]{11}$/u)
);

const Captions = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[\w-]+$/u)),
  language: Schema.NonEmptyString,
  label: Schema.NonEmptyString,
});

export const MuxRenditionSchema = Schema.Literals([
  "highest",
  "2160p",
  "1080p",
  "720p",
  "540p",
]);

export const VideoSourceSchema = Schema.Union([
  Schema.Struct({
    provider: Schema.Literal("mux"),
    id: Schema.String.check(Schema.isPattern(/^[a-z\d]+$/iu)),
    title: Schema.NonEmptyString,
    poster: Schema.optionalKey(
      Schema.String.check(
        Schema.isPattern(/^\/[a-z\d/_-]+\.(?:webp|jpg|jpeg|png)$/u)
      )
    ),
    mode: Schema.optionalKey(Schema.Literal("loop")),
    rendition: Schema.optionalKey(MuxRenditionSchema),
    mobileRendition: Schema.optionalKey(MuxRenditionSchema),
    posterTime: Schema.optionalKey(
      Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
    ),
    captions: Schema.optionalKey(Captions),
  }),
  Schema.Struct({
    provider: Schema.Literal("youtube"),
    id: YouTubeVideoId,
    title: Schema.NonEmptyString,
    loading: Schema.optionalKey(Schema.Literal("lazy")),
  }),
  Schema.Struct({
    provider: Schema.Literal("local"),
    id: Schema.String.check(Schema.isPattern(/^\/[a-z\d/_-]+\.mp4$/u)),
    title: Schema.NonEmptyString,
    mode: Schema.Literal("loop"),
    poster: Schema.String.check(
      Schema.isPattern(/^\/[a-z\d/_-]+\.(?:webp|jpg|jpeg|png)$/u)
    ),
    width: Schema.Finite.check(Schema.isGreaterThan(0)),
    height: Schema.Finite.check(Schema.isGreaterThan(0)),
  }),
]);

export type VideoSource = typeof VideoSourceSchema.Type;

export const muxVideoUrl = (id: string, rendition = "highest") =>
  `https://stream.mux.com/${id}/${rendition}.mp4`;

export const muxCaptionsUrl = (playbackId: string, trackId: string) =>
  `https://stream.mux.com/${playbackId}/text/${trackId}.vtt`;

export const posterUrl = (source: VideoSource) => {
  if (source.provider === "youtube") {
    return `https://i.ytimg.com/vi/${source.id}/mqdefault.jpg`;
  }

  if (source.provider === "local") {
    return source.poster;
  }

  if (source.poster !== undefined) {
    return source.poster;
  }

  return `https://image.mux.com/${source.id}/thumbnail.webp${source.posterTime === undefined ? "" : `?time=${source.posterTime}`}`;
};

export const embedUrl = (id: string, autoplay = true) =>
  `https://www.youtube-nocookie.com/embed/${id}${autoplay ? "?autoplay=1" : ""}`;
