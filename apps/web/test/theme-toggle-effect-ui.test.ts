import { ssr } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";

import { ReaderNode } from "../../site/src/reader-node.js";
import { ReaderPage } from "../src/client/effect-ui/component.js";
import {
  darkThemeColor,
  lightThemeColor,
  setupThemeToggle,
  themeStorageKey,
} from "../src/features/theme-toggle-effect-ui.js";

const napkinFixturePage = {
  path: "/theme-fixture",
  title: "Theme fixture",
  found: "",
  related: [],
  nodes: [
    ReaderNode.Element({
      tag: "figure",
      attributes: [{ name: "class", value: "idea-photo napkin-sketch" }],
      children: [
        ReaderNode.Element({
          tag: "picture",
          attributes: [{ name: "class", value: "ink" }],
          children: [
            ReaderNode.Element({
              tag: "source",
              attributes: [
                {
                  name: "media",
                  value: "screen and (prefers-color-scheme: dark)",
                },
                { name: "srcset", value: "/eyeball/sketch-dark.webp" },
              ],
              children: [],
            }),
            ReaderNode.Element({
              tag: "img",
              attributes: [
                { name: "src", value: "/eyeball/sketch-light.webp" },
                { name: "alt", value: "A hand crank turns a paper eyebrow." },
              ],
              children: [],
            }),
          ],
        }),
      ],
    }),
  ],
};

const addThemeColorMeta = (doc: Document) => {
  const meta = doc.createElement("meta");
  meta.name = "theme-color";
  meta.content = lightThemeColor;
  doc.head.append(meta);

  return meta;
};

const withCleanStorage = Effect.acquireRelease(
  Effect.sync(() => {
    localStorage.removeItem(themeStorageKey);

    return { storage: localStorage };
  }),
  ({ storage }) =>
    Effect.sync(() => {
      storage.removeItem(themeStorageKey);
    })
);

