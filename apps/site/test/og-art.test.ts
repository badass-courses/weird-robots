import { parseDocument } from "htmlparser2";
import { describe, expect, it } from "vitest";

import { attachPreviewArt } from "../scripts/social-preview.ts";

const base = { kind: "Idea wiki", detail: "Sample detail" };

describe("OG preview art discovery", () => {
  it("preserves explicit preview.art overrides", () => {
    const doc = parseDocument(
      '<img src="/ideas/blueprints/crazyflie.svg" alt="x">'
    );

    const result = attachPreviewArt("/projects/ideas/crazyflie", doc, {
      ...base,
      art: "/eyeball/class-1-overview.svg",
    });

    expect(result.art).toBe("/eyeball/class-1-overview.svg");
  });

  it("picks light Mode B blueprint SVGs and skips dark, mobile, and print-sheet variants", () => {
    const doc = parseDocument(
      [
        '<img src="/eyeball/cardboard-four-bar.svg" alt="sheet">',
        '<img src="/eyeball/class-1-overview-dark.svg" alt="dark">',
        '<img src="/eyeball/class-1-overview-mobile.svg" alt="mobile">',
        '<img src="/eyeball/class-1-overview.svg" alt="light">',
        '<img src="/eyeball/sketch-four-bar-light.webp" alt="napkin">',
      ].join("")
    );

    const result = attachPreviewArt(
      "/projects/eyeball/class-1-cardboard",
      doc,
      base
    );

    expect(result.art).toBe("/eyeball/class-1-overview.svg");
  });

  it("falls back to light napkin WebPs when a lesson has no Mode B SVG", () => {
    const doc = parseDocument(
      '<img src="/eyeball/sketch-four-bar-light.webp"><img src="/eyeball/sketch-four-bar-dark.webp">'
    );

    const result = attachPreviewArt(
      "/projects/eyeball/four-bar-linkage",
      doc,
      base
    );

    expect(result.art).toBe("/eyeball/sketch-four-bar-light.webp");
  });

  it("attaches curated 2x2 collages for /projects/ideas and /projects, and milestone art for PAROL6", () => {
    const empty = parseDocument("<p>Index</p>");

    const ideas = attachPreviewArt("/projects/ideas", empty, base);
    expect(ideas.artGrid).toHaveLength(4);

    const projects = attachPreviewArt("/projects", empty, base);
    expect(projects.artGrid).toHaveLength(4);

    const parol6 = attachPreviewArt("/projects/parol6", empty, base);
    expect(parol6.art).toBe("/parol6/napkin-parol6-m3-light.webp");

    const videoM2 = attachPreviewArt("/projects/parol6/video-m2", empty, base);
    expect(videoM2.art).toBe("/parol6/napkin-parol6-m2-light.webp");
  });
});
