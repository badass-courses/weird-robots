import { describe, expect, it } from "vitest";

import { edition } from "../scripts/og-direction.ts";
import { layout } from "../scripts/og-layout.ts";
import {
  artworkReader,
  inlineArt,
  svgDescription,
} from "../scripts/visual-brief.ts";
import { siteHost } from "../src/social.ts";

const reader = artworkReader(
  new URL("../../web/public", import.meta.url).pathname
);

const page = {
  path: "/projects/eyeball",
  title: "Give the eye a sideways glance",
  preview: { kind: "Study", detail: "Where would the pivot go?" },
};

describe("Technical prints", () => {
  it("uses the canonical address, theme, contextual alt text and a legible heading", () => {
    for (const theme of ["ink", "paper", "split"] as const) {
      const sample = {
        ...page,
        preview: { ...page.preview, theme, art: "/art/side-eye-light.webp" },
      };

      const direction = edition(sample);
      expect(direction.artwork).toEqual([
        theme === "paper"
          ? "/art/side-eye-light.webp"
          : "/art/side-eye-dark.webp",
      ]);
      expect(direction.artAlt).toContain("raised paper eyebrow");
      const { body, title } = layout(sample, direction, []);
      expect(body).toContain(siteHost + page.path);
      expect(body).not.toContain("joel.build");
      expect(title.lines.join(" ")).toBe(sample.title);
      expect(title.size).toBeGreaterThanOrEqual(40);
      expect(title.lines.length * title.size).toBeLessThanOrEqual(350);
    }
  });
  it("respects authored overrides, rejects missing artwork descriptions and unprintable titles", () => {
    const preview = {
      ...page.preview,
      headline: "A glance",
      art: "/art/new.webp",
    };

    expect(() => edition({ ...page, preview })).toThrow("artAlt");

    const direction = edition({
      ...page,
      preview: { ...preview, artAlt: "A steel arm." },
    });

    expect(direction.heading).toBe("A glance");
    expect(() =>
      layout(page, { ...direction, heading: "W".repeat(120) }, [])
    ).toThrow("preview.headline");
    expect(() => reader("/art/../../outside.svg")).toThrow(
      "Invalid local illustration path"
    );
    expect(() => reader("/art/missing.webp")).toThrow();
  });
});

describe("Illustrations and captions", () => {
  const picture =
    '<picture class="ink"><source media="screen and (prefers-color-scheme: dark)" srcset="/art/side-eye-dark.webp"><img src="/art/side-eye-light.webp" alt="Raised eyebrow"></picture>';

  it("describes one picture in both themes", () => {
    const figures = inlineArt(
      `<figure>${picture}<figcaption>A sideways glance</figcaption></figure>`,
      reader
    );

    expect(figures).toHaveLength(1);
    expect(figures[0]?.caption).toBe("A sideways glance");
    expect(figures[0]?.light.sha256).not.toBe(figures[0]?.dark?.sha256);
    expect(
      inlineArt(
        '<a aria-label="Creator" href="/"><img src="/avatar.jpg" alt=""></a>',
        reader
      )
    ).toHaveLength(0);
  });
  it("rejects broken pairs, duplicate or unlabelled images, and missing captions", () => {
    expect(() =>
      inlineArt(picture.replace("side-eye-dark", "other-dark"), reader)
    ).toThrow("mismatched");
    expect(() =>
      inlineArt(picture.replace("</picture>", "<img></picture>"), reader)
    ).toThrow("one fallback");
    expect(() =>
      inlineArt(picture.replace("Raised eyebrow", ""), reader)
    ).toThrow("describe");
    expect(() => inlineArt(`<figure>${picture}</figure>`, reader)).toThrow(
      "caption"
    );
    expect(() =>
      inlineArt('<img src="/test.svg" alt="image">', reader)
    ).toThrow("describe");
  });
  it("keeps diagrams self-contained and readable as text", () => {
    const svg = "<svg><title>Crank</title><desc>One short link</desc></svg>";
    expect(svgDescription("test", svg).description).toBe("One short link");
    expect(() => svgDescription("test", "<svg/>")).toThrow("description");

    for (const element of [
      '<style>@import "font";</style>',
      '<image href="https://example.org/a.jpg"/>',
      "<style>path{fill:url(https://example.org)}</style>",
    ]) {
      expect(() =>
        svgDescription("test", svg.replace("</svg>", `${element}</svg>`))
      ).toThrow("self-contained");
    }
  });
});
