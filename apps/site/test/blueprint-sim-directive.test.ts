import { parseDocument } from "htmlparser2";
import { expect, it } from "vitest";

import { renderMarkdownHtml } from "../scripts/markdown-html.ts";
import { compileReaderNodes } from "../scripts/reader-body-document.ts";
import { ReaderNode } from "../src/reader-node.ts";

const compile = (markup: string) =>
  compileReaderNodes(parseDocument(markup).children, "<test>");

it("compiles an eyeball-quad blueprint-sim directive", () => {
  expect(
    compile(
      '<blueprint-sim kind="eyeball-quad" fallback="/eyeball/eyeball-quad.svg" title="Four-panel engineering view" caption="Four-view kinematic rig"></blueprint-sim>'
    )
  ).toEqual([
    ReaderNode.BlueprintSim({
      sim: {
        kind: "eyeball-quad",
        fallback: "/eyeball/eyeball-quad.svg",
        title: "Four-panel engineering view",
        caption: "Four-view kinematic rig",
      },
    }),
  ]);
});

it("compiles a valid blueprint-sim directive with optional caption", () => {
  expect(
    compile(
      '<blueprint-sim kind="four-bar" fallback="/blueprints/four-bar.svg" title="Four-bar linkage" caption="Grashof crank-rocker preview"></blueprint-sim>'
    )
  ).toEqual([
    ReaderNode.BlueprintSim({
      sim: {
        kind: "four-bar",
        fallback: "/blueprints/four-bar.svg",
        title: "Four-bar linkage",
        caption: "Grashof crank-rocker preview",
      },
    }),
  ]);
});

it("compiles a blueprint-sim directive without caption and preserves it as raw markdown HTML block", () => {
  const markdown =
    '<blueprint-sim kind="concentric-section" fallback="/blueprints/section.svg" title="Concentric section"></blueprint-sim>';

  const html = renderMarkdownHtml(markdown, {
    sourcePath: "<test>",
    smartPunctuation: false,
  });

  expect(html).toBe(markdown);
  expect(compile(html)).toEqual([
    ReaderNode.BlueprintSim({
      sim: {
        kind: "concentric-section",
        fallback: "/blueprints/section.svg",
        title: "Concentric section",
      },
    }),
  ]);
});

it.each([
  'kind="unknown-sim" fallback="/a.svg" title="Bad kind"',
  'kind="four-bar" fallback="/a.svg" title="Extra" extra="nope"',
  'kind="four-bar" fallback="" title="Empty fallback"',
  'kind="four-bar" fallback="   " title="Blank fallback"',
  'kind="four-bar" fallback="javascript:alert(1)" title="Unsafe url"',
  'kind="four-bar" fallback="data:image/svg+xml,<svg/>" title="Data url"',
  'kind="four-bar" fallback="/a.svg"',
  'fallback="/a.svg" title="Missing kind"',
])("rejects invalid blueprint-sim attributes: %s", (attributes) => {
  expect(() =>
    compile(`<blueprint-sim ${attributes}></blueprint-sim>`)
  ).toThrow("Invalid blueprint-sim");
});

it("rejects non-empty blueprint-sim directives", () => {
  expect(() =>
    compile(
      '<blueprint-sim kind="blink-lid" fallback="/lid.svg" title="Blink lid"><p>child</p></blueprint-sim>'
    )
  ).toThrow("Invalid blueprint-sim");
});
