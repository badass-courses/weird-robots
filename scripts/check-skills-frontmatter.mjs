#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const rootDir = path.resolve(import.meta.dirname, "..");

const publicSkillsDir = path.join(rootDir, "skills");

const internalSkillsDir = path.join(rootDir, ".agents", "skills");

const mcpSkillsFile = path.join(
  rootDir,
  "apps",
  "site",
  "scripts",
  "mcp-skills.ts"
);

const routerSkillFile = path.join(
  internalSkillsDir,
  "joel-build-mode",
  "SKILL.md"
);

const principlesDir = path.join(
  internalSkillsDir,
  "joel-build-mode",
  "principles"
);

const kebabPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const publicForbiddenPattern =
  /\b(?:[a-z\d-]+\.)+(?:localhost|local|internal|lan|ts\.net)\b|~\/\.brain\b|\/(?:home|Users)\/[\w.-]+/iu;

const allowedPublicExtensions = new Set([".md", ".txt"]);

/**
 * @param {string} directory
 * @returns {string[]}
 */
const listSubdirectories = (directory) => {
  if (!existsSync(directory)) {
    return [];
  }

  const entries = readdirSync(directory, { withFileTypes: true });
  /** @type {string[]} */
  const names = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      names.push(entry.name);
    }
  }

  return names.toSorted();
};

/**
 * @param {string} directory
 * @param {string} prefix
 * @param {string[]} errors
 * @param {string} skillName
 * @returns {string[]}
 */
const listPublicSkillFiles = (directory, prefix, errors, skillName) => {
  const entries = readdirSync(directory, { withFileTypes: true }).toSorted(
    (left, right) => left.name.localeCompare(right.name)
  );

  /** @type {string[]} */
  const files = [];

  for (const entry of entries) {
    const relativePath = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

    const displayPath = `skills/${skillName}/${relativePath}`;

    if (entry.name.startsWith(".")) {
      errors.push(`${displayPath}: hidden files or directories are forbidden`);
      continue;
    }

    if (entry.isSymbolicLink()) {
      errors.push(`${displayPath}: symlinks are forbidden in public skills`);
      continue;
    }

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(
        ...listPublicSkillFiles(fullPath, relativePath, errors, skillName)
      );
      continue;
    }

    if (!entry.isFile()) {
      errors.push(`${displayPath}: expected a regular file`);
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();

    if (!allowedPublicExtensions.has(ext)) {
      errors.push(
        `${displayPath}: unsupported extension '${ext}' (only .md and .txt allowed)`
      );
      continue;
    }

    files.push(relativePath);
  }

  return files;
};

/**
 * @param {string} source
 * @param {string} relativePath
 * @returns {{ errors: string[]; fields: Map<string, string> }}
 */
const parseSingleLineFrontmatter = (source, relativePath) => {
  const normalized = source.replaceAll("\r\n", "\n");
  const lines = normalized.split("\n");

  if (lines[0] !== "---") {
    return {
      errors: [`${relativePath}: must start with YAML frontmatter '---'`],
      fields: new Map(),
    };
  }

  const closingIndex = lines.indexOf("---", 1);

  if (closingIndex === -1) {
    return {
      errors: [`${relativePath}: missing closing YAML frontmatter '---'`],
      fields: new Map(),
    };
  }

  /** @type {string[]} */
  const errors = [];
  /** @type {Map<string, string>} */
  const fields = new Map();

  for (let index = 1; index < closingIndex; index += 1) {
    const line = lines[index] ?? "";
    const lineNumber = index + 1;

    if (line.trim() === "") {
      errors.push(
        `${relativePath}:${lineNumber}: blank line not allowed in frontmatter`
      );
      continue;
    }

    if (/^\s/u.test(line)) {
      errors.push(
        `${relativePath}:${lineNumber}: multi-line or indented YAML is not allowed`
      );
      continue;
    }

    const match = /^(?<key>[a-z][a-z0-9-]*): (?<value>.+)$/u.exec(line);

    if (match?.groups === undefined) {
      errors.push(
        `${relativePath}:${lineNumber}: expected single-line 'key: value' entry`
      );
      continue;
    }

    const key = match.groups.key ?? "";
    const trimmed = (match.groups.value ?? "").trim();

    if (
      trimmed === "" ||
      trimmed === "|" ||
      trimmed === ">" ||
      trimmed === "|-" ||
      trimmed === ">-"
    ) {
      errors.push(
        `${relativePath}:${lineNumber}: '${key}' must be a non-empty single-line value`
      );
      continue;
    }

    if (fields.has(key)) {
      errors.push(
        `${relativePath}:${lineNumber}: duplicate frontmatter key '${key}'`
      );
      continue;
    }

    fields.set(key, trimmed);
  }

  return { errors, fields };
};

