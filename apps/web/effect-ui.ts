import { Schema } from "effect";
import type { Plugin } from "vite";

const entry = "src/client/effect-ui/entry.ts";

const skillsEntry = "src/client/effect-ui/skills-entry.ts";

const blueprintsEntry = "src/client/effect-ui/blueprints-entry.ts";

const manifestFile = ".vite/manifest.json";

const assetModule = "virtual:joel-build-effect-ui-assets";

const Manifest = Schema.Record(
  Schema.String,
  Schema.Struct({
    css: Schema.optionalKey(Schema.Array(Schema.String)),
    file: Schema.String,
    imports: Schema.optionalKey(Schema.Array(Schema.String)),
    isEntry: Schema.optionalKey(Schema.Boolean),
  })
);

const decodeManifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(Manifest)
);

export const manifestAssets = (
  manifest: typeof Manifest.Type,
  base: string,
  entryPath = entry
) => {
  const input = manifest[entryPath];

  if (input?.isEntry !== true) {
    throw new Error(
      `Missing Effect UI entry ${entryPath} in Vite's client manifest`
    );
  }

  const visited = new Set([entryPath]);
  const modulePreloads = new Set<string>();
  const stylesheets = new Set(input.css);

  const visit = (imports: readonly string[]) => {
    for (const key of imports) {
      if (visited.has(key)) {
        continue;
      }

      const chunk = manifest[key];

      if (chunk === undefined) {
        throw new Error(
          `Missing Effect UI chunk ${key} in Vite's client manifest`
        );
      }

      visited.add(key);
      modulePreloads.add(chunk.file);

      for (const stylesheet of chunk.css ?? []) {
        stylesheets.add(stylesheet);
      }

      visit(chunk.imports ?? []);
    }
  };

  visit(input.imports ?? []);
  const assetUrl = (file: string) => `${base}${file}`;

  return {
    entryScript: assetUrl(input.file),
    modulePreloads: [...modulePreloads].map(assetUrl),
    stylesheets: [...stylesheets].map(assetUrl),
  };
};

export const effectUiPlugin = (): Plugin => {
  let builtAssets:
    | Readonly<
        Record<
          "blueprints" | "reader" | "skills",
          ReturnType<typeof manifestAssets>
        >
      >
    | undefined;

  const resolvedAssetModule = `\0${assetModule}`;

  return {
    name: "joel-build:effect-ui",
    sharedDuringBuild: true,
    config: () => ({
      environments: {
        client: {
          build: {
            manifest: manifestFile,
            rolldownOptions: {
              input: {
                "blueprints-effect-ui": new URL(
                  blueprintsEntry,
                  import.meta.url
                ).pathname,
                "reader-effect-ui": new URL(entry, import.meta.url).pathname,
                "skills-effect-ui": new URL(skillsEntry, import.meta.url)
                  .pathname,
              },
            },
          },
        },
      },
    }),
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        if (this.environment.name !== "client") {
          return;
        }

        const manifest = bundle[manifestFile];

        if (manifest?.type !== "asset") {
          this.error("Missing Vite client manifest for Effect UI");
        }

        const graph = decodeManifest(manifest.source);

        builtAssets = {
          blueprints: manifestAssets(
            graph,
            this.environment.config.base,
            blueprintsEntry
          ),
          reader: manifestAssets(graph, this.environment.config.base),
          skills: manifestAssets(
            graph,
            this.environment.config.base,
            skillsEntry
          ),
        };

        delete bundle[".vite/manifest.json"];
      },
    },
    resolveId(id) {
      return id === assetModule ? resolvedAssetModule : undefined;
    },
    load(id) {
      if (id !== resolvedAssetModule) {
        return null;
      }

      const assets =
        this.environment.config.command === "serve"
          ? {
              blueprints: {
                entryScript: `/${blueprintsEntry}`,
                modulePreloads: [],
                stylesheets: [],
              },
              reader: {
                entryScript: `/${entry}`,
                modulePreloads: [],
                stylesheets: [],
              },
              skills: {
                entryScript: `/${skillsEntry}`,
                modulePreloads: [],
                stylesheets: [],
              },
            }
          : builtAssets;

      if (assets === undefined) {
        this.error("Build the Vite client environment before Effect UI SSR");
      }

      return `export default ${JSON.stringify(assets)}`;
    },
  };
};
