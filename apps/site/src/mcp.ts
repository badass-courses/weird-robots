import { toMcp } from "@rat-stack/capability/to-mcp";
import { Effect, Layer, Scheduler } from "effect";
import * as McpProtocol from "effect/ai/McpProtocol";
import * as McpServer from "effect/ai/McpServer";
import * as HttpRouter from "effect/http/HttpRouter";

import { mcpSkills } from "./agent-skills.ts";
import { socialOrigin } from "./social.ts";
import { wikiReadCapabilities } from "./wiki-tools.ts";

export const mcpPath = "/mcp";

const registrations = Layer.merge(
  toMcp(Object.values(wikiReadCapabilities)),
  Layer.effectDiscard(
    Effect.forEach(
      mcpSkills,
      ({ files, name }) => {
        const skillMd = files["SKILL.md"];

        if (skillMd === undefined) {
          return Effect.die(`Missing SKILL.md for skill ${name}`);
        }

        return McpServer.registerSkill({
          uri: `skill://joel-build/${name}/SKILL.md`,
          files: { ...files, "SKILL.md": skillMd },
        });
      },
      { discard: true }
    )
  )
);

const routes = McpServer.layerHttp({
  name: "build.joel/wiki",
  version: "0.1.0",
  description:
    "Read the Weird Robots maker research, build curriculum, video evidence, and playbook.",
  websiteUrl: `${socialOrigin}/`,
  path: mcpPath,
  allowedOrigins: [socialOrigin],
  allowSubscriptions: false,
  protocols: [
    McpProtocol.v2026_07_28,
    McpProtocol.v2025_11_25,
    McpProtocol.v2025_06_18,
    McpProtocol.v2025_03_26,
    McpProtocol.v2024_11_05,
  ],
  registrations,
});

const scheduler = Layer.succeed(
  Scheduler.Scheduler,
  new Scheduler.MixedScheduler("sync")
);

export const serveMcp = HttpRouter.toWebHandler(
  routes.pipe(Layer.provideMerge(scheduler)),
  { disableLogger: true }
).handler;
