import { fileURLToPath } from "node:url";

import { Effect, FileSystem, Path } from "effect";

import { violation } from "./content-rule-violation.ts";

const publicSkills = [
  "eyeball-build",
  "joel-build-mentor",
  "pattern-language",
  "research-a-build-video",
  "suggest-a-video",
] as const;

const publicForbiddenPattern =
  /\b(?:[a-z\d-]+\.)+(?:localhost|local|internal|lan|ts\.net)\b|~\/\.brain\b|\/(?:home|Users)\/[\w.-]+/iu;

const allowedExtensions = new Set([".md", ".txt"]);

const sha256Hex = (text: string) =>
  Effect.tryPromise(() =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  ).pipe(Effect.map((hash) => Buffer.from(hash).toString("hex")));

const parseFrontmatter = (source: string, skillName: string) => {
  const normalized = source.replaceAll("\r\n", "\n");
  const lines = normalized.split("\n");

  if (lines[0] !== "---") {
    return Effect.fail(
      violation(
        `skills/${skillName}/SKILL.md is missing opening YAML frontmatter.`,
        "Every public MCP skill must begin with single-line name and description frontmatter.",
        `Add a '---' frontmatter block to skills/${skillName}/SKILL.md.`
      )
    );
  }

  const closingIndex = lines.indexOf("---", 1);

  if (closingIndex === -1) {
    return Effect.fail(
      violation(
        `skills/${skillName}/SKILL.md is missing closing YAML frontmatter.`,
        "Every public MCP skill frontmatter block must close with '---'.",
        `Close the YAML frontmatter block in skills/${skillName}/SKILL.md.`
      )
    );
  }

  const fields = new Map<string, string>();

  for (let index = 1; index < closingIndex; index += 1) {
    const line = lines[index] ?? "";
    const match = /^(?<key>[a-z][a-z0-9-]*): (?<value>.+)$/u.exec(line);

    if (match?.groups === undefined) {
      return Effect.fail(
        violation(
          `skills/${skillName}/SKILL.md:${index + 1} has invalid frontmatter syntax.`,
          "Public MCP skill frontmatter only accepts single-line 'key: value' entries.",
          `Use single-line 'name' and 'description' keys in skills/${skillName}/SKILL.md.`
        )
      );
    }

    const key = match.groups.key ?? "";
    const value = (match.groups.value ?? "").trim();
    fields.set(key, value);
  }

  const name = fields.get("name");
  const description = fields.get("description");

  if (
    name !== skillName ||
    description === undefined ||
    description.length === 0 ||
    fields.size !== 2
  ) {
    return Effect.fail(
      violation(
        `skills/${skillName}/SKILL.md frontmatter must declare only matching 'name' and non-empty 'description'.`,
        "SEP-2640 and agent-skills discovery require exact name parity and a single-line description.",
        `Fix the frontmatter in skills/${skillName}/SKILL.md.`
      )
    );
  }

  return Effect.succeed({ name, description });
};

const toPosixPath = (relativePath: string) =>
  relativePath.replaceAll("\\", "/");

const isInsideDirectory = (target: string, root: string, sep: string) =>
  target === root || target.startsWith(`${root}${sep}`);

export const loadMcpSkills = Effect.gen(function* loadPublicSkillFiles() {
  const fs = yield* FileSystem.FileSystem;
  const pathService = yield* Path.Path;

  const loadSkill = (name: (typeof publicSkills)[number]) =>
    Effect.gen(function* loadOneSkill() {
      const skillDir = fileURLToPath(
        new URL(`../../../skills/${name}`, import.meta.url)
      );

      const skillRealDir = yield* fs.realPath(skillDir);
      const rawEntries = yield* fs.readDirectory(skillDir, { recursive: true });
      const entries = rawEntries.map(toPosixPath).toSorted();

      const fileEntries: (readonly [string, string])[] = [];
      const digestEntries: (readonly [string, string])[] = [];

      for (const relativePath of entries) {
        const segments = relativePath.split("/");

        if (
          segments.some(
            (segment) =>
              segment.length === 0 ||
              segment.startsWith(".") ||
              segment === ".."
          )
        ) {
          return yield* violation(
            `skills/${name}/${relativePath} is a hidden or invalid path.`,
            "Public MCP skills may not contain hidden files, dotfiles, or parent traversals.",
            `Remove skills/${name}/${relativePath}.`
          );
        }

        const fullPath = pathService.join(skillDir, relativePath);
        const realPath = yield* fs.realPath(fullPath);

        if (!isInsideDirectory(realPath, skillRealDir, pathService.sep)) {
          return yield* violation(
            `skills/${name}/${relativePath} escapes its skill directory.`,
            "Symlinks leaving a public skill directory are forbidden.",
            `Replace skills/${name}/${relativePath} with a regular file inside skills/${name}/.`
          );
        }

        const info = yield* fs.stat(fullPath);

        if (info.type === "Directory") {
          continue;
        }

        if (info.type !== "File") {
          return yield* violation(
            `skills/${name}/${relativePath} is not a regular file.`,
            "Public MCP skills may only bundle regular markdown or text files.",
            `Remove or replace skills/${name}/${relativePath}.`
          );
        }

        const ext = pathService.extname(relativePath).toLowerCase();

        if (!allowedExtensions.has(ext)) {
          return yield* violation(
            `skills/${name}/${relativePath} has unsupported extension '${ext}'.`,
            "Public MCP skills may only bundle markdown (.md) or text (.txt) files.",
            `Remove non-text file skills/${name}/${relativePath}.`
          );
        }

        const text = yield* fs.readFileString(fullPath);
        const forbidden = publicForbiddenPattern.exec(text);

        if (forbidden !== null) {
          return yield* violation(
            `skills/${name}/${relativePath} contains forbidden private reference '${forbidden[0]}'.`,
            "Public MCP skills cannot include private hostnames or local machine paths.",
            `Redact '${forbidden[0]}' from skills/${name}/${relativePath}.`
          );
        }

        const digest = yield* sha256Hex(text);
        fileEntries.push([relativePath, text]);
        digestEntries.push([relativePath, `sha256:${digest}`]);
      }

      const files = Object.fromEntries(fileEntries);
      const fileDigests = Object.fromEntries(digestEntries);
      const skillMd = files["SKILL.md"];
      const skillMdDigest = fileDigests["SKILL.md"];

      if (skillMd === undefined || skillMdDigest === undefined) {
        return yield* violation(
          `skills/${name}/SKILL.md is missing.`,
          "Every public MCP skill requires a top-level SKILL.md file.",
          `Create skills/${name}/SKILL.md.`
        );
      }

      const frontmatter = yield* parseFrontmatter(skillMd, name);

      return {
        name: frontmatter.name,
        description: frontmatter.description,
        digest: skillMdDigest,
        files,
        fileDigests,
      };
    });

  return yield* Effect.forEach(publicSkills, loadSkill, {
    concurrency: "unbounded",
  });
});
