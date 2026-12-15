import { Schema } from "effect";

import { literal } from "./channels.ts";
import { violation } from "./content-rule-violation.ts";
import type { SourcePage } from "./wiki.ts";

export const gearIndexPath = "/gear";

export const gearItemPath = (slug: string) => `${gearIndexPath}/${slug}`;

const Field = Schema.NonEmptyString.check(Schema.isPattern(/^[^\r\n]+$/u));

const Slug = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
);

const Asin = Schema.String.check(Schema.isPattern(/^[A-Z0-9]{10}$/u));

export const GearCategory = Schema.Literals([
  "tools",
  "consumables",
  "stock-hardware",
]);

export type GearCategoryValue = typeof GearCategory.Type;

export const GearStatus = Schema.Literals(["verified", "pending"]);

export type GearStatusValue = typeof GearStatus.Type;

export const GearPhoto = Schema.Struct({
  src: Schema.String.check(
    Schema.isPattern(
      /^\/gear\/[a-z0-9][a-z0-9/_-]*\.(?:webp|avif|jpg|jpeg|png)$/iu
    )
  ),
  alt: Field,
  caption: Schema.optionalKey(Field),
});

export type GearPhotoData = typeof GearPhoto.Type;

export const GearItem = Schema.Struct({
  slug: Slug,
  name: Field,
  category: GearCategory,
  status: GearStatus,
  asin: Schema.NullOr(Asin),
  altAsin: Schema.optionalKey(Asin),
  altName: Schema.optionalKey(Field),
  fallbackAsin: Schema.optionalKey(Asin),
  avoidAsin: Schema.optionalKey(Asin),
  qty: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
  role: Field,
  why: Field,
  photo: Schema.NullOr(GearPhoto),
  projects: Schema.Array(Slug),
});

export type GearItemData = typeof GearItem.Type;

export const BenchGearCatalog = Schema.Struct({
  affiliateTag: Schema.String.check(Schema.isPattern(/^(?:|[a-zA-Z0-9_-]+)$/u)),
  affiliateDisclosure: Field,
  notes: Schema.optionalKey(Field),
  items: Schema.Array(GearItem),
});

export type BenchGearData = typeof BenchGearCatalog.Type;

const categoryLabels: Record<GearCategoryValue, string> = {
  tools: "Tools",
  consumables: "Consumables",
  "stock-hardware": "Stock and hardware",
};

const statusLabels: Record<GearStatusValue, string> = {
  verified: "Verified",
  pending: "Still being picked",
};

const projectTitles = new Map([
  ["eyeball", "Animatronic eyeball"],
  ["parol6", "PAROL6"],
]);

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export const amazonUrl = (asin: string, affiliateTag: string) => {
  const tag = affiliateTag.trim();

  return tag === ""
    ? `https://www.amazon.com/dp/${asin}`
    : `https://www.amazon.com/dp/${asin}?tag=${encodeURIComponent(tag)}`;
};

export const validateGearCatalog = (catalog: BenchGearData) => {
  const seen = new Set<string>();

  for (const item of catalog.items) {
    if (seen.has(item.slug)) {
      throw violation(
        `Duplicate gear slug: ${item.slug}.`,
        "Every item in .brain/data/bench-gear.json needs a unique kebab-case slug for its /gear/<slug> route.",
        `Rename the duplicate slug ${item.slug} in .brain/data/bench-gear.json.`
      );
    }

    seen.add(item.slug);

    if (item.status === "verified" && item.asin === null) {
      throw violation(
        `Verified gear item ${item.slug} is missing an ASIN.`,
        "Verified bench gear entries must include a checked Amazon ASIN.",
        `Add a verified ASIN or mark ${item.slug} as pending.`
      );
    }

    if (item.status === "pending" && item.asin !== null) {
      throw violation(
        `Pending gear item ${item.slug} must not carry an ASIN.`,
        "Pending items stay unlinked until their exact listing is checked.",
        `Set asin to null or mark ${item.slug} as verified.`
      );
    }
  }
};

const renderThumb = (photo: GearPhotoData) =>
  `<figure class="gear-thumb"><img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.alt)}" loading="lazy"></figure>`;

const renderItemPhoto = (photo: GearPhotoData) => {
  const caption =
    photo.caption === undefined
      ? ""
      : `<figcaption>${escapeHtml(photo.caption)}</figcaption>`;

  return `<figure class="idea-photo gear-photo"><img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.alt)}" loading="lazy">${caption}</figure>`;
};

const formatProjectLink = (slug: string) =>
  `[${literal(projectTitles.get(slug) ?? slug)}](/projects/${slug})`;

const verifiedTable = (
  items: readonly GearItemData[],
  affiliateTag: string
) => {
  const rows = items.map((item) => {
    const thumb = item.photo === null ? "" : `${renderThumb(item.photo)} `;
    const qtySuffix = (item.qty ?? 1) > 1 ? ` (qty ${item.qty})` : "";
    const itemLink = `${thumb}[${literal(item.name)}](${gearItemPath(item.slug)})${qtySuffix}`;

    const amazonCell =
      item.asin === null
        ? "Pending"
        : `[Amazon (\`${item.asin}\`)](${amazonUrl(item.asin, affiliateTag)})`;

    return `| ${itemLink} | ${amazonCell} | ${literal(item.role)} |`;
  });

  return [
    "| Item | Link | What it's for |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");
};