/**
 * @param {string} skillDir
 * @param {string} name
 * @param {string[]} errors
 * @returns {number}
 */
const validateSupportingSkillFiles = (skillDir, name, errors) => {
  const skillFiles = listPublicSkillFiles(skillDir, "", errors, name);
  let count = 0;

  for (const file of skillFiles) {
    if (file === "SKILL.md") {
      continue;
    }

    count += 1;
    const fileDisplay = `skills/${name}/${file}`;
    const fullPath = path.join(skillDir, file);
    const text = readFileSync(fullPath, "utf-8");

    if (text.trim() === "") {
      errors.push(`${fileDisplay}: supporting skill file is empty`);
    }

    const nestedForbidden = publicForbiddenPattern.exec(text);

    if (nestedForbidden !== null) {
      errors.push(
        `${fileDisplay}: forbidden private hostname/reference '${nestedForbidden[0]}' in public MCP skill`
      );
    }
  }

  return count;
};

/**
 * @param {string[]} errors
 * @returns {{ dirs: string[]; referenceCount: number }}
 */
const validatePublicSkills = (errors) => {
  const dirs = listSubdirectories(publicSkillsDir);
  let referenceCount = 0;

  if (dirs.length === 0) {
    errors.push("skills/: expected at least one public MCP skill");

    return { dirs, referenceCount };
  }

  for (const name of dirs) {
    const relativePath = `skills/${name}/SKILL.md`;
    const skillDir = path.join(publicSkillsDir, name);
    const filePath = path.join(skillDir, "SKILL.md");

    if (!existsSync(filePath)) {
      errors.push(`${relativePath}: missing SKILL.md`);
      continue;
    }

    const source = readFileSync(filePath, "utf-8");
    const parsed = parseSingleLineFrontmatter(source, relativePath);
    errors.push(...parsed.errors);

    const keys = [...parsed.fields.keys()].toSorted();

    if (keys.join(",") !== "description,name") {
      errors.push(
        `${relativePath}: public MCP skill frontmatter must contain ONLY 'name' and 'description' (found: ${keys.join(", ") || "none"})`
      );
    }

    const declaredName = parsed.fields.get("name");

    if (declaredName !== name) {
      errors.push(
        `${relativePath}: frontmatter name '${declaredName ?? ""}' must match directory '${name}'`
      );
    }

    if (!kebabPattern.test(name)) {
      errors.push(`${relativePath}: skill name '${name}' must be kebab-case`);
    }

    const forbiddenMatch = publicForbiddenPattern.exec(source);

    if (forbiddenMatch !== null) {
      errors.push(
        `${relativePath}: forbidden private hostname/reference '${forbiddenMatch[0]}' in public MCP skill`
      );
    }

    referenceCount += validateSupportingSkillFiles(skillDir, name, errors);
  }

  const mcpSource = readFileSync(mcpSkillsFile, "utf-8");

  const arrayMatch =
    /const publicSkills = \[(?<items>[\s\S]*?)\] as const;/u.exec(mcpSource);

  if (arrayMatch?.groups === undefined) {
    errors.push(
      "apps/site/scripts/mcp-skills.ts: could not locate publicSkills array"
    );

    return { dirs, referenceCount };
  }

  const itemsText = arrayMatch.groups.items ?? "";
  /** @type {string[]} */
  const registered = [];

  for (const match of itemsText.matchAll(/"(?<skill>[^"]+)"/gu)) {
    const skillName = match.groups?.skill;

    if (skillName !== undefined) {
      registered.push(skillName);
    }
  }

  const sortedRegistered = registered.toSorted();

  if (sortedRegistered.join(",") !== dirs.join(",")) {
    errors.push(
      `apps/site/scripts/mcp-skills.ts: registered skills [${sortedRegistered.join(", ")}] do not match skills/ directories [${dirs.join(", ")}]`
    );
  }

  return { dirs, referenceCount };
};

/**
 * @param {string[]} errors
 * @returns {{ dirs: string[]; explicitSkills: string[] }}
 */
