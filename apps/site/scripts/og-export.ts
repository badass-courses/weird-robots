// @effect-diagnostics-next-line nodeBuiltinImport:off -- Vite owns this build-time filesystem boundary.
import * as fs from "node:fs/promises";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Work in the Vite builder's resolved output directory.
import path from "node:path";

import builtFacts from "../dist/figures.json" with { type: "json" };
import builtPrints from "../dist/prints.json" with { type: "json" };
import {
  exportFileFor,
  verifySocialHead,
  verifySocialPng,
} from "./og-contract.ts";
import {
  artworkReader,
  decodeBrief,
  describePage,
  visualIndex,
} from "./visual-brief.ts";

const generated = new URL("../dist/", import.meta.url);

export const socialRoutes = Object.keys(builtFacts).toSorted();

// @effect-diagnostics-next-line asyncFunction:off -- Vite awaits this build-time filesystem check.
export const verifyOgExport = async (clientDirectory: string) => {
  const files = await fs.readdir(clientDirectory, { recursive: true });
  const html = new Set(files.filter((file) => file.endsWith(".html")));
  const expected = new Set(socialRoutes.map(exportFileFor));

  const mismatches = [...html, ...expected].filter(
    (file) => html.has(file) !== expected.has(file)
  );

  if (expected.size === 0 || mismatches.length !== 0) {
    throw new Error(
      `OG export: HTML routes do not match the static export inventory: ${mismatches.join(", ")}`
    );
  }

  const read = artworkReader(clientDirectory);
  const prints = new Map<string, unknown>(Object.entries(builtPrints));

  const entries = await Promise.all(
    // @effect-diagnostics-next-line asyncFunction:off -- Copy and validate each artifact inside the Vite Promise hook.
    socialRoutes.map(async (route) => {
      const markup = await fs.readFile(
        path.join(clientDirectory, exportFileFor(route)),
        "utf-8"
      );

      const image = verifySocialHead(route, markup);
      const file = image.pathname.slice(1);
      const target = path.join(clientDirectory, file);

      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.copyFile(new URL(file, generated), target);
      verifySocialPng(image, await fs.readFile(target));

      const page = describePage(
        route,
        decodeBrief(prints.get(route)),
        markup,
        image,
        read
      );

      await fs.writeFile(
        target.replace(/\.png$/u, ".json"),
        JSON.stringify(page)
      );

      return page;
    })
  );

  await fs.writeFile(
    path.join(clientDirectory, "visuals.json"),
    JSON.stringify(entries)
  );
  await fs.writeFile(
    path.join(clientDirectory, "visuals.md"),
    visualIndex(entries)
  );
};
