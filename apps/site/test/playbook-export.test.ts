import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Predicate } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import source from "./playbook-source.json" with { type: "json" };

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const readExport = Effect.fnUntraced(function* readExport(path: string) {
  const fs = yield* FileSystem.FileSystem;

  return parseDocument(
    yield* fs.readFileString(new URL(`${path}index.html`, exportRoot).pathname)
  ).children;
});

type Block =
  | { readonly items: readonly (readonly Run[])[] }
  | {
      readonly head: readonly string[];
      readonly rows: readonly (readonly {
        readonly content: readonly Run[];
      }[])[];
    }
  | { readonly content: readonly Run[] };

type Run = (typeof source.intro)[number]["content"][number];

const textOf = (runs: readonly Run[]) => runs.map(({ text }) => text).join("");

const blocksOf = (block: Block): [string, string][] => {
  if ("items" in block && block.items !== undefined) {
    return block.items.map((item) => ["li", textOf(item)]);
  }

  if ("rows" in block && block.rows !== undefined) {
    return [
      ...block.head.map((cell): [string, string] => ["th", cell]),
      ...block.rows
        .flat()
        .map(({ content }): [string, string] => ["td", textOf(content)]),
    ];
  }

  if ("content" in block && block.content !== undefined) {
    return [["p", textOf(block.content)]];
  }

  throw new Error("Unrecognized playbook block");
};

const sourceBlocks: [string, string][] = [
  ["h1", source.title],
  ...source.intro.map(({ content }): [string, string] => [
    "p",
    textOf(content),
  ]),
  ...source.sections.flatMap(
    ({ heading, level, blocks }): [string, string][] => [
      [`h${level}`, heading],
      ...blocks.flatMap(blocksOf),
    ]
  ),
];

const runsOf = (block: Block): readonly Run[] => {
  if ("items" in block && block.items !== undefined) {
    return block.items.flat();
  }

  if ("rows" in block && block.rows !== undefined) {
    return block.rows.flat().flatMap(({ content }) => content);
  }

  if ("content" in block && block.content !== undefined) {
    return block.content;
  }

  throw new Error("Unrecognized playbook block");
};

const sourceRuns: Run[] = [
  ...source.intro.flatMap(({ content }) => content),
  ...source.sections.flatMap(({ blocks }) => blocks.flatMap(runsOf)),
];

it.effect(
  `exports all ${sourceBlocks.length} playbook text blocks and their links verbatim`,
  () =>
    Effect.gen(function* checkPlaybook() {
      const [main] = DomUtils.getElementsByTagName(
        "main",
        yield* readExport("playbook/")
      );

      expect(main?.attribs["data-path"]).toBe("/playbook");

      const body = main?.children ?? [];

      const textBlocks = DomUtils.findAll(
        ({ name }) => /^(?:h[1-3]|p|li|t[dh])$/u.test(name),
        body
      ).filter(
        (node) =>
          !(
            node.name === "p" &&
            DomUtils.textContent(node).startsWith("See also: ")
          )
      );

      expect(
        textBlocks.map((node) => [node.name, DomUtils.textContent(node)])
      ).toEqual(sourceBlocks);
      expect(
        textBlocks.flatMap((node) =>
          DomUtils.getElementsByTagName("a", node.children).map((link) => [
            DomUtils.textContent(link),
            link.attribs.href,
          ])
        )
      ).toEqual(
        sourceRuns.flatMap((run) =>
          Predicate.isTagged(run, "Link") && "href" in run
            ? [[run.text, run.href]]
            : []
        )
      );
      expect(
        DomUtils.getElementsByTagName("em", body).map(DomUtils.textContent)
      ).toEqual(
        sourceRuns.flatMap((run) =>
          Predicate.isTagged(run, "Em") ? [run.text] : []
        )
      );

      for (const { id, heading } of source.sections) {
        if (id !== undefined) {
          expect(textBlocks.find(({ attribs }) => attribs.id === id)).toSatisfy(
            (node: (typeof textBlocks)[number] | undefined) =>
              node !== undefined && DomUtils.textContent(node) === heading
          );
        }
      }

      expect(DomUtils.getElementsByTagName("img", body)).toHaveLength(0);
    }).pipe(Effect.provide(NodeServices.layer))
);

it.effect(
  "links the playbook from the hub, maker index and primary navigation",
  () =>
    Effect.gen(function* checkNavigation() {
      for (const route of ["", "maker/"]) {
        const children = yield* readExport(route);
        const [main] = DomUtils.getElementsByTagName("main", children);

        const primaryNav = DomUtils.getElementsByTagName("nav", children).find(
          ({ attribs }) => attribs["aria-label"] === "Primary navigation"
        );

        for (const container of [main, primaryNav]) {
          expect(
            DomUtils.getElementsByTagName("a", container?.children ?? []).map(
              ({ attribs }) => attribs.href
            )
          ).toContain("/playbook");
        }
      }
    }).pipe(Effect.provide(NodeServices.layer))
);
