import { Schema } from "effect";

import { literal } from "./channels.ts";
import { violation } from "./content-rule-violation.ts";
import type { Shops } from "./page-schema.ts";
import { escape, initials } from "./tier-board.ts";
import { tierColors, tierOrder } from "./tiers.ts";
import type { Tier } from "./tiers.ts";
import type { SourcePage } from "./wiki.ts";

export const machineIndexPath = "/machines";

export const machineItemPath = (slug: string) => `${machineIndexPath}/${slug}`;

const Field = Schema.NonEmptyString.check(Schema.isPattern(/^[^\r\n]+$/u));

const Slug = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
);

const HttpUrl = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s]+$/u));

const SketchLightPath = Schema.String.check(
  Schema.isPattern(/^\/art\/machines\/[a-z0-9-]+-light\.webp$/u)
);

const SketchDarkPath = Schema.String.check(
  Schema.isPattern(/^\/art\/machines\/[a-z0-9-]+-dark\.webp$/u)
);

export const MachineCategory = Schema.Literals([
  "mills",
  "lasers",
  "sheet-metal",
  "turning",
  "3d-printing",
  "prep-finishing",
  "workholding-metrology",
]);

export type MachineCategoryValue = typeof MachineCategory.Type;

export const MachineTier = Schema.Literals(tierOrder);

export type MachineTierValue = typeof MachineTier.Type;

export const MachineStatus = Schema.Literals([
  "on-bench",
  "shortlist",
  "upgrade-path",
  "watchlist",
  "skip-outsource",
]);

export type MachineStatusValue = typeof MachineStatus.Type;

export const MachineSketch = Schema.Struct({
  light: SketchLightPath,
  dark: SketchDarkPath,
  alt: Field,
  caption: Field,
});

export type MachineSketchData = typeof MachineSketch.Type;

export const MachineSource = Schema.Struct({
  label: Field,
  url: HttpUrl,
});

export type MachineSourceData = typeof MachineSource.Type;

export const MachineItem = Schema.Struct({
  slug: Slug,
  name: Field,
  maker: Field,
  category: MachineCategory,
  tier: MachineTier,
  status: MachineStatus,
  price: Field,
  power: Field,
  footprint: Field,
  ventingOrAir: Field,
  summary: Field,
  whyThisTier: Field,
  upgradePath: Schema.optionalKey(Field),
  facilityCatches: Schema.Array(Field),
  pairsWith: Schema.Array(Slug),
  shops: Schema.Array(Slug),
  sources: Schema.Array(MachineSource),
  sketch: Schema.optionalKey(MachineSketch),
});

export type MachineItemData = typeof MachineItem.Type;

export const MachineCatalog = Schema.Struct({
  updated: Field,
  machines: Schema.Array(MachineItem),
});

export type MachineCatalogData = typeof MachineCatalog.Type;

const categoryOrder: readonly MachineCategoryValue[] = [
  "mills",
  "lasers",
  "sheet-metal",
  "turning",
  "3d-printing",
  "prep-finishing",
  "workholding-metrology",
];

const categoryLabels: Record<MachineCategoryValue, string> = {
  mills: "Mills",
  lasers: "Lasers",
  "sheet-metal": "Sheet metal and bending",
  turning: "Turning",
  "3d-printing": "3D printing",
  "prep-finishing": "Stock prep and finishing",
  "workholding-metrology": "Workholding and metrology",
};

const categoryAnchor = (category: MachineCategoryValue) =>
  categoryLabels[category]
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");

const statusLabels: Record<MachineStatusValue, string> = {
  "on-bench": "On bench",
  shortlist: "Shortlist",
  "upgrade-path": "Upgrade path",
  watchlist: "Watchlist",
  "skip-outsource": "Skip / outsource",
};

const shortlistStatuses = new Set<MachineStatusValue>([
  "on-bench",
  "shortlist",
  "upgrade-path",
]);

const tierIndex = (tier: Tier) => tierOrder.indexOf(tier);

