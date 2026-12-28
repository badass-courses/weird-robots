import { Effect, Fiber, Option, Schema } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";

const ConnectionSchema = Schema.Struct({
  connection: Schema.optionalKey(
    Schema.Struct({
      saveData: Schema.optionalKey(Schema.Boolean),
    })
  ),
});

const decodeConnection = Schema.decodeUnknownOption(ConnectionSchema);

const hasSaveData = (): boolean => {
  const parsed = decodeConnection(navigator);

  return Option.isSome(parsed) && parsed.value.connection?.saveData === true;
};

const prefersReducedMotion = (): boolean =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const pickLoopSrc = (src: string, mobileSrc: string): string =>
  mobileSrc !== "" &&
  (globalThis.matchMedia?.("(max-width: 639.98px)").matches ?? false)
    ? mobileSrc
    : src;

const supportsVideoFrameCallback = (): boolean =>
  "requestVideoFrameCallback" in HTMLVideoElement.prototype;

const resetStandby = (video: HTMLVideoElement) => {
  video.pause();
  video.muted = true;
  video.volume = 1;
  video.currentTime = 0;
};

const createLayerVideo = (
  id: string,
  title: string,
  poster: string,
  isPrimary: boolean
): HTMLVideoElement => {
  const video = document.createElement("video");

  video.className = isPrimary
    ? "video-loop-layer is-active"
    : "video-loop-layer";

  if (isPrimary) {
    video.id = `player-media-${id}`;
  }

  video.setAttribute("aria-label", title);
  video.poster = poster;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";

  return video;
};

const crossfadeAudio = (
  outgoing: HTMLVideoElement,
  incoming: HTMLVideoElement,
  durationMs: number,
  onDone: () => void
) => {
  incoming.volume = 0;
  incoming.muted = false;
  const start = performance.now();

  const step = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);

    outgoing.volume = Math.max(0, 1 - t);
    incoming.volume = Math.min(1, t);

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      outgoing.muted = true;
      outgoing.volume = 1;
      onDone();
    }
  };

  requestAnimationFrame(step);
};

const runPlay = (
  video: HTMLVideoElement,
  onSuccess?: () => void,
  onFailure?: () => void
) => {
  void Effect.runPromise(
    Effect.tryPromise(() => video.play()).pipe(
      Effect.match({
        onFailure: () => {
          onFailure?.();
        },
        onSuccess: () => {
          onSuccess?.();
        },
      })
    )
  );
};

const fetchSingleBlobUrl = (
  url: string,
  onDone: (blobUrl: string | null) => void
): Fiber.Fiber<void> =>
  Effect.runFork(
    Effect.gen(function* fetchBlob() {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.get(url);

      if (response.status < 200 || response.status >= 300) {
        return null;
      }

      const buffer = yield* response.arrayBuffer;

      return URL.createObjectURL(new Blob([buffer], { type: "video/mp4" }));
    }).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.match({
        onFailure: () => {
          onDone(null);
        },
        onSuccess: (blobUrl) => {
          onDone(blobUrl);
        },
      })
    )
  );

interface LoopState {
  active: boolean;
  activeIndex: 0 | 1;
  blobUrl: string | null;
  dualMode: boolean;
  fetchFiber: Fiber.Fiber<void> | null;
  loaded: boolean;
  loading: boolean;
  singleWrapped: boolean;
  swapping: boolean;
  userMuted: boolean;
  userPaused: boolean;
  swapFiber: Fiber.Fiber<void> | null;
}

