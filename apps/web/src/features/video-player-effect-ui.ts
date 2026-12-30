import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";

import {
  embedUrl,
  muxCaptionsUrl,
  muxVideoUrl,
  posterUrl,
} from "../../../site/src/video-source.js";
import type { VideoSource } from "../../../site/src/video-source.js";

export const PlayVideoMessage = Schema.TaggedStruct("ClickedPlay", {
  id: Schema.String,
});

export type PlayerMessage = typeof PlayVideoMessage.Type;

const focus = (node: HTMLElement) =>
  Effect.sync(() => {
    node.focus({ preventScroll: true });
  });

const FocusEmbed = Mount.make(
  "FocusEmbed",
  { args: {} },
  (node: HTMLIFrameElement) => focus(node).pipe(Effect.andThen(Effect.never))
);

const PlayVideo = Mount.make(
  "PlayVideo",
  { args: {} },
  (node: HTMLVideoElement) =>
    Effect.gen(function* play() {
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          node.pause();
        })
      );
      yield* focus(node);
      yield* Effect.tryPromise(() => node.play()).pipe(Effect.ignore);

      return yield* Effect.never;
    }).pipe(Effect.scoped)
);

const activeMedia = (
  h: Html.H<PlayerMessage>,
  id: string,
  source: VideoSource
) => {
  const mediaId = `player-media-${id}`;

  if (source.provider === "youtube") {
    const lazy = source.loading === "lazy";

    const frame = h.iframe.attrs({
      id: mediaId,
      src: embedUrl(source.id, !lazy),
      title: source.title,
      allow: "autoplay; encrypted-media; fullscreen; picture-in-picture",
      referrerpolicy: "strict-origin-when-cross-origin",
    });

    return lazy ? frame.attr("loading", "lazy") : frame.onMount(FocusEmbed());
  }

  if (source.provider === "local") {
    return h.video
      .attrs({
        id: mediaId,
        "aria-label": source.title,
        tabindex: "0",
        controls: "",
        playsinline: "",
        preload: "metadata",
        poster: source.poster,
      })
      .onMount(PlayVideo())
      .children(
        h.source.attrs({
          src: source.id,
          type: "video/mp4",
        })
      );
  }

  const { captions } = source;

  const attributes = {
    id: mediaId,
    "aria-label": source.title,
    tabindex: "0",
    controls: "",
    playsinline: "",
    preload: "metadata",
    poster: posterUrl(source),
  };

  return h.video
    .attrs(
      captions === undefined
        ? attributes
        : { ...attributes, crossorigin: "anonymous" }
    )
    .onMount(PlayVideo())
    .children(
      h.source.attrs({
        src: muxVideoUrl(source.id, source.rendition),
        type: "video/mp4",
      }),
      captions === undefined
        ? null
        : h.track.attrs({
            kind: "captions",
            src: muxCaptionsUrl(source.id, captions.id),
            srclang: captions.language,
            label: captions.label,
          })
    );
};

const loopPoster = (
  h: Html.H<PlayerMessage>,
  id: string,
  source: Extract<VideoSource, { readonly provider: "mux" }>
) => {
  const poster = posterUrl(source);
  const src = muxVideoUrl(source.id, source.rendition);

  const mobileSrc =
    source.mobileRendition === undefined
      ? ""
      : muxVideoUrl(source.id, source.mobileRendition);

  return h.div
    .class("video-player video-player-loop")
    .attrs({
      "data-mux-id": source.id,
      "data-loop-id": id,
      "data-loop-src": src,
      "data-loop-mobile-src": mobileSrc,
      "data-loop-poster": poster,
      "data-loop-title": source.title,
    })
    .children(
      h.div.class("video-loop-stage").children(
        h.img.attrs({
          src: poster,
          alt: source.title,
          loading: "eager",
          width: "1920",
          height: "1080",
        })
      ),
      h.div.class("video-loop-controls").children(
        h.button
          .class("video-loop-btn")
          .attrs({
            type: "button",
            "data-loop-sound": "",
            "aria-pressed": "false",
            "aria-label": `Toggle sound for ${source.title}`,
          })
          .children("Sound off"),
        h.button
          .class("video-loop-btn")
          .attrs({
            type: "button",
            "data-loop-play": "",
            "aria-pressed": "false",
            "aria-label": `Play or pause ${source.title}`,
          })
          .children("Play")
      )
    );
};

export const videoPlayerEffectUi = (
  h: Html.H<PlayerMessage>,
  id: string,
  playing: string | null,
  source: VideoSource
) =>
  source.provider === "mux" && source.mode === "loop"
    ? loopPoster(h, id, source)
    : h.div.class("video-player").children(
        (source.provider === "youtube" && source.loading === "lazy") ||
          playing === id
          ? activeMedia(h, id, source)
          : h.button
              .attrs({ type: "button", "aria-label": `Play: ${source.title}` })
              .on("click", PlayVideoMessage.make({ id }))
              .children(
                h.img.attrs({
                  src: posterUrl(source),
                  alt: `Thumbnail for ${source.title}`,
                  loading: source.provider === "youtube" ? "lazy" : "eager",
                  width: "320",
                  height: "180",
                  referrerpolicy: "no-referrer",
                }),
                h.span.class("video-play-label").children("▶ Play")
              )
      );