const pendingList = (items: readonly GearItemData[]) =>
  items
    .map((item) => {
      const thumb = item.photo === null ? "" : `${renderThumb(item.photo)} `;

      return `- ${thumb}[${literal(item.name)}](${gearItemPath(item.slug)}) — ${literal(item.role)}`;
    })
    .join("\n");

const gearIndexPage = (catalog: BenchGearData): SourcePage => {
  const verified = catalog.items.filter((item) => item.status === "verified");
  const pending = catalog.items.filter((item) => item.status === "pending");

  const tools = verified.filter((item) => item.category === "tools");

  const consumables = verified.filter(
    (item) => item.category === "consumables"
  );

  const stockHardware = verified.filter(
    (item) => item.category === "stock-hardware"
  );

  const hasUnphotographed = catalog.items.some((item) => item.photo === null);
  const showDisclosure = catalog.affiliateTag.trim() !== "";

  const sections: string[] = [
    `${catalog.items.length} checked bench items (${verified.length} verified, ${pending.length} still being picked) across tools, consumables, and stock. Open any item to see why it earned a spot on the mat and which build sessions use it.`,
  ];

  if (hasUnphotographed) {
    sections.push("Real bench photos will be added as gear lands on the mat.");
  }

  if (showDisclosure) {
    sections.push(
      `<p class="gear-disclosure">${escapeHtml(catalog.affiliateDisclosure)}</p>`
    );
  }

  sections.push(
    `## Tools (${tools.length})\n\n${verifiedTable(tools, catalog.affiliateTag)}`,
    `## Consumables (${consumables.length})\n\n${verifiedTable(consumables, catalog.affiliateTag)}`,
    `## Stock and hardware (${stockHardware.length})\n\n${verifiedTable(stockHardware, catalog.affiliateTag)}`
  );

  if (pending.length > 0) {
    sections.push(
      `## Still being picked (${pending.length})\n\nThese small consumables and extra punch sizes stay unlinked until their exact bench listings are verified:\n\n${pendingList(pending)}`
    );
  }

  return {
    path: gearIndexPath,
    title: "Bench gear",
    body: sections.join("\n\n"),
  };
};

const gearDetailPage = (
  item: GearItemData,
  catalog: BenchGearData
): SourcePage => {
  const qty = item.qty ?? 1;

  const qtyBadge =
    qty > 1 ? ` <span class="project-badge">Qty ${qty}</span>` : "";

  const blocks: string[] = [
    `<p class="gear-meta"><span class="project-badge">${escapeHtml(categoryLabels[item.category])}</span> <span class="project-badge">${escapeHtml(statusLabels[item.status])}</span>${qtyBadge}</p>`,
  ];

  if (item.photo !== null) {
    blocks.push(renderItemPhoto(item.photo));
  }

  blocks.push(
    `## What it's for\n\n${literal(item.role)}`,
    `## Why this one\n\n${literal(item.why)}`
  );

  const specLines: string[] = [];

  if (item.status === "verified" && item.asin !== null) {
    specLines.push(
      `- **Amazon:** [\`${item.asin}\`](${amazonUrl(item.asin, catalog.affiliateTag)})`
    );

    if (qty > 1) {
      specLines.push(`- **Bench quantity:** ${qty}`);
    }

    if (item.altAsin !== undefined) {
      const altUrl = amazonUrl(item.altAsin, catalog.affiliateTag);

      const altLabel =
        item.altName === undefined
          ? `[\`${item.altAsin}\`](${altUrl})`
          : `${literal(item.altName)} ([\`${item.altAsin}\`](${altUrl}))`;

      specLines.push(`- **Preferred alternative:** ${altLabel}`);
    }

    if (item.fallbackAsin !== undefined) {
      specLines.push(
        `- **Fallback listing:** [\`${item.fallbackAsin}\`](${amazonUrl(item.fallbackAsin, catalog.affiliateTag)})`
      );
    }

    if (item.avoidAsin !== undefined) {
      specLines.push(`- **Avoid:** \`${item.avoidAsin}\``);
    }
  } else {
    specLines.push(
      "Still being picked — unlinked pending exact bench verification."
    );
  }

  const buySection = [
    "## Buy / spec details",
    "",
    specLines.join("\n"),
    ...(item.status === "verified" && catalog.affiliateTag.trim() !== ""
      ? [
          "",
          `<p class="gear-disclosure">${escapeHtml(catalog.affiliateDisclosure)}</p>`,
        ]
      : []),
  ].join("\n");

  blocks.push(buySection);

  const usedInLines = [
    ...item.projects.map((project) => `- ${formatProjectLink(project)}`),
    `- [All bench gear](${gearIndexPath})`,
  ];

  blocks.push(`## Used in\n\n${usedInLines.join("\n")}`);

  return {
    path: gearItemPath(item.slug),
    title: item.name,
    body: blocks.join("\n\n"),
  };
};

export const gearPages = (catalog: BenchGearData): readonly SourcePage[] => {
  validateGearCatalog(catalog);

  return [
    gearIndexPage(catalog),
    ...catalog.items.map((item) => gearDetailPage(item, catalog)),
  ];
};
