import { defineConfig, mergeConfig } from "vitest/config";

import viteConfig from "./vite.config.js";

const domTests = [
  "test/bench-notebook.test.ts",
  "test/blueprint-sim-effect-ui.test.ts",
  "test/blueprints-sim.test.ts",
  "test/external-links.test.ts",
  "test/not-found-ui.test.ts",
  "test/reader-effect-ui.test.ts",
  "test/skill-tree-effect-ui.test.ts",
  "test/theme-toggle-effect-ui.test.ts",
];

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            environment: "jsdom",
            include: domTests,
            name: "browser-dom",
          },
        },
        {
          extends: true,
          test: {
            environment: "node",
            exclude: domTests,
            include: ["test/**/*.test.ts"],
            name: "server",
          },
        },
      ],
    },
  })
);