it.effect(
  "adopts SSR without hydration mismatch and toggles data-mode, storage, theme-color, and aria-pressed",
  () =>
    Effect.gen(function* toggleTheme() {
      yield* withCleanStorage;

      const rendered = yield* ssr(ReaderPage, napkinFixturePage);
      yield* TestHost.settle;

      expect(rendered.adopted).toEqual(["/ReaderPage"]);

      const meta = addThemeColorMeta(rendered.document);

      const button =
        rendered.container.querySelector<HTMLButtonElement>(".theme-toggle");

      const source = rendered.container.querySelector("picture.ink > source");
      expect(
        rendered.container.querySelectorAll("picture.ink img")
      ).toHaveLength(1);
      expect(source?.getAttribute("media")).toBe(
        "screen and (prefers-color-scheme: dark)"
      );
      expect(button).not.toBeNull();
      expect(button?.getAttribute("aria-pressed")).toBe("false");
      expect(button?.querySelector(".theme-toggle-label")?.textContent).toBe(
        "Light"
      );
      expect(rendered.document.documentElement.dataset.mode).toBeUndefined();

      button?.click();

      expect(rendered.document.documentElement.dataset.mode).toBe("dark");
      expect(source?.getAttribute("media")).toBe("screen");
      expect(localStorage.getItem(themeStorageKey)).toBe("dark");
      expect(meta.content).toBe(darkThemeColor);
      expect(button?.getAttribute("aria-pressed")).toBe("true");
      expect(button?.querySelector(".theme-toggle-label")?.textContent).toBe(
        "Dark"
      );

      button?.click();

      expect(rendered.document.documentElement.dataset.mode).toBe("light");
      expect(source?.getAttribute("media")).toBe("not all");
      expect(localStorage.getItem(themeStorageKey)).toBe("light");
      expect(meta.content).toBe(lightThemeColor);
      expect(button?.getAttribute("aria-pressed")).toBe("false");
      expect(button?.querySelector(".theme-toggle-label")?.textContent).toBe(
        "Light"
      );
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
);

it.effect(
  "applies stored data-mode and button state on initial mount when a stored mode already exists",
  () =>
    Effect.gen(function* syncStoredModes() {
      yield* withCleanStorage;
      localStorage.setItem(themeStorageKey, "dark");

      const darkRendered = yield* ssr(ReaderPage, napkinFixturePage);
      yield* TestHost.settle;

      expect(
        darkRendered.container
          .querySelector("picture.ink > source")
          ?.getAttribute("media")
      ).toBe("screen");
      expect(darkRendered.adopted).toEqual(["/ReaderPage"]);

      const darkButton =
        darkRendered.container.querySelector<HTMLButtonElement>(
          ".theme-toggle"
        );

      expect(darkRendered.document.documentElement.dataset.mode).toBe("dark");
      expect(darkButton?.getAttribute("aria-pressed")).toBe("true");
      expect(
        darkButton?.querySelector(".theme-toggle-label")?.textContent
      ).toBe("Dark");

      localStorage.setItem(themeStorageKey, "light");

      const lightRendered = yield* ssr(ReaderPage, napkinFixturePage);
      yield* TestHost.settle;

      expect(
        lightRendered.container
          .querySelector("picture.ink > source")
          ?.getAttribute("media")
      ).toBe("not all");
      expect(lightRendered.adopted).toEqual(["/ReaderPage"]);

      const lightButton =
        lightRendered.container.querySelector<HTMLButtonElement>(
          ".theme-toggle"
        );

      expect(lightRendered.document.documentElement.dataset.mode).toBe("light");
      expect(lightButton?.getAttribute("aria-pressed")).toBe("false");
      expect(
        lightButton?.querySelector(".theme-toggle-label")?.textContent
      ).toBe("Light");
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
);

it.effect(
  "starts from OS dark preference when unset and flips cleanly to light",
  () =>
    Effect.gen(function* osDarkStart() {
      yield* withCleanStorage;

      const doc = new DOMParser().parseFromString(
        '<!doctype html><html><head><meta name="theme-color" content="#ffffff"></head><body><button class="theme-toggle" type="button"><span class="theme-toggle-label">Theme</span></button></body></html>',
        "text/html"
      );

      const button = doc.querySelector<HTMLButtonElement>(".theme-toggle");

      const meta = doc.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]'
      );

      expect(button).not.toBeNull();
      expect(meta).not.toBeNull();

      if (button === null || meta === null) {
        return;
      }

      const cleanup = setupThemeToggle(button, () => ({ matches: true }));

      expect(doc.documentElement.dataset.mode).toBeUndefined();
      expect(meta.content).toBe(darkThemeColor);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(button.querySelector(".theme-toggle-label")?.textContent).toBe(
        "Dark"
      );

      button.click();

      expect(doc.documentElement.dataset.mode).toBe("light");
      expect(localStorage.getItem(themeStorageKey)).toBe("light");
      expect(meta.content).toBe(lightThemeColor);
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(button.querySelector(".theme-toggle-label")?.textContent).toBe(
        "Light"
      );

      cleanup();
    }).pipe(Effect.scoped)
);

it.effect("removes the click listener when the mounted scope closes", () =>
  Effect.gen(function* cleanupOnUnmount() {
    yield* withCleanStorage;

    const { button, doc } = yield* Effect.gen(function* innerMount() {
      const rendered = yield* ssr(ReaderPage, napkinFixturePage);
      yield* TestHost.settle;

      return {
        button:
          rendered.container.querySelector<HTMLButtonElement>(".theme-toggle"),
        doc: rendered.document,
      };
    }).pipe(Effect.scoped);

    expect(button).not.toBeNull();
    button?.click();

    expect(doc.documentElement.dataset.mode).toBeUndefined();
    expect(localStorage.getItem(themeStorageKey)).toBeNull();
  }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
);

it("respects the mobile drawing when the reader overrides the OS, then switches back", () => {
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body><button></button>
      <picture class="ink">
        <source media="screen and (prefers-color-scheme: dark) and (max-width: 639.98px)" srcset="small-dark.svg">
        <source media="screen and (prefers-color-scheme: dark)" srcset="large-dark.svg">
        <source media="screen and (max-width: 639.98px)" srcset="small.svg">
        <img src="large.svg" alt="A diagram of the crank.">
      </picture></body></html>`,
    "text/html"
  );

  const button = doc.querySelector("button");

  if (button === null) {
    throw new Error("Missing theme button");
  }

  doc.documentElement.dataset.mode = "light";
  const stop = setupThemeToggle(button, () => ({ matches: true }));

  const media = () =>
    Array.from(doc.querySelectorAll("source"), (source) => source.media);

  try {
    expect(doc.querySelectorAll("img")).toHaveLength(1);
    expect(media()).toEqual([
      "not all",
      "not all",
      "screen and (max-width: 639.98px)",
    ]);
    button.click();
    expect(media()).toEqual([
      "screen and (max-width: 639.98px)",
      "screen",
      "screen and (max-width: 639.98px)",
    ]);
    button.click();
    expect(media()).toEqual([
      "not all",
      "not all",
      "screen and (max-width: 639.98px)",
    ]);
  } finally {
    stop();
    localStorage.removeItem(themeStorageKey);
  }
});
