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
      h.source.attrs({ src: muxVideoUrl(source.id), type: "video/mp4" }),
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

const startPlayback = (video: HTMLVideoElement) => {
  void Effect.runPromise(
    Effect.tryPromise(() => video.play()).pipe(Effect.ignore)
  );
};

const MountLoopPoster = Mount.make(
  "MountLoopPoster",
  {
    args: {
      id: Schema.String,
      src: Schema.String,
      title: Schema.String,
      poster: Schema.String,
    },
  },
  (container: HTMLDivElement, { id, src, title, poster }) =>
    Effect.gen(function* mountLoop() {
      const soundBtn = container.querySelector("[data-loop-sound]");
      const playBtn = container.querySelector("[data-loop-play]");
      const posterImg = container.querySelector("img");

      const video = document.createElement("video");
      video.id = `player-media-${id}`;
      video.setAttribute("aria-label", title);
      video.poster = poster;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";

      const sourceEl = document.createElement("source");
      sourceEl.src = src;
      sourceEl.type = "video/mp4";
      video.append(sourceEl);

      const syncUi = () => {
        if (soundBtn instanceof HTMLButtonElement) {
          const soundOn = !video.muted;
          soundBtn.setAttribute("aria-pressed", String(soundOn));
          soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
        }

        if (playBtn instanceof HTMLButtonElement) {
          const isPlaying = !video.paused && !video.ended;
          playBtn.setAttribute("aria-pressed", String(isPlaying));
          playBtn.textContent = isPlaying ? "Pause" : "Play";
        }
      };

      const seamState = {
        active: true,
        mounted: false,
        wrapped: false,
        handle: 0,
      };

      const watchSeam = (
        _now: DOMHighResTimeStamp,
        meta: VideoFrameCallbackMetadata
      ) => {
        if (!seamState.active) {
          return;
        }

        if (meta.mediaTime < 1) {
          seamState.wrapped = false;
        } else if (
          !seamState.wrapped &&
          Number.isFinite(video.duration) &&
          video.duration > 2 &&
          meta.mediaTime >= video.duration - 0.065
        ) {
          seamState.wrapped = true;
          video.currentTime = 0;
        }

        if ("requestVideoFrameCallback" in video) {
          seamState.handle = video.requestVideoFrameCallback(watchSeam);
        }
      };

      const attachVideo = () => {
        if (seamState.mounted) {
          return;
        }

        seamState.mounted = true;
        posterImg?.remove();
        container.prepend(video);

        if ("requestVideoFrameCallback" in video) {
          seamState.handle = video.requestVideoFrameCallback(watchSeam);
        }
      };

      const onSoundClick = () => {
        attachVideo();
        video.muted = !video.muted;

        if (!video.muted && video.paused) {
          startPlayback(video);
        }

        syncUi();
      };

      const onPlayClick = () => {
        attachVideo();

        if (video.paused) {
          startPlayback(video);
        } else {
          video.pause();
        }

        syncUi();
      };

      soundBtn?.addEventListener("click", onSoundClick);
      playBtn?.addEventListener("click", onPlayClick);
      video.addEventListener("play", syncUi);
      video.addEventListener("pause", syncUi);
      video.addEventListener("volumechange", syncUi);

      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          seamState.active = false;

          if ("cancelVideoFrameCallback" in video && seamState.handle !== 0) {
            video.cancelVideoFrameCallback(seamState.handle);
          }

          soundBtn?.removeEventListener("click", onSoundClick);
          playBtn?.removeEventListener("click", onPlayClick);
          video.removeEventListener("play", syncUi);
          video.removeEventListener("pause", syncUi);
          video.removeEventListener("volumechange", syncUi);
          video.pause();
        })
      );

      const prefersReducedMotion =
        globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false;

      if (!prefersReducedMotion) {
        attachVideo();
        yield* Effect.tryPromise(() => video.play()).pipe(Effect.ignore);
      }

      syncUi();

      return yield* Effect.never;
    }).pipe(Effect.scoped)
);

const loopPoster = (
  h: Html.H<PlayerMessage>,
  id: string,
  source: Extract<VideoSource, { readonly provider: "mux" }>
) => {
  const poster = posterUrl(source);

  return h.div
    .class("video-player video-player-loop")
    .attr("data-mux-id", source.id)
    .onMount(
      MountLoopPoster({
        id,
        src: muxVideoUrl(source.id),
        title: source.title,
        poster,
      })
    )
    .children(
      h.img.attrs({
        src: poster,
        alt: source.title,
        loading: "eager",
        width: "1920",
        height: "1080",
      }),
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
                  loading: source.provider === "mux" ? "eager" : "lazy",
                  width: "320",
                  height: "180",
                  referrerpolicy: "no-referrer",
                }),
                h.span.class("video-play-label").children("▶ Play")
              )
      );
