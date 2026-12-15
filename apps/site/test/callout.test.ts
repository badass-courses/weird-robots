import { parseDocument } from "htmlparser2";
import { describe, expect, it } from "vitest";

import { evidenceOf } from "../scripts/figures.ts";
import { renderMarkdownHtml } from "../scripts/markdown-html.ts";
import { compileReaderNodes } from "../scripts/reader-body-document.ts";
import { ReaderNode } from "../src/reader-node.ts";

const render = (markdown: string) =>
  renderMarkdownHtml(markdown, {
    sourcePath: "<test>",
    smartPunctuation: false,
  });

const compile = (markdown: string) =>
  compileReaderNodes(parseDocument(render(markdown)).children, "<test>");

describe("GFM callouts", () => {
  it('renders DANGER, WARNING (with custom title), TIP, and NOTE as <aside class="callout">', () => {
    expect(
      render("> [!DANGER]\n> Keep servo horns off before `1500 µs`.")
    ).toBe(
      '<aside class="callout" data-tone="danger"><p class="callout-title"><span class="callout-kind">Danger</span></p> <p>Keep servo horns off before <code>1500 µs</code>.</p></aside>'
    );

    expect(
      render(
        "> [!WARNING] File trap\n> Pull the four `α1.0` STLs from Instructables."
      )
    ).toBe(
      '<aside class="callout" data-tone="warning"><p class="callout-title"><span class="callout-kind">Warning</span> · File trap</p> <p>Pull the four <code>α1.0</code> STLs from Instructables.</p></aside>'
    );

    expect(
      render("> [!tip] 100 mm calibration check\n> Measure `99.5–100.5 mm`.")
    ).toBe(
      '<aside class="callout" data-tone="tip"><p class="callout-title"><span class="callout-kind">Tip</span> · 100 mm calibration check</p> <p>Measure <code>99.5–100.5 mm</code>.</p></aside>'
    );

    expect(render("> [!NOTE]\n> Swap motors only with 24 V off.")).toBe(
      '<aside class="callout" data-tone="note"><p class="callout-title"><span class="callout-kind">Note</span></p> <p>Swap motors only with 24 V off.</p></aside>'
    );
  });

  it('renders CHECK as a zero-JS collapsible <details class="callout"> with default and custom titles', () => {
    expect(render("> [!CHECK]\n> The rocker swings `51.77°`.")).toBe(
      '<details class="callout" data-tone="check"><summary class="callout-title"><span class="callout-kind">Check</span> · Check your guess</summary> <p>The rocker swings <code>51.77°</code>.</p></details>'
    );

    expect(
      render(
        "> [!check] Debrief your guesses\n>\n> 1. Unzeroed horn slams the stop.\n> 2. USB `5 V` browns out."
      )
    ).toBe(
      '<details class="callout" data-tone="check"><summary class="callout-title"><span class="callout-kind">Check</span> · Debrief your guesses</summary> <ol><li>Unzeroed horn slams the stop.</li> <li>USB <code>5 V</code> browns out.</li></ol></details>'
    );
  });

  it('renders SIDEQUEST as <aside class="callout" data-tone="sidequest"> with default and custom titles', () => {
    expect(
      render(
        "> [!SIDEQUEST]\n> Explore [Servo types](/projects/eyeball/servo-types)."
      )
    ).toBe(
      '<aside class="callout" data-tone="sidequest"><p class="callout-title"><span class="callout-kind">Side quest · Optional</span></p> <p>Explore <a href="/projects/eyeball/servo-types">Servo types</a>.</p></aside>'
    );

    expect(
      render(
        "> [!sidequest] Servo types and design decisions\n> Compare `MG90S`, serial bus, piezo, and voice-coil drives."
      )
    ).toBe(
      '<aside class="callout" data-tone="sidequest"><p class="callout-title"><span class="callout-kind">Side quest · Optional</span> · Servo types and design decisions</p> <p>Compare <code>MG90S</code>, serial bus, piezo, and voice-coil drives.</p></aside>'
    );
  });

  it("leaves regular blockquotes and unknown markers untouched as <blockquote>", () => {
    expect(render("> Plain quote on the bench.")).toBe(
      "<blockquote><p>Plain quote on the bench.</p></blockquote>"
    );

    expect(render("> [!UNKNOWN] Still a quote\n> Body.")).toBe(
      "<blockquote><p>[!UNKNOWN] Still a quote\nBody.</p></blockquote>"
    );

    expect(render("> [!NOTE]no-space\n> Body.")).toBe(
      "<blockquote><p>[!NOTE]no-space\nBody.</p></blockquote>"
    );
  });

  it("compiles all 6 callout tones cleanly into ReaderNode elements", () => {
    const markdown = [
      "> [!DANGER] Pre-power safety gate",
      "> Isolated `5.0 V` rail.",
      "",
      "> [!WARNING] File trap",
      "> Use the 2017 Instructables files.",
      "",
      "> [!TIP]",
      "> Check `100 mm` first.",
      "",
      "> [!NOTE]",
      "> Open-loop steppers have no encoder.",
      "",
      "> [!CHECK] Debrief your guess",
      "> `51.77°` sweep.",
      "",
      "> [!SIDEQUEST] Servo types",
      "> Skippable detour.",
    ].join("\n");

    const nodes = compile(markdown);

    const calloutSummary = nodes.flatMap((node) => {
      if (!ReaderNode.$is("Element")(node)) {
        return [];
      }

      const classAttr = node.attributes.find(({ name }) => name === "class");
      const toneAttr = node.attributes.find(({ name }) => name === "data-tone");

      return [[node.tag, classAttr?.value, toneAttr?.value]];
    });

    expect(calloutSummary).toEqual([
      ["aside", "callout", "danger"],
      ["aside", "callout", "warning"],
      ["aside", "callout", "tip"],
      ["aside", "callout", "note"],
      ["details", "callout", "check"],
      ["aside", "callout", "sidequest"],
    ]);
  });

  it("extracts figures and URLs cleanly from callout containers", () => {
    const html = render(
      "> [!CHECK] Step 1\n> 2 mm gap — [docs](https://example.com/guide)."
    );

    expect(evidenceOf(html)).toEqual(["1", "2", "https://example.com/guide"]);
  });
});
