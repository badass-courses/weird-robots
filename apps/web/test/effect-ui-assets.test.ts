import { expect, it } from "@effect/vitest";

import { manifestAssets } from "../effect-ui.js";

const entry = "src/client/effect-ui/entry.ts";

it("uses only static Vite imports and preserves first-seen stylesheets", () => {
  const manifest = {
    [entry]: {
      file: "assets/reader.js",
      css: ["assets/main.css"],
      imports: ["_shared.js"],
      dynamicImports: ["_deferred.js"],
      isEntry: true,
    },
    "_shared.js": {
      file: "assets/shared.js",
      imports: ["_leaf.js"],
      css: ["assets/main.css", "assets/shared.css"],
    },
    "_leaf.js": { file: "assets/leaf.js" },
    "_deferred.js": { file: "assets/deferred.js" },
  };

  expect(manifestAssets(manifest, "/preview/")).toEqual({
    entryScript: "/preview/assets/reader.js",
    modulePreloads: ["/preview/assets/shared.js", "/preview/assets/leaf.js"],
    stylesheets: ["/preview/assets/main.css", "/preview/assets/shared.css"],
  });
});

it("refuses missing client entries and missing static imports", () => {
  expect(() => manifestAssets({}, "/")).toThrow("Missing Effect UI entry");
  expect(() =>
    manifestAssets(
      {
        [entry]: {
          isEntry: true,
          file: "assets/reader.js",
          imports: ["_missing.js"],
        },
      },
      "/"
    )
  ).toThrow("Missing Effect UI chunk");
});
