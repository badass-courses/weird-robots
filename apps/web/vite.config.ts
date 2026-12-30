// @effect-diagnostics-next-line nodeBuiltinImport:off -- Resolve the client output directory for the Vite build hook.
import path from "node:path";

import { agentSkillsIndexJson, mcpSkills } from "@rat-stack/site/agent-skills";
import pages from "@rat-stack/site/content" with { type: "json" };
import markdown from "@rat-stack/site/markdown" with { type: "json" };
import { verifyOgExport } from "@rat-stack/site/og-export";
import redirects from "@rat-stack/site/redirects" with { type: "json" };
import { defineConfig } from "vite";

import { siteName, socialOrigin } from "../site/src/social.js";
import { effectUiPlugin } from "./effect-ui.js";
import { prerender } from "./prerender.js";
import { readerDev } from "./reader-dev.js";

export default defineConfig({
  appType: "custom",
  builder: {
    // @effect-diagnostics-next-line asyncFunction:off -- Vite builds its environments through native promises.
    async buildApp(builder) {
      const { client, ssr } = builder.environments;

      if (client === undefined || ssr === undefined) {
        throw new Error("Expected client and Worker build environments");
      }

      await builder.build(client);
      await builder.build(ssr);
    },
  },
  environments: {
    client: { build: { outDir: "dist/client" } },
    ssr: {
      build: {
        ssr: true,
        outDir: "dist/server",
        copyPublicDir: false,
        rolldownOptions: {
          input: "./src/entry.server.ts",
          external: ["cloudflare:workers"],
        },
      },
    },
  },
  plugins: [
    effectUiPlugin(),
    readerDev(),
    prerender(pages.map((page) => page.path)),
    {
      name: "joel-build:discovery-files",
      apply: "build",
      generateBundle() {
        if (this.environment.name !== "client") {
          return;
        }

        const rules = Object.entries(redirects).map(
          ([route, target]) => `${route} ${target} 301`
        );

        this.emitFile({
          type: "asset",
          fileName: "_redirects",
          source: `${rules.join("\n")}\n`,
        });

        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source: `Sitemap: ${socialOrigin}/sitemap.xml\n`,
        });

        const urls = pages.map((page) => new URL(page.path, socialOrigin).href);

        const unlinkedDraftLessons = new Set([
          "/projects/ratcam/build-a-bust",
          "/projects/ratcam/keep-him-himself",
          "/projects/ratcam/give-him-a-room",
        ]);

        const ratcamLessonOrder = [
          "/projects/ratcam",
          "/projects/ratcam/make-him-look-at-you",
          "/projects/ratcam/write-down-who-yours-is",
          "/projects/ratcam/draw-him-flat",
        ];

        const pageByPath = new Map(pages.map((page) => [page.path, page]));

        const ratcamLines = ratcamLessonOrder.flatMap((route) => {
          const entry = pageByPath.get(route);

          if (entry === undefined) {
            return [];
          }

          const label = entry.title.replaceAll("[", "(").replaceAll("]", ")");

          const { href } = new URL(route, socialOrigin);
          const mdHref = `${href}.md`;

          return [`- [${label}](${href}) ([markdown](${mdHref}))`];
        });

        const ratcamSection =
          ratcamLines.length === 0
            ? ""
            : `\n## Ratcam course\n\n${ratcamLines.join("\n")}\n`;

        const listedPages = pages.filter(
          (page) => !unlinkedDraftLessons.has(page.path)
        );

        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `<url><loc>${url}</loc></url>`).join("\n")}\n</urlset>\n`,
        });
        this.emitFile({
          type: "asset",
          fileName: "llms.txt",
          source: `# ${siteName}\n\n> Joel Hooks’ workshop notebook. Robots, animation and maker-video research.\n\n[Illustrations and diagrams](${socialOrigin}/visuals.md) · [Visual index (JSON)](${socialOrigin}/visuals.json)\n${ratcamSection}\n## Pages\n\n${listedPages
            .map((page) => {
              const label = page.title
                .replaceAll("[", "(")
                .replaceAll("]", ")");

              const { href } = new URL(page.path, socialOrigin);

              return `- [${label}](${href})`;
            })
            .join("\n")}\n`,
        });

        for (const [route, source] of Object.entries(markdown)) {
          this.emitFile({
            type: "asset",
            fileName: route === "/" ? "index.md" : `${route.slice(1)}.md`,
            source,
          });
        }

        this.emitFile({
          type: "asset",
          fileName: ".well-known/agent-skills/index.json",
          source: agentSkillsIndexJson(),
        });

        for (const skill of mcpSkills) {
          for (const [relativePath, content] of Object.entries(skill.files)) {
            this.emitFile({
              type: "asset",
              fileName: `.well-known/agent-skills/${skill.name}/${relativePath}`,
              source: content,
            });
          }
        }
      },
    },
    {
      name: "joel-build:og-export",
      apply: "build",
      buildApp: {
        order: "post",
        handler(builder) {
          const { client } = builder.environments;

          if (client === undefined) {
            throw new Error("OG export requires the Vite client build");
          }

          return verifyOgExport(
            path.resolve(client.config.root, client.config.build.outDir)
          );
        },
      },
      generateBundle(_options, bundle) {
        if (this.environment.name !== "ssr") {
          return;
        }

        const modules = [...this.getModuleIds()];

        const buildOnly = modules.filter((id) =>
          /(?:sharp|resvg-js|og-(?:image|layout|direction|contract|export)\.ts|social-preview\.ts)/u.test(
            id
          )
        );

        if (modules.length === 0 || buildOnly.length > 0) {
          throw new Error(
            `Worker startup graph: expected modules and no OG build tools; found ${buildOnly.join(", ")}`
          );
        }

        const chunks = Object.values(bundle).flatMap((asset) =>
          asset.type === "chunk" ? [asset] : []
        );

        const bytes = chunks.reduce(
          (sum, chunk) => sum + Buffer.byteLength(chunk.code),
          0
        );

        this.info(
          `Worker startup report: ${modules.length} modules, ${chunks.length} chunks, ${bytes} JS bytes; no OG build tools`
        );
      },
    },
  ],
});
