// @effect-diagnostics-next-line nodeBuiltinImport:off -- Load the site stylesheet once for pure DOM selector checks.
import { readFileSync } from "node:fs";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Resolve the sibling stylesheet path in jsdom tests.
import path from "node:path";

import { ssr } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";

import { ReaderNode } from "../../site/src/reader-node.js";
import { ReaderPage } from "../src/client/effect-ui/component.js";

const stylesheet = readFileSync(
  path.resolve(import.meta.dirname, "../../site/src/rat.css"),
  "utf-8"
);

const externalAfterRule =
  /(?<selector>:is\(a\[href\^="http:\/\/" i\][^{]+?)::after\s*\{(?<body>[^}]+)\}/gu;

const extractExternalSelector = (css: string) => {
  const rules = [...css.matchAll(externalAfterRule)];

  const base = rules.find(
    (match) => !(match.groups?.selector ?? "").includes(":hover")
  );

  const interactive = rules.find((match) =>
    (match.groups?.selector ?? "").includes(":hover")
  );

  return {
    baseBody: base?.groups?.body ?? "",
    baseSelector: (base?.groups?.selector ?? "").trim(),
    interactiveBody: interactive?.groups?.body ?? "",
    interactiveSelector: (interactive?.groups?.selector ?? "").trim(),
  };
};

it.effect(
  "matches only true external links and excludes internal, same-origin, chrome, and image-only links",
  () =>
    Effect.sync(() => {
      const { baseBody, baseSelector, interactiveBody, interactiveSelector } =
        extractExternalSelector(stylesheet);

      expect(baseSelector).not.toBe("");
      expect(baseBody).toContain(
        "background: linear-gradient(currentColor, currentColor) center / 0.66em 0.66em"
      );
      expect(baseBody).not.toContain("background-color:");
      expect(baseBody).toContain('content: "\\2060\\00a0" / "";');
      expect(baseBody).toContain("display: inline;");
      expect(baseBody).toContain("data:image/svg+xml,");
      expect(baseBody).toContain("M7 7h10v10M7 17 17 7");
      expect(baseBody).toContain("center / 1.1em 1.1em no-repeat;");
      expect(interactiveSelector).toContain(":is(:hover, :focus-visible)");
      expect(interactiveBody).toContain("opacity: 1;");

      const fixture = new DOMParser().parseFromString(
        `<!doctype html><html><body>
          <a id="ext-https" href="https://github.com/badass-courses/weird-robots">GitHub</a>
          <a id="ext-http" href="http://example.com/guide">Example</a>
          <a id="ext-upper" href="HTTPS://RATSTACK.SH">Rat Stack</a>
          <a id="ext-lookalike" href="https://weirdrobots.com.example/page">Lookalike</a>
          <a id="rel-root" href="/projects">Projects</a>
          <a id="rel-dot" href="./skills">Skills</a>
          <a id="fragment" href="#sources">Sources</a>
          <a id="mailto" href="mailto:hello@example.com">Email</a>
          <a id="same-apex" href="https://weirdrobots.com">Apex</a>
          <a id="same-path" href="https://weirdrobots.com/projects">Same path</a>
          <a id="same-query" href="https://weirdrobots.com?q=1">Same query</a>
          <a id="same-hash" href="https://weirdrobots.com#top">Same hash</a>
          <a id="same-http" href="http://weirdrobots.com/projects">Same http</a>
          <a id="same-www" href="https://www.weirdrobots.com/projects">Same www</a>
          <a id="brand" class="brand" href="https://example.com">Brand</a>
          <a id="para" class="paragraph-link" href="https://example.com">¶</a>
          <a id="img-only" href="https://example.com"><img src="/diagram.png" alt="Diagram"></a>
          <a id="picture-only" href="https://example.com"><picture><source srcset="/a.webp"><img src="/a.png" alt="Sketch"></picture></a>
        </body></html>`,
        "text/html"
      );

      const matched = [...fixture.querySelectorAll(baseSelector)].map(
        (element) => element.id
      );

      expect(matched).toEqual([
        "ext-https",
        "ext-http",
        "ext-upper",
        "ext-lookalike",
      ]);
    })
);

it.effect(
  "targets only external links inside a rendered ReaderPage document",
  () =>
    Effect.gen(function* verifyRenderedReader() {
      const { baseSelector } = extractExternalSelector(stylesheet);

      const rendered = yield* ssr(ReaderPage, {
        found: "",
        nodes: [
          ReaderNode.Element({
            attributes: [],
            children: [
              ReaderNode.Element({
                attributes: [
                  {
                    name: "href",
                    value: "https://github.com/badass-courses/weird-robots",
                  },
                ],
                children: [ReaderNode.Text({ value: "Source" })],
                tag: "a",
              }),
              ReaderNode.Text({ value: " · " }),
              ReaderNode.Element({
                attributes: [{ name: "href", value: "/projects" }],
                children: [ReaderNode.Text({ value: "Projects" })],
                tag: "a",
              }),
              ReaderNode.Text({ value: " · " }),
              ReaderNode.Element({
                attributes: [{ name: "href", value: "#top" }],
                children: [ReaderNode.Text({ value: "Top" })],
                tag: "a",
              }),
              ReaderNode.Text({ value: " · " }),
              ReaderNode.Element({
                attributes: [
                  { name: "href", value: "https://weirdrobots.com/skills" },
                ],
                children: [ReaderNode.Text({ value: "Skills" })],
                tag: "a",
              }),
              ReaderNode.Text({ value: " · " }),
              ReaderNode.Element({
                attributes: [{ name: "href", value: "https://example.com" }],
                children: [
                  ReaderNode.Element({
                    attributes: [
                      { name: "src", value: "/sketch.webp" },
                      { name: "alt", value: "Sketch" },
                    ],
                    children: [],
                    tag: "img",
                  }),
                ],
                tag: "a",
              }),
            ],
            tag: "p",
          }),
        ],
        path: "/external-links-fixture",
        related: [],
        title: "External links fixture",
      });

      const matchedHrefs = [
        ...rendered.container.querySelectorAll(baseSelector),
      ].map((element) => element.getAttribute("href"));

      expect(matchedHrefs).toEqual([
        "https://github.com/badass-courses/weird-robots",
      ]);
    }).pipe(Effect.provide(TestHost.layer()))
);