export const validateMachineCatalog = (
  catalog: MachineCatalogData,
  validShopSlugs: ReadonlySet<string>
) => {
  const seen = new Set<string>();

  for (const machine of catalog.machines) {
    if (seen.has(machine.slug)) {
      throw violation(
        `Duplicate machine slug: ${machine.slug}.`,
        "Every machine in .brain/data/machines.json needs a unique kebab-case slug for its /machines/<slug> route.",
        `Rename the duplicate slug ${machine.slug} in .brain/data/machines.json.`
      );
    }

    seen.add(machine.slug);

    if (
      machine.sketch !== undefined &&
      machine.sketch.light.replace(/-light\.webp$/u, "-dark.webp") !==
        machine.sketch.dark
    ) {
      throw violation(
        `Mismatched sketch pair on ${machine.slug}.`,
        "Each machine sketch must pair a -light.webp with the matching -dark.webp.",
        `Match sketch.dark to sketch.light for ${machine.slug} in .brain/data/machines.json.`
      );
    }
  }

  for (const machine of catalog.machines) {
    for (const pair of machine.pairsWith) {
      if (!seen.has(pair)) {
        throw violation(
          `Unknown pairsWith slug "${pair}" on ${machine.slug}.`,
          "Every pairsWith entry must reference another machine slug in .brain/data/machines.json.",
          `Fix or remove "${pair}" under ${machine.slug}.pairsWith.`
        );
      }

      if (pair === machine.slug) {
        throw violation(
          `Self-referencing pairsWith slug "${pair}" on ${machine.slug}.`,
          "A machine should pair with other machines, not itself.",
          `Remove "${pair}" from ${machine.slug}.pairsWith.`
        );
      }
    }

    for (const shop of machine.shops) {
      if (!validShopSlugs.has(shop)) {
        throw violation(
          `Unknown shop slug "${shop}" on ${machine.slug}.`,
          "Every shops entry must match a slug in .brain/data/shops.json.",
          `Fix or remove "${shop}" under ${machine.slug}.shops.`
        );
      }
    }
  }
};

const tierBadge = (tier: Tier) =>
  `<span class="tier-badge" data-tier="${tier}">${tier}</span>`;

const statusBadge = (status: MachineStatusValue) =>
  `<span class="project-badge">${escape(statusLabels[status])}</span>`;

const renderSketchFigure = (sketch: MachineSketchData) =>
  `<figure class="idea-photo napkin-sketch"><picture class="ink"><source media="screen and (prefers-color-scheme: dark)" srcset="${escape(sketch.dark)}" type="image/webp"><img src="${escape(sketch.light)}" width="1536" height="1024" alt="${escape(sketch.alt)}"></picture><figcaption>${escape(sketch.caption)}</figcaption></figure>`;

const stopWords = new Set(["and", "with", "of", "the", "for"]);

const machineCode = (name: string) => {
  const words = name
    .split(/[\s/-]+/u)
    .filter((word) => word.length > 0 && !stopWords.has(word.toLowerCase()));

  const letters = words
    .flatMap((word) => /[\p{L}\p{Nd}]/u.exec(word)?.[0] ?? [])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return letters.length > 0 ? letters : initials(name);
};

const renderTile = (machine: MachineItemData) => {
  const thumb =
    machine.sketch === undefined
      ? `<span class="machine-tile-code" aria-hidden="true">${escape(machineCode(machine.name))}</span> `
      : `<span class="machine-tile-thumb"><picture class="ink"><source media="screen and (prefers-color-scheme: dark)" srcset="${escape(machine.sketch.dark)}" type="image/webp"><img src="${escape(machine.sketch.light)}" alt="" width="48" height="32" loading="lazy"></picture></span> `;

  const label = `${machine.name} · Tier ${machine.tier} · ${statusLabels[machine.status]}`;

  return `<li><a class="tier-tile machine-tile" href="${machineItemPath(machine.slug)}" title="${escape(label)}" aria-label="${escape(label)}">${thumb}<span class="machine-tile-name">${escape(machine.name)}</span></a></li>`;
};

const renderTierBoard = (machines: readonly MachineItemData[]) => {
  const rows = tierOrder.map((tier) => {
    const members = machines.filter((machine) => machine.tier === tier);
    const tiles = members.map(renderTile).join("");

    return `<div class="tier-row"><strong class="tier-mark" data-tier="${tier}">${tier}</strong>${tiles === "" ? '<div class="tier-tiles"><span class="tier-empty">No placements</span></div>' : `<ul class="tier-tiles">${tiles}</ul>`}</div>`;
  });

  return `<div class="tier-board machine-tier-board" role="group" aria-label="Machine tier list">${rows.join("")}</div>`;
};

