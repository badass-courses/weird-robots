import { ssr } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { expect, it } from "@effect/vitest";
import pages from "@rat-stack/site/content" with { type: "json" };
import { Effect, Option, Schema } from "effect";

import { Pages } from "../../site/src/page.js";
import { ReaderNode } from "../../site/src/reader-node.js";
import { BlueprintsPage } from "../src/client/effect-ui/blueprints-page.js";
import { ReaderPage } from "../src/client/effect-ui/component.js";
import { SkillsPage } from "../src/client/effect-ui/skills-page.js";
import { readerVariant } from "../src/effect-ui-routes.js";
import { PlayVideoMessage } from "../src/features/video-player-effect-ui.js";

const allPages = Schema.decodeUnknownSync(Pages)(pages);

for (const page of allPages) {
  it.effect(`adopts ${page.path} without rewriting server DOM`, () =>
    Effect.gen(function* readerParity() {
      const variant = readerVariant(page);

      const pageComponent = {
        blueprints: BlueprintsPage,
        reader: ReaderPage,
        skills: SkillsPage,
      }[variant];

      const rendered = yield* ssr(pageComponent, page);

      const main = yield* Effect.fromOption(
        Option.fromNullishOr(rendered.container.querySelector("main"))
      );

      expect(main.dataset.path).toBe(page.path);
      expect(rendered.adopted).toEqual(
        variant === "skills"
          ? [
              "/ReaderPage",
              expect.stringMatching(/^\/ReaderPage\/SkillTree\[/u),
            ]
          : ["/ReaderPage"]
      );
      expect(main.querySelector("h1")?.textContent).toMatch(/\S/u);
    }).pipe(Effect.provide(TestHost.layer()))
  );
}

it.effect(
  "selects one click-to-play video while retaining the lazy embed and fallback link",
  () =>
    Effect.gen(function* videoSelection() {
      const rendered = yield* ssr(ReaderPage, {
        path: "/video-fixture",
        title: "Video fixture",
        found: "",
        related: [],
        nodes: [
          ReaderNode.Video({
            source: {
              provider: "youtube",
              id: "dQw4w9WgXcQ",
              title: "Click to play",
            },
          }),
          ReaderNode.Video({
            source: {
              provider: "youtube",
              id: "dQw4w9WgXcQ",
              title: "Lazy embed",
              loading: "lazy",
            },
          }),
          ReaderNode.Video({
            source: {
              provider: "mux",
              id: "fixture",
              title: "Captioned video",
              captions: { id: "en-track", language: "en", label: "English" },
            },
          }),
          ReaderNode.Element({
            tag: "a",
            attributes: [
              {
                name: "href",
                value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              },
            ],
            children: [ReaderNode.Text({ value: "Watch on YouTube" })],
          }),
        ],
      });

      const { container, root } = rendered;

      const lazy = container.querySelector('iframe[loading="lazy"]');

      const fallback = container.querySelector(
        'a[href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"]'
      );

      expect(rendered.adopted).toEqual(["/ReaderPage"]);
      expect(lazy?.getAttribute("src")).not.toContain("autoplay=1");
      expect(fallback?.textContent).toBe("Watch on YouTube");
      expect(container.querySelectorAll(".video-player button")).toHaveLength(
        2
      );
      expect(
        container
          .querySelector(
            'img[src="https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg"]'
          )
          ?.getAttribute("loading")
      ).toBe("lazy");

      root.send(PlayVideoMessage.make({ id: "0" }));
      yield* TestHost.settle;

      const frame =
        container.querySelector<HTMLIFrameElement>("#player-media-0");

      expect(frame?.src).toContain("autoplay=1");
      expect(container.querySelector('iframe[loading="lazy"]')).toBe(lazy);

      root.send(PlayVideoMessage.make({ id: "2" }));
      yield* TestHost.settle;

      const video = container.querySelector("video");
      const captions = video?.querySelector("track");

      expect(container.querySelector("iframe:not([loading])")).toBeNull();
      expect(video?.getAttribute("crossorigin")).toBe("anonymous");
      expect(captions?.getAttribute("src")).toContain("en-track");
      expect(captions?.getAttribute("srclang")).toBe("en");
      expect(captions?.getAttribute("label")).toBe("English");
      expect(container.querySelector('iframe[loading="lazy"]')).toBe(lazy);
      expect(container.contains(fallback)).toBe(true);
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "renders a 14px inline compass icon inside sidequest callouts with zero-JS SSR parity",
  () =>
    Effect.gen(function* sidequestIcon() {
      const rendered = yield* ssr(ReaderPage, {
        path: "/sidequest-fixture",
        title: "Sidequest fixture",
        found: "",
        related: [],
        nodes: [
          ReaderNode.Element({
            tag: "aside",
            attributes: [
              { name: "class", value: "callout" },
              { name: "data-tone", value: "sidequest" },
            ],
            children: [
              ReaderNode.Element({
                tag: "p",
                attributes: [{ name: "class", value: "callout-title" }],
                children: [
                  ReaderNode.Element({
                    tag: "span",
                    attributes: [{ name: "class", value: "callout-kind" }],
                    children: [
                      ReaderNode.Text({ value: "Side quest · Optional" }),
                    ],
                  }),
                  ReaderNode.Text({ value: " · Servo types" }),
                ],
              }),
              ReaderNode.Element({
                tag: "p",
                attributes: [],
                children: [ReaderNode.Text({ value: "Skippable detour." })],
              }),
            ],
          }),
        ],
      });

      const icon = rendered.container.querySelector(
        'aside.callout[data-tone="sidequest"] .callout-kind svg.hugeicon'
      );

      expect(rendered.adopted).toEqual(["/ReaderPage"]);
      expect(icon?.getAttribute("width")).toBe("14");
      expect(icon?.getAttribute("height")).toBe("14");
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      expect(icon?.querySelector("circle")?.namespaceURI).toBe(
        "http://www.w3.org/2000/svg"
      );
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "keeps a saved bench note available while playing a lesson video",
  () =>
    Effect.gen(function* benchVideo() {
      const { container, root } = yield* ssr(ReaderPage, {
        path: "/projects/eyeball/alpha-1-teardown",
        title: "Eye",
        found: "",
        related: [],
        nodes: [
          ReaderNode.Video({
            source: {
              provider: "youtube",
              id: "I7IxOmThaxw",
              title: "Assembly",
            },
          }),
        ],
      });

      yield* TestHost.settle;

      const panel =
        container.querySelector<HTMLDetailsElement>(".bench-notebook");

      expect(panel?.hidden).toBe(false);
      expect(panel?.querySelector("summary")?.textContent).toContain("of 6");
      const note = panel?.querySelector("textarea");

      if (note) {
        note.value = "Left side rubs";
        note.dispatchEvent(new Event("input"));
      }

      root.send(PlayVideoMessage.make({ id: "0" }));
      yield* TestHost.settle;
      expect(
        container.querySelector<HTMLDetailsElement>(".bench-notebook")?.hidden
      ).toBe(false);
      expect(panel?.querySelector("summary")?.textContent).toContain("of 6");
      expect(panel?.querySelector("textarea")?.value).toBe("Left side rubs");
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "renders a muted looping Mux living poster with sound toggle and local poster",
  () =>
    Effect.gen(function* loopPosterTest() {
      const { container } = yield* ssr(ReaderPage, {
        path: "/loop-fixture",
        title: "Loop fixture",
        found: "",
        related: [],
        nodes: [
          ReaderNode.Video({
            source: {
              provider: "mux",
              id: "LoopPlayback01",
              title: "The Sewer Lair living poster",
              mode: "loop",
              poster: "/ratcam/the-sewer-lair-web-v2.webp",
            },
          }),
        ],
      });

      yield* TestHost.settle;

      const video = container.querySelector<HTMLVideoElement>(
        ".video-player-loop video"
      );

      const soundBtn =
        container.querySelector<HTMLButtonElement>("[data-loop-sound]");

      expect(video?.getAttribute("poster")).toBe(
        "/ratcam/the-sewer-lair-web-v2.webp"
      );
      expect(video?.hasAttribute("loop")).toBe(true);
      expect(video?.muted).toBe(true);
      expect(video?.querySelector("source")?.getAttribute("src")).toBe(
        "https://stream.mux.com/LoopPlayback01/highest.mp4"
      );
      expect(soundBtn?.getAttribute("aria-pressed")).toBe("false");

      soundBtn?.click();
      expect(video?.muted).toBe(false);
      expect(soundBtn?.getAttribute("aria-pressed")).toBe("true");
    }).pipe(Effect.provide(TestHost.layer()))
);
