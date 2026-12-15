// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read canonical JSON fixture in a synchronous unit test.
import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { Schema } from "effect";
import { parseDocument } from "htmlparser2";

import builtPages from "../dist/pages.json" with { type: "json" };
import {
  amazonUrl,
  BenchGearCatalog,
  gearIndexPath,
  gearItemPath,
  gearPages,
  validateGearCatalog,
} from "../scripts/gear.ts";
import { markdownHast, serializeHast } from "../scripts/markdown-html.ts";
import { compileReaderNodes } from "../scripts/reader-body-document.ts";

const rawJson = readFileSync(
  new URL("../../../.brain/data/bench-gear.json", import.meta.url),
  "utf-8"
);

const decodeCatalog = Schema.decodeUnknownSync(
  Schema.fromJsonString(BenchGearCatalog),
  { errors: "all", onExcessProperty: "error" }
);

it("decodes and validates .brain/data/bench-gear.json with 35 verified ASINs and 6 pending items", () => {
  const catalog = decodeCatalog(rawJson);

  expect(() => {
    validateGearCatalog(catalog);
  }).not.toThrow();

  expect(catalog.affiliateTag).toBe("");
  expect(catalog.items).toHaveLength(41);

  const verified = catalog.items.filter((item) => item.status === "verified");
  const pending = catalog.items.filter((item) => item.status === "pending");

  expect(verified).toHaveLength(35);
  expect(pending).toHaveLength(6);

  const slugs = new Set(catalog.items.map((item) => item.slug));

  expect(slugs.size).toBe(41);
  expect(catalog.items.every((item) => item.photo === null)).toBe(true);
  expect(verified.every((item) => item.asin !== null)).toBe(true);
  expect(pending.every((item) => item.asin === null)).toBe(true);

  const dt20 = catalog.items.find(
    (item) => item.slug === "surebonder-dt-20-glue-sticks"
  );

  expect(dt20).toMatchObject({ asin: "B0000BYD50", qty: 2 });

  const keencut = catalog.items.find(
    (item) => item.slug === "keencut-24-safety-rule"
  );

  expect(keencut).toMatchObject({
    asin: "B004D052HO",
    fallbackAsin: "B089NZ1GQQ",
    avoidAsin: "B0DXKGNKCF",
  });

  const alvin = catalog.items.find(
    (item) => item.slug === "alvin-3mm-cutting-mat"
  );

  expect(alvin).toMatchObject({
    asin: "B007VTP9TK",
    altAsin: "B0006SJB10",
  });

  expect(
    catalog.items.find((item) => item.slug === "surebonder-l-270")?.asin
  ).toBe("B00178OQZE");
  expect(
    catalog.items.find((item) => item.slug === "surebonder-pro2-220")?.asin
  ).toBe("B008CDS324");
});

it("builds clean Amazon URLs without tags when affiliateTag is empty and appends ?tag= when set", () => {
  expect(amazonUrl("B00178OQZE", "")).toBe(
    "https://www.amazon.com/dp/B00178OQZE"
  );
  expect(amazonUrl("B00178OQZE", "   ")).toBe(
    "https://www.amazon.com/dp/B00178OQZE"
  );
  expect(amazonUrl("B00178OQZE", "demo-20")).toBe(
    "https://www.amazon.com/dp/B00178OQZE?tag=demo-20"
  );

  const catalog = decodeCatalog(rawJson);
  const plainPages = gearPages(catalog);
  const plainIndex = plainPages.find((page) => page.path === gearIndexPath);

  const plainGlue = plainPages.find(
    (page) => page.path === gearItemPath("surebonder-l-270")
  );

  expect(plainIndex?.body).not.toContain("?tag=");
  expect(plainIndex?.body).not.toContain("gear-disclosure");
  expect(plainGlue?.body).toContain("https://www.amazon.com/dp/B00178OQZE");
  expect(plainGlue?.body).not.toContain("?tag=");
  expect(plainGlue?.body).not.toContain("gear-disclosure");

  const taggedPages = gearPages({ ...catalog, affiliateTag: "demo-20" });
  const taggedIndex = taggedPages.find((page) => page.path === gearIndexPath);

  const taggedGlue = taggedPages.find(
    (page) => page.path === gearItemPath("surebonder-l-270")
  );

  const taggedPending = taggedPages.find(
    (page) => page.path === gearItemPath("bamboo-skewers-3mm")
  );

  expect(taggedIndex?.body).toContain(
    "https://www.amazon.com/dp/B00178OQZE?tag=demo-20"
  );
  expect(taggedIndex?.body).toContain("gear-disclosure");
  expect(taggedIndex?.body).toContain(catalog.affiliateDisclosure);
  expect(taggedGlue?.body).toContain(
    "https://www.amazon.com/dp/B00178OQZE?tag=demo-20"
  );
  expect(taggedGlue?.body).toContain("gear-disclosure");
  expect(taggedPending?.body).not.toContain("?tag=");
  expect(taggedPending?.body).not.toContain("gear-disclosure");
});