const shortlistTable = (machines: readonly MachineItemData[]) => {
  const picked = machines
    .filter((machine) => shortlistStatuses.has(machine.status))
    .toSorted((left, right) => tierIndex(left.tier) - tierIndex(right.tier));

  const rows = picked.map(
    (machine) =>
      `| [${literal(machine.name)}](${machineItemPath(machine.slug)}) | ${tierBadge(machine.tier)} | ${literal(statusLabels[machine.status])} | ${literal(machine.price)} | ${literal(machine.power)} | ${literal(machine.summary)} |`
  );

  return [
    "| Machine | Tier | Status | Est. budget | Power | One-line take |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
};

const categoryTable = (machines: readonly MachineItemData[]) => {
  const ordered = machines.toSorted(
    (left, right) => tierIndex(left.tier) - tierIndex(right.tier)
  );

  const rows = ordered.map(
    (machine) =>
      `| [${literal(machine.name)}](${machineItemPath(machine.slug)}) | ${tierBadge(machine.tier)} | ${literal(statusLabels[machine.status])} | ${literal(machine.price)} | ${literal(machine.summary)} |`
  );

  return [
    "| Machine | Tier | Status | Est. budget | Take |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
};

const rubricSection = [
  "## How the tiers work",
  "This board ranks shop machines for building robots in a small garage or studio bay, weighing real part accuracy, repeat setups, facility friction, and whether outsourcing beats owning the machine.",
  [
    "- **S:** Core workhorse or highest-leverage companion. Earns its floor space and power drop from week one.",
    "- **A:** Strong companion machine, fixture/finishing layer, or clean bolt-on upgrade path once the core mill is running.",
    "- **B:** Credible alternative or specialty capability worth watching when shop space, power, or part mix shifts.",
    "- **C:** Workable on a tight ceiling, but compromised next to a real enclosed VMC.",
    "- **D:** Wrong tool for precision robotics or a facility Pandora's Box — outsource flat blanks instead.",
    "- **F:** Hard avoid for a small robotics shop.",
  ].join("\n"),
].join("\n\n");

const machineIndexPage = (catalog: MachineCatalogData): SourcePage => {
  const shortlistCount = catalog.machines.filter((machine) =>
    shortlistStatuses.has(machine.status)
  ).length;

  const categorySections = categoryOrder.flatMap((category) => {
    const items = catalog.machines.filter(
      (machine) => machine.category === category
    );

    if (items.length === 0) {
      return [];
    }

    return [`## ${categoryLabels[category]}\n\n${categoryTable(items)}`];
  });

  const tierRows = tierOrder.map((tier) => ({
    label: tier,
    color: tierColors[tier],
    tiles: catalog.machines
      .filter((machine) => machine.tier === tier)
      .map((machine) => initials(machine.name)),
  }));

  const tierAlt = tierRows
    .map(
      (row) =>
        `Tier ${row.label} has ${row.tiles.length} ${row.tiles.length === 1 ? "machine" : "machines"}.`
    )
    .join(" ");

  const body = [
    `${catalog.machines.length} shop machines and companion tooling stacks ranked S through F for a small robotics workshop (${shortlistCount} on bench, shortlisted, or on the direct upgrade path). Open any machine for street pricing, power and venting catches, upgrade paths, and cross-links to [maker shops](/shops).`,
    renderTierBoard(catalog.machines),
    `## Joel’s shortlist\n\nEverything currently on the bench, on the active shortlist, or planned as a direct bolt-on upgrade:\n\n${shortlistTable(catalog.machines)}`,
    ...categorySections,
    rubricSection,
  ].join("\n\n");

  return {
    path: machineIndexPath,
    title: "Machines",
    body,
    preview: {
      kind: "Machines",
      detail: `${catalog.machines.length} shop machines ranked S through F with shortlist, pricing, and facility catches`,
      artAlt: tierAlt,
      tierRows,
    },
  };
};

const machineDetailPage = (
  machine: MachineItemData,
  bySlug: ReadonlyMap<string, MachineItemData>,
  shopsBySlug: ReadonlyMap<string, (typeof Shops.Type)[number]>
): SourcePage => {
  const categoryHref = `${machineIndexPath}#${categoryAnchor(machine.category)}`;

  const meta = `<p class="machine-meta"><span class="tier-badge" data-tier="${machine.tier}">Tier ${machine.tier}</span> ${statusBadge(machine.status)} <a class="project-badge machine-category-link" href="${categoryHref}">${escape(categoryLabels[machine.category])}</a></p>`;

  const blocks: string[] = [meta, literal(machine.summary)];

  if (machine.sketch !== undefined) {
    blocks.push(renderSketchFigure(machine.sketch));
  }

  blocks.push(`## Why this tier\n\n${literal(machine.whyThisTier)}`);

  const specsTable = [
    "| Spec | Detail |",
    "| --- | --- |",
    `| Maker | ${literal(machine.maker)} |`,
    `| Tier | ${tierBadge(machine.tier)} |`,
    `| Status | ${literal(statusLabels[machine.status])} |`,
    `| Street price | ${literal(machine.price)} |`,
    `| Footprint and weight | ${literal(machine.footprint)} |`,
    `| Power | ${literal(machine.power)} |`,
    `| Air and venting | ${literal(machine.ventingOrAir)} |`,
  ].join("\n");

  blocks.push(`## Specs and facility requirements\n\n${specsTable}`);

  if (machine.upgradePath !== undefined) {
    blocks.push(`## Upgrade path\n\n${literal(machine.upgradePath)}`);
  }

  if (machine.facilityCatches.length > 0) {
    const catches = machine.facilityCatches
      .map((entry) => `- ${literal(entry)}`)
      .join("\n");

    blocks.push(`## Hidden catches\n\n${catches}`);
  }

  if (machine.pairsWith.length > 0) {
    const pairs = machine.pairsWith.map((slug) => {
      const target = bySlug.get(slug);

      return target === undefined
        ? `- [${literal(slug)}](${machineItemPath(slug)})`
        : `- [${literal(target.name)}](${machineItemPath(slug)}) (${target.tier}) — ${literal(target.summary)}`;
    });

    blocks.push(`## Pairs with\n\n${pairs.join("\n")}`);
  }

  if (machine.shops.length > 0) {
    const shopLinks = machine.shops.map((slug) => {
      const shop = shopsBySlug.get(slug);

      return shop === undefined
        ? `- [${literal(slug)}](/shops/${slug})`
        : `- [${literal(shop.name)}](/shops/${slug}) — ${literal(shop.machines)}`;
    });

    blocks.push(`## Seen in shops\n\n${shopLinks.join("\n")}`);
  }

  if (machine.sources.length > 0) {
    const sourceLinks = machine.sources.map(
      ({ label, url }) => `- [${literal(label)}](${url})`
    );

    blocks.push(`## Primary sources\n\n${sourceLinks.join("\n")}`);
  }

  blocks.push(`[Back to all shop machines](${machineIndexPath})`);

  const basePreview = {
    kind: `Tier ${machine.tier} · ${categoryLabels[machine.category]}`,
    detail: machine.summary,
  };

  const preview =
    machine.sketch === undefined
      ? basePreview
      : {
          ...basePreview,
          art: machine.sketch.light,
          artAlt: machine.sketch.alt,
        };

  return {
    path: machineItemPath(machine.slug),
    title: machine.name,
    body: blocks.join("\n\n"),
    preview,
  };
};

export const machinePages = (
  catalog: MachineCatalogData,
  shops: typeof Shops.Type
): readonly SourcePage[] => {
  const shopsBySlug = new Map(shops.map((shop) => [shop.slug, shop]));
  validateMachineCatalog(catalog, new Set(shopsBySlug.keys()));

  const bySlug = new Map(
    catalog.machines.map((machine) => [machine.slug, machine])
  );

  return [
    machineIndexPage(catalog),
    ...catalog.machines.map((machine) =>
      machineDetailPage(machine, bySlug, shopsBySlug)
    ),
  ];
};
