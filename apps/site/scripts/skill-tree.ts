import { unlocksOf, validateSkillTree } from "../src/skill-tree.ts";
import type { SkillStatusValue, SkillTreeData } from "../src/skill-tree.ts";

export const skillTreePath = "/skills";

const statusLabel: Record<SkillStatusValue, string> = {
  mastered: "Mastered",
  "in-progress": "Building",
  ready: "Ready",
  planned: "Planned",
};

export const skillTreePage = (tree: SkillTreeData) => {
  validateSkillTree(tree);

  const byId = new Map(tree.skills.map((skill) => [skill.id, skill]));

  const branchLabel = new Map(
    tree.branches.map(({ id, label }) => [id, label])
  );

  const spaceById = new Map(tree.spaces.map((space) => [space.id, space]));

  const spaceRows = tree.spaces.map((space) => {
    const count = tree.skills.filter(
      (skill) => skill.space === space.id
    ).length;

    return `| **${space.label}** | ${space.footprint} | ${count} skills | ${space.utilities} | ${space.story} |`;
  });

  const spaceSection = [
    "## Space, equipment & story ladder",
    "",
    "How shop footprint, utilities, and camera setup ladder from a current desk up to a 6,000 sq ft flex studio-factory:",
    "",
    "| Space tier | Footprint | Skills unlocked | Utilities & constraints | Production & story leverage |",
    "| --- | --- | --- | --- | --- |",
    ...spaceRows,
  ].join("\n");

  const levelSections = tree.levels.map(({ level, label, hint }) => {
    const members = tree.skills.filter((skill) => skill.level === level);

    const items = members.map((skill) => {
      const space = spaceById.get(skill.space);

      const reqs =
        skill.requires.length === 0
          ? "None (entry point)"
          : skill.requires.map((id) => byId.get(id)?.title ?? id).join(", ");

      const next = unlocksOf(tree, skill.id);

      const unlocks =
        next.length === 0
          ? "Capstone"
          : next.map(({ title }) => title).join(", ");

      const projects = skill.projects
        .map(({ label: name, href }) => `[${name}](${href})`)
        .join(" · ");

      const patterns = skill.patterns
        .map(({ label: name, href }) => `[${name}](${href})`)
        .join(" · ");

      return [
        `### ${skill.title}`,
        "",
        `Status: <span class="project-badge">${statusLabel[skill.status]}</span> · ${space?.label ?? skill.space} (${space?.footprint ?? ""}) · ${branchLabel.get(skill.branch) ?? skill.branch}`,
        "",
        `- **Done when:** ${skill.proof}`,
        `- **Equipment & space:** ${skill.equipment}`,
        `- **Story & production:** ${skill.story}`,
        `- **Video patterns:** ${patterns}`,
        `- **Requires:** ${reqs}`,
        `- **Unlocks:** ${unlocks}`,
        `- **Builds:** ${projects}`,
      ].join("\n");
    });

    return [`## Level ${level} — ${label}`, "", `${hint}.`, "", ...items].join(
      "\n"
    );
  });

  const body = [
    "A prerequisite graph weaving **hardware, robotics, and benchtop manufacturing** together with the [YouTube creation patterns](/patterns) and [production playbook](/playbook). Filter by space (`Desk` → `Garage` → `Flex 6k sf`), discipline branch, or video pattern to see what you can learn and film right now versus what a larger studio-factory unlocks.",
    "",
    "Select any node to trace its prerequisite chain, inspect equipment and video pattern pairings, and jump straight to the builds on [Weird Robots](/projects/ideas) or [PAROL6](/projects/parol6).",
    "",
    "Read [Parametric learning](/parametric-learning) for the constraint-solver model behind required Crystal paths and optional Side Quest forks.",
    "",
    "<skill-tree></skill-tree>",
    "",
    spaceSection,
    "",
    ...levelSections,
  ].join("\n");

  return {
    path: skillTreePath,
    title: "Skill tree",
    body,
    preview: {
      kind: "Skill graph",
      detail: `${tree.skills.length} skills · ${tree.spaces.length} space tiers · ${tree.branches.length} branches`,
    },
  };
};
