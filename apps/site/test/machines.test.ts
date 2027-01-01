// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read canonical JSON fixtures and exported HTML in unit tests.
import { existsSync, readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { Schema } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import shops from "../../../.brain/data/shops.json" with { type: "json" };
import builtPages from "../dist/pages.json" with { type: "json" };
import {
  MachineCatalog,
  machineIndexPath,
  machineItemPath,
  machinePages,
  validateMachineCatalog,
} from "../scripts/machines.ts";
import { markdownHast, serializeHast } from "../scripts/markdown-html.ts";
import { exportFileFor } from "../scripts/og-contract.ts";
import { compileReaderNodes } from "../scripts/reader-body-document.ts";
import { tierOrder } from "../scripts/tiers.ts";

const rawJson = readFileSync(
  new URL("../../../.brain/data/machines.json", import.meta.url),
  "utf-8"
);

const publicRoot = new URL("../../web/public/", import.meta.url);

const exportRoot = new URL("../../web/dist/client/", import.meta.url);

const decodeCatalog = Schema.decodeUnknownSync(
  Schema.fromJsonString(MachineCatalog),
  { errors: "all", onExcessProperty: "error" }
);

const shopSlugs = new Set(shops.map((shop) => shop.slug));

it("decodes and validates .brain/data/machines.json with all 18 machines and valid cross-references", () => {
  const catalog = decodeCatalog(rawJson);

  expect(() => {
    validateMachineCatalog(catalog, shopSlugs);
  }).not.toThrow();

  expect(catalog.machines).toHaveLength(18);

  const slugs = new Set(catalog.machines.map((machine) => machine.slug));
  expect(slugs.size).toBe(18);

  const byTier = Object.fromEntries(
    tierOrder.map((tier) => [
      tier,
      catalog.machines.filter((machine) => machine.tier === tier).length,
    ])
  );

  expect(byTier).toEqual({ S: 4, A: 6, B: 5, C: 1, D: 2, F: 0 });

  for (const machine of catalog.machines) {
    for (const pair of machine.pairsWith) {
      expect(slugs.has(pair), `${machine.slug} -> ${pair}`).toBe(true);
    }

    for (const shop of machine.shops) {
      expect(shopSlugs.has(shop), `${machine.slug} -> /shops/${shop}`).toBe(
        true
      );
    }

    if (machine.sketch !== undefined) {
      expect(
        existsSync(new URL(machine.sketch.light.slice(1), publicRoot)),
        machine.sketch.light
      ).toBe(true);
      expect(
        existsSync(new URL(machine.sketch.dark.slice(1), publicRoot)),
        machine.sketch.dark
      ).toBe(true);
    }
  }
});

it("rejects duplicate slugs, invalid pairsWith, invalid shops, and mismatched sketches", () => {
  const catalog = decodeCatalog(rawJson);
  const [first] = catalog.machines;

  expect(first).toBeDefined();

  if (first !== undefined) {
    expect(() => {
      validateMachineCatalog(
        { ...catalog, machines: [...catalog.machines, first] },
        shopSlugs
      );
    }).toThrow(/Duplicate machine slug/u);

    expect(() => {
      validateMachineCatalog(
        {
          ...catalog,
          machines: [{ ...first, pairsWith: ["no-such-machine"] }],
        },
        shopSlugs
      );
    }).toThrow(/Unknown pairsWith slug/u);

    expect(() => {
      validateMachineCatalog(
        {
          ...catalog,
          machines: [{ ...first, pairsWith: [first.slug] }],
        },
        shopSlugs
      );
    }).toThrow(/Self-referencing pairsWith/u);

    expect(() => {
      validateMachineCatalog(
        {
          ...catalog,
          machines: [{ ...first, pairsWith: [], shops: ["no-such-shop"] }],
        },
        shopSlugs
      );
    }).toThrow(/Unknown shop slug/u);

    const { sketch } = first;

    if (sketch !== undefined) {
      expect(() => {
        validateMachineCatalog(
          {
            ...catalog,
            machines: [
              {
                ...first,
                sketch: {
                  ...sketch,
                  dark: "/art/machines/titan-25t-press-brake-dark.webp",
                },
              },
            ],
          },
          shopSlugs
        );
      }).toThrow(/Mismatched sketch pair/u);
    }
  }
});

it("compiles all generated machine pages into valid ReaderNodes", () => {
  const catalog = decodeCatalog(rawJson);
  const pages = machinePages(catalog, shops);

  expect(pages).toHaveLength(19);

  for (const page of pages) {
    const html = serializeHast(
      markdownHast(page.body, {
        sourcePath: page.path,
        smartPunctuation: false,
      })
    );

    expect(() =>
      compileReaderNodes(parseDocument(html).children, page.path)
    ).not.toThrow();
  }
});

it("exports /machines tier board, shortlist, and all 18 machine detail pages with backlinks", () => {
  const catalog = decodeCatalog(rawJson);
  const byPath = new Map(builtPages.map((page) => [page.path, page]));

  expect(byPath.has(machineIndexPath)).toBe(true);

  const indexHtml = readFileSync(
    new URL(exportFileFor(machineIndexPath), exportRoot),
    "utf-8"
  );

  const indexDoc = parseDocument(indexHtml);

  const tierMarks = DomUtils.getElementsByClassName(
    "tier-mark",
    indexDoc.children
  );

  const tiles = DomUtils.findAll(
    (element) =>
      element.attribs.class?.split(/\s+/u).includes("tier-tile") === true,
    indexDoc.children
  );

  expect(tierMarks.map(DomUtils.textContent)).toEqual(tierOrder);
  expect(tiles).toHaveLength(18);
  expect(indexHtml).toContain("Joel’s shortlist");

  for (const machine of catalog.machines) {
    const route = machineItemPath(machine.slug);
    const page = byPath.get(route);

    expect(page, route).toBeDefined();

    const backlinkUrls = page?.related.map((entry) => entry.url) ?? [];
    expect(backlinkUrls, route).toContain(machineIndexPath);
  }

  const haasHtml = readFileSync(
    new URL(exportFileFor("/machines/haas-super-mini-mill"), exportRoot),
    "utf-8"
  );

  expect(haasHtml).toContain("Haas Super Mini Mill");
  expect(haasHtml).toContain(
    "/art/machines/haas-super-mini-upgrade-light.webp"
  );
  expect(haasHtml).toContain("/art/machines/haas-super-mini-upgrade-dark.webp");
  expect(haasHtml).toContain('href="/machines/haas-trt100-trunnion"');
  expect(haasHtml).toContain('href="/shops/jeremy-fielding"');
});
