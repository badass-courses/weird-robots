import { literal } from "./channels.ts";
import { violation } from "./content-rule-violation.ts";
import type { Shops } from "./page-schema.ts";
import type { SourcePage } from "./wiki.ts";

const marker = "<!-- shops-table -->";

export const renderShopIndex = (
  pages: readonly SourcePage[],
  shops: typeof Shops.Type
) => {
  const index = pages.find(({ path }) => path === "/shops");

  const inventories = new Set(
    pages.flatMap(({ path }) => (path.startsWith("/shops/") ? [path] : []))
  );

  if (
    index === undefined ||
    !index.body.includes(marker) ||
    inventories.size !== shops.length ||
    !shops.every(({ slug }) => inventories.delete(`/shops/${slug}`))
  ) {
    throw violation(
      "The shop index and inventories disagree.",
      "Each shop needs one row linking to its inventory.",
      "Keep the table marker in shops.svx and match shops.json slugs to the files in wiki/shops/."
    );
  }

  const table = [
    "| Shop | Space | Machines and tools | Watch the build |",
    "| --- | --- | --- | --- |",
    ...shops.map(
      ({ slug, name, space, machines, example, source }) =>
        `| [${literal(name)}](/shops/${slug}) | ${literal(space)} | ${literal(machines)} | [${literal(example)}](${source}) |`
    ),
  ].join("\n");

  return pages.map((page) =>
    page === index
      ? { ...page, body: page.body.replace(marker, () => table) }
      : page
  );
};
