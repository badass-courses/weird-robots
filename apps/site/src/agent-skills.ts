import { Schema } from "effect";

import skillsJson from "../dist/mcp-skills.json" with { type: "json" };

export const McpSkillSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.NonEmptyString,
  digest: Schema.NonEmptyString,
  files: Schema.Record(Schema.String, Schema.String),
  fileDigests: Schema.Record(Schema.String, Schema.String),
});

export const McpSkillsSchema = Schema.Array(McpSkillSchema);

export type McpSkill = typeof McpSkillSchema.Type;

export const mcpSkills = Schema.decodeSync(McpSkillsSchema)(skillsJson);

export const agentSkillsPrefix = "/.well-known/agent-skills/";

export const agentSkillsIndexPath = `${agentSkillsPrefix}index.json`;

export const agentSkillPath = (name: string) =>
  `${agentSkillsPrefix}${name}/SKILL.md` as const;

export const agentSkillsIndex = () => ({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: mcpSkills.map(({ description, digest, name }) => ({
    name,
    type: "skill-md" as const,
    description,
    url: agentSkillPath(name),
    digest,
  })),
});

export const agentSkillsIndexJson = () =>
  `${JSON.stringify(agentSkillsIndex(), null, 2)}\n`;

export const serveAgentSkill = (
  request: Request,
  pathname: string
): Response | null => {
  if (!pathname.startsWith(agentSkillsPrefix)) {
    return null;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  if (pathname === agentSkillsIndexPath) {
    return new Response(agentSkillsIndexJson(), {
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const remainder = pathname.slice(agentSkillsPrefix.length);
  const slashIndex = remainder.indexOf("/");

  if (slashIndex <= 0) {
    return new Response("Not found.\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const name = remainder.slice(0, slashIndex);
  const relativePath = remainder.slice(slashIndex + 1);
  const skill = mcpSkills.find((entry) => entry.name === name);

  const content =
    skill === undefined || !Object.hasOwn(skill.files, relativePath)
      ? undefined
      : skill.files[relativePath];

  if (content === undefined) {
    return new Response("Not found.\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(content, {
    headers: {
      "Content-Type": relativePath.endsWith(".md")
        ? "text/markdown; charset=utf-8"
        : "text/plain; charset=utf-8",
    },
  });
};