const validateInternalSkills = (errors) => {
  const dirs = listSubdirectories(internalSkillsDir);

  const allowedKeys = new Set([
    "name",
    "description",
    "disable-model-invocation",
  ]);

  /** @type {string[]} */
  const explicitSkills = [];

  if (dirs.length === 0) {
    errors.push(".agents/skills/: expected at least one repo-internal skill");

    return { dirs, explicitSkills };
  }

  for (const name of dirs) {
    const relativePath = `.agents/skills/${name}/SKILL.md`;
    const filePath = path.join(internalSkillsDir, name, "SKILL.md");

    if (!existsSync(filePath)) {
      errors.push(`${relativePath}: missing SKILL.md`);
      continue;
    }

    const source = readFileSync(filePath, "utf-8");
    const parsed = parseSingleLineFrontmatter(source, relativePath);
    errors.push(...parsed.errors);

    for (const key of parsed.fields.keys()) {
      if (!allowedKeys.has(key)) {
        errors.push(`${relativePath}: unexpected frontmatter key '${key}'`);
      }
    }

    const declaredName = parsed.fields.get("name");
    const description = parsed.fields.get("description");

    if (declaredName !== name) {
      errors.push(
        `${relativePath}: frontmatter name '${declaredName ?? ""}' must match directory '${name}'`
      );
    }

    if (!kebabPattern.test(name)) {
      errors.push(`${relativePath}: skill name '${name}' must be kebab-case`);
    }

    if (description === undefined || description.length < 10) {
      errors.push(
        `${relativePath}: description must be a non-empty single-line string`
      );
    }

    const disableFlag = parsed.fields.get("disable-model-invocation");

    if (
      disableFlag !== undefined &&
      disableFlag !== "true" &&
      disableFlag !== "false"
    ) {
      errors.push(
        `${relativePath}: disable-model-invocation must be 'true' or 'false'`
      );
    }

    if (disableFlag === "true") {
      explicitSkills.push(name);

      const openaiYamlPath = path.join(
        internalSkillsDir,
        name,
        "agents",
        "openai.yaml"
      );

      const openaiRelative = `.agents/skills/${name}/agents/openai.yaml`;

      if (!existsSync(openaiYamlPath)) {
        errors.push(
          `${relativePath}: disable-model-invocation: true requires matching ${openaiRelative}`
        );
        continue;
      }

      const yamlSource = readFileSync(openaiYamlPath, "utf-8");

      if (!/^\s*allow_implicit_invocation:\s*false\s*$/mu.test(yamlSource)) {
        errors.push(
          `${openaiRelative}: must contain 'allow_implicit_invocation: false'`
        );
      }
    }
  }

  return { dirs, explicitSkills };
};

/**
 * @param {string[]} errors
 * @returns {string[]}
 */
const validateRouterPrinciples = (errors) => {
  if (!existsSync(routerSkillFile)) {
    errors.push(
      ".agents/skills/joel-build-mode/SKILL.md: router skill missing"
    );

    return [];
  }

  const routerSource = readFileSync(routerSkillFile, "utf-8");
  /** @type {Set<string>} */
  const referencedSet = new Set();

  for (const match of routerSource.matchAll(
    /\.agents\/skills\/joel-build-mode\/principles\/(?<file>[a-z0-9-]+\.md)/gu
  )) {
    const file = match.groups?.file;

    if (file !== undefined) {
      referencedSet.add(file);
    }
  }

  const referenced = [...referencedSet].toSorted();

  if (referenced.length === 0) {
    errors.push(
      ".agents/skills/joel-build-mode/SKILL.md: no principle files listed"
    );

    return [];
  }

  for (const file of referenced) {
    const fullPath = path.join(principlesDir, file);

    if (!existsSync(fullPath)) {
      errors.push(
        `.agents/skills/joel-build-mode/SKILL.md: referenced principle missing on disk: .agents/skills/joel-build-mode/principles/${file}`
      );
      continue;
    }

    if (readFileSync(fullPath, "utf-8").trim() === "") {
      errors.push(
        `.agents/skills/joel-build-mode/principles/${file}: principle file is empty`
      );
    }
  }

  if (existsSync(principlesDir)) {
    const onDisk = readdirSync(principlesDir)
      .filter((entry) => entry.endsWith(".md"))
      .toSorted();

    for (const file of onDisk) {
      if (!referencedSet.has(file)) {
        errors.push(
          `.agents/skills/joel-build-mode/principles/${file}: principle exists on disk but is not indexed in joel-build-mode/SKILL.md`
        );
      }
    }
  }

  return referenced;
};

const main = () => {
  /** @type {string[]} */
  const errors = [];

  const { dirs: publicSkills, referenceCount } = validatePublicSkills(errors);

  const { dirs: internalSkills, explicitSkills } =
    validateInternalSkills(errors);

  const principles = validateRouterPrinciples(errors);

  if (errors.length > 0) {
    for (const error of errors) {
      process.stderr.write(`FAIL ${error}\n`);
    }

    process.exit(1);
  }

  process.stdout.write(
    `OK skills frontmatter valid: ${publicSkills.length} public MCP (${publicSkills.join(", ")}) + ${referenceCount} supporting reference files, ${internalSkills.length} internal (${internalSkills.join(", ")}), ${explicitSkills.length} explicit openai.yaml guards (${explicitSkills.join(", ")}), ${principles.length} indexed principles.\n`
  );
};

main();