const mountOneLoopPoster = (container: HTMLElement): (() => void) | null => {
  const stage = container.querySelector(".video-loop-stage");
  const soundBtn = container.querySelector("[data-loop-sound]");
  const playBtn = container.querySelector("[data-loop-play]");
  const posterImg = stage?.querySelector("img");
  const id = container.dataset.loopId ?? "loop";
  const src = container.dataset.loopSrc ?? "";
  const mobileSrc = container.dataset.loopMobileSrc ?? "";
  const poster = container.dataset.loopPoster ?? "";
  const title = container.dataset.loopTitle ?? "Looping video";

  if (!(stage instanceof HTMLDivElement) || src === "") {
    return null;
  }

  const primary = createLayerVideo(id, title, poster, true);
  const secondary = createLayerVideo(id, title, poster, false);

  const videos: readonly [HTMLVideoElement, HTMLVideoElement] = [
    primary,
    secondary,
  ];

  const state: LoopState = {
    active: true,
    activeIndex: 0,
    blobUrl: null,
    dualMode: true,
    fetchFiber: null,
    loaded: false,
    loading: false,
    singleWrapped: false,
    swapping: false,
    userMuted: true,
    userPaused: false,
    swapFiber: null,
  };

  const getActive = (): HTMLVideoElement => videos[state.activeIndex];

  const getStandby = (): HTMLVideoElement =>
    videos[state.activeIndex === 0 ? 1 : 0];

  const syncUi = () => {
    const current = getActive();

    if (soundBtn instanceof HTMLButtonElement) {
      const soundOn = !state.userMuted;

      soundBtn.setAttribute("aria-pressed", String(soundOn));
      soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
    }

    if (playBtn instanceof HTMLButtonElement) {
      const isPlaying = state.loaded && !current.paused && !current.ended;

      playBtn.setAttribute("aria-pressed", String(isPlaying));
      playBtn.textContent = isPlaying ? "Pause" : "Play";
    }
  };

  const fallbackToSingle = () => {
    if (!state.dualMode) {
      return;
    }

    state.dualMode = false;
    state.swapping = false;
    const standby = getStandby();
    const active = getActive();

    standby.pause();
    standby.remove();
    active.loop = true;
  };

  const scheduleWatch = (video: HTMLVideoElement) => {
    if (supportsVideoFrameCallback() && state.active) {
      video.requestVideoFrameCallback((_now, meta) => {
        watchFrame(video, meta);
      });
    }
  };

  const completeSwap = (
    outgoing: HTMLVideoElement,
    incoming: HTMLVideoElement
  ) => {
    if (!state.active) {
      return;
    }

    if (state.swapFiber !== null) {
      Effect.runFork(Fiber.interrupt(state.swapFiber));
      state.swapFiber = null;
    }

    incoming.classList.add("is-active");
    outgoing.classList.remove("is-active");
    state.activeIndex = state.activeIndex === 0 ? 1 : 0;
    state.swapping = false;

    if (state.userMuted) {
      incoming.muted = true;
      resetStandby(outgoing);
    } else {
      crossfadeAudio(outgoing, incoming, 25, () => {
        resetStandby(outgoing);
      });
    }

    scheduleWatch(incoming);
    syncUi();
  };

  const startSwap = () => {
    if (state.swapping || state.userPaused || !state.active) {
      return;
    }

    state.swapping = true;
    const outgoing = getActive();
    const incoming = getStandby();

    incoming.muted = true;
    incoming.volume = 0;

    if (incoming.currentTime > 0.01) {
      incoming.currentTime = 0;
    }

    if (supportsVideoFrameCallback()) {
      state.swapFiber = Effect.runFork(
        Effect.sleep("400 millis").pipe(
          Effect.andThen(
            Effect.sync(() => {
              if (state.swapping) {
                fallbackToSingle();
              }
            })
          )
        )
      );

      incoming.requestVideoFrameCallback(() => {
        if (state.swapping) {
          completeSwap(outgoing, incoming);
        }
      });
    }

    runPlay(
      incoming,
      () => {
        if (!state.active) {
          return;
        }

        if (!supportsVideoFrameCallback() && state.swapping) {
          completeSwap(outgoing, incoming);
        }
      },
      () => {
        fallbackToSingle();
        outgoing.currentTime = 0;
        runPlay(outgoing);
      }
    );
  };

  const watchFrame = (
    video: HTMLVideoElement,
    meta: VideoFrameCallbackMetadata
  ) => {
    if (!state.active || video !== getActive()) {
      return;
    }

    const nearEnd =
      Number.isFinite(video.duration) &&
      video.duration > 2 &&
      meta.mediaTime >= video.duration - 0.065;

    if (state.dualMode) {
      if (nearEnd && !state.swapping) {
        startSwap();

        return;
      }
    } else if (meta.mediaTime < 1) {
      state.singleWrapped = false;
    } else if (nearEnd && !state.singleWrapped) {
      state.singleWrapped = true;
      video.currentTime = 0;
    }

    scheduleWatch(video);
  };

  const mountSources = (mediaUrl: string, allowDual: boolean) => {
    if (!state.active) {
      return;
    }

    state.loaded = true;
    state.loading = false;
    state.dualMode = allowDual && supportsVideoFrameCallback();

    primary.src = mediaUrl;
    primary.loop = !state.dualMode;
    primary.muted = state.userMuted;
    primary.volume = 1;
    stage.append(primary);

    if (state.dualMode) {
      secondary.src = mediaUrl;
      secondary.loop = false;
      secondary.muted = true;
      stage.append(secondary);
      secondary.load();
    }

    if (supportsVideoFrameCallback()) {
      primary.requestVideoFrameCallback(() => {
        posterImg?.remove();
      });
    } else {
      primary.addEventListener(
        "playing",
        () => {
          posterImg?.remove();
        },
        { once: true }
      );
    }

    if (!state.userPaused) {
      runPlay(primary, () => {
        scheduleWatch(primary);
        syncUi();
      });
    }

    syncUi();
  };

  const ensureLoaded = () => {
    if (state.loaded || state.loading || !state.active) {
      return;
    }

    state.loading = true;
    const chosenUrl = pickLoopSrc(src, mobileSrc);

    state.fetchFiber = fetchSingleBlobUrl(chosenUrl, (blobUrl) => {
      state.fetchFiber = null;

      if (!state.active) {
        if (blobUrl !== null) {
          URL.revokeObjectURL(blobUrl);
        }

        return;
      }

      if (blobUrl === null) {
        mountSources(chosenUrl, false);
      } else {
        state.blobUrl = blobUrl;
        mountSources(blobUrl, true);
      }
    });
  };

  const onSoundClick = () => {
    state.userMuted = !state.userMuted;
    const current = getActive();

    current.muted = state.userMuted;
    current.volume = 1;
    getStandby().muted = true;

    if (!state.userMuted) {
      state.userPaused = false;

      if (state.loaded) {
        if (current.paused) {
          runPlay(current, () => {
            scheduleWatch(current);
            syncUi();
          });
        }
      } else {
        ensureLoaded();
      }
    }

    syncUi();
  };

  const onPlayClick = () => {
    if (state.loaded) {
      const current = getActive();

      if (current.paused) {
        state.userPaused = false;
        runPlay(current, () => {
          scheduleWatch(current);
          syncUi();
        });
      } else {
        state.userPaused = true;
        current.pause();
        getStandby().pause();
      }
    } else {
      state.userPaused = false;
      ensureLoaded();
    }

    syncUi();
  };

  for (const video of videos) {
    video.addEventListener("play", syncUi);
    video.addEventListener("pause", syncUi);
    video.addEventListener("volumechange", syncUi);
  }

  soundBtn?.addEventListener("click", onSoundClick);
  playBtn?.addEventListener("click", onPlayClick);

  const autoLoadBlocked = prefersReducedMotion() || hasSaveData();

  const observer =
    !autoLoadBlocked && "IntersectionObserver" in globalThis
      ? new IntersectionObserver(
          (entries, obs) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              obs.disconnect();
              ensureLoaded();
            }
          },
          { rootMargin: "300px" }
        )
      : null;

  if (observer !== null) {
    observer.observe(container);
  } else if (!autoLoadBlocked) {
    ensureLoaded();
  }

  syncUi();

  return () => {
    state.active = false;
    observer?.disconnect();

    if (state.fetchFiber !== null) {
      Effect.runFork(Fiber.interrupt(state.fetchFiber));
    }

    if (state.swapFiber !== null) {
      Effect.runFork(Fiber.interrupt(state.swapFiber));
    }

    for (const video of videos) {
      video.removeEventListener("play", syncUi);
      video.removeEventListener("pause", syncUi);
      video.removeEventListener("volumechange", syncUi);
      video.pause();
    }

    soundBtn?.removeEventListener("click", onSoundClick);
    playBtn?.removeEventListener("click", onPlayClick);

    if (state.blobUrl !== null) {
      URL.revokeObjectURL(state.blobUrl);
    }
  };
};

export const mountLoopPosters = (root: ParentNode): (() => void) => {
  const cleanups = [
    ...root.querySelectorAll<HTMLElement>(".video-player-loop"),
  ].flatMap((container) => {
    const cleanup = mountOneLoopPoster(container);

    return cleanup === null ? [] : [cleanup];
  });

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
};