it("renders local bench photos when provided, omits placeholders when null, and rejects scraped Amazon image URLs", () => {
  const catalog = decodeCatalog(rawJson);
  const plainPages = gearPages(catalog);
  const plainIndex = plainPages.find((page) => page.path === gearIndexPath);

  const plainGlue = plainPages.find(
    (page) => page.path === gearItemPath("surebonder-l-270")
  );

  expect(plainIndex?.body).toContain(
    "Real bench photos will be added as gear lands on the mat."
  );
  expect(plainIndex?.body).not.toContain("<figure");
  expect(plainIndex?.body).not.toContain("<img");
  expect(plainGlue?.body).not.toContain("<figure");
  expect(plainGlue?.body).not.toContain("<img");

  const withPhoto = {
    ...catalog,
    items: catalog.items.map((item) =>
      item.slug === "surebonder-l-270"
        ? {
            ...item,
            photo: {
              src: "/gear/surebonder-l-270.webp",
              alt: "Surebonder L-270 low-temp glue gun on the bench mat",
              caption: "Surebonder L-270 resting on the ALVIN mat.",
            },
          }
        : item
    ),
  };

  const photoPages = gearPages(withPhoto);
  const photoIndex = photoPages.find((page) => page.path === gearIndexPath);

  const photoGlue = photoPages.find(
    (page) => page.path === gearItemPath("surebonder-l-270")
  );

  expect(photoIndex?.body).toContain(
    '<figure class="gear-thumb"><img src="/gear/surebonder-l-270.webp" alt="Surebonder L-270 low-temp glue gun on the bench mat" loading="lazy"></figure>'
  );
  expect(photoGlue?.body).toContain(
    '<figure class="idea-photo gear-photo"><img src="/gear/surebonder-l-270.webp" alt="Surebonder L-270 low-temp glue gun on the bench mat" loading="lazy"><figcaption>Surebonder L-270 resting on the ALVIN mat.</figcaption></figure>'
  );

  for (const page of [photoIndex, photoGlue]) {
    expect(page).toBeDefined();

    if (page !== undefined) {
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
  }

  expect(() =>
    Schema.decodeUnknownSync(BenchGearCatalog)({
      ...catalog,
      items: catalog.items.map((item) =>
        item.slug === "surebonder-l-270"
          ? {
              ...item,
              photo: {
                src: "https://m.media-amazon.com/images/I/scraped.jpg",
                alt: "Scraped listing photo",
              },
            }
          : item
      ),
    })
  ).toThrow();
});

it("rejects duplicate slugs and mismatched status/ASIN entries", () => {
  const catalog = decodeCatalog(rawJson);
  const [first] = catalog.items;

  expect(first).toBeDefined();

  if (first !== undefined) {
    expect(() => {
      validateGearCatalog({
        ...catalog,
        items: [...catalog.items, first],
      });
    }).toThrow(/Duplicate gear slug/u);

    expect(() => {
      validateGearCatalog({
        ...catalog,
        items: [{ ...first, asin: null }],
      });
    }).toThrow(/missing an ASIN/u);

    expect(() => {
      validateGearCatalog({
        ...catalog,
        items: [{ ...first, status: "pending" }],
      });
    }).toThrow(/must not carry an ASIN/u);
  }
});

it("compiles /gear and all 41 /gear/<slug> pages into pages.json with Roam backlinks", () => {
  const byPath = new Map(builtPages.map((page) => [page.path, page]));

  expect(byPath.has(gearIndexPath)).toBe(true);

  const catalog = decodeCatalog(rawJson);

  for (const item of catalog.items) {
    const page = byPath.get(gearItemPath(item.slug));

    expect(page, item.slug).toBeDefined();
    expect(page?.social.description, item.slug).toMatch(/^Gear:/u);

    const backlinkUrls = page?.related.map((entry) => entry.url) ?? [];

    expect(backlinkUrls, item.slug).toContain(gearIndexPath);
    expect(backlinkUrls, item.slug).toContain("/projects/eyeball/bench-kit");
  }

  const ruleBacklinks =
    byPath
      .get(gearItemPath("mitutoyo-150mm-rule"))
      ?.related.map((entry) => entry.url) ?? [];

  expect(ruleBacklinks).toContain("/projects/eyeball/four-bar-linkage");
  expect(ruleBacklinks).toContain("/projects/eyeball/hand-driven-eye");
  expect(ruleBacklinks).toContain("/projects/eyeball/blinking-lid");

  const glueBacklinks =
    byPath
      .get(gearItemPath("surebonder-l-270"))
      ?.related.map((entry) => entry.url) ?? [];

  expect(glueBacklinks).toContain("/projects/eyeball/hand-driven-eye");
  expect(glueBacklinks).toContain("/projects/eyeball/blinking-lid");
});
