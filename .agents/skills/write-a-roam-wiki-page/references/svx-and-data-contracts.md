# SVX and data contracts (`weirdrobots.com`)

Reference for `write-a-roam-wiki-page`. Always verify against the live scripts in `apps/site/scripts/` before changing a schema.

## Directory and route mapping

- `.brain/resources/projects/hub.svx` → `/` (site home; must link every top-level section and the creator matrix, enforced by `apps/site/test/static-export.test.ts`).
- `.brain/resources/projects/index.svx` → `/projects`.
- `.brain/resources/projects/<slug>.svx` → `/projects/<slug>` (for example, `eyeball.svx` → `/projects/eyeball`, `ideas.svx` → `/projects/ideas`).
- `.brain/resources/projects/<project>/<page>.svx` → `/projects/<project>/<page>` (`index.svx` collapses to `/projects/<project>`).
- `.brain/resources/wiki/<slug>.svx` → `/<slug>` (for example, `maker.svx` → `/maker`, `studio.svx` → `/studio`, `glossary/index.svx` → `/glossary`, `glossary/<slug>.svx` → `/glossary/<slug>`).
- `apps/web/public/<project>/*` → static public downloads, 1:1 SVGs, `.3mf`, `.step` served at `/<project>/*`.

## SVX frontmatter schema

Validated by `Frontmatter` in `apps/site/scripts/page-schema.ts`:

```yaml
---
title: "Page title"
research: false # optional boolean; wiki pages default to research=true with ResearchDate byline
found: "Nov 28, 2026" # optional; must match /^[A-Z][a-z]{2} [1-9][0-9]?, [0-9]{4}$/
preview: # optional OG card metadata
  kind: "Project"
  detail: "Short single-line summary"
---
```

## Authoritative `.brain/data/*.json` files

All decoded with Effect `Schema` in `apps/site/scripts/generate-content.ts`:

| File | Schema owner | Role |
| --- | --- | --- |
| `channels.json` | `page-schema.ts` (`Channels`) | Creator roster, exact source date, subs, channel URL, `"Not recorded."` unknowns |
| `channel-watch-metadata.json` | `pattern-language.ts` (`WatchMetadata`) | Public watch-page metadata for sampled channel breakdowns |
| `watch.json` / `watch-evidence.json` | `watch-data.ts` | Ranked watch picks checked against fixed feed snapshot |
| `tiers.json` | `tiers.ts` (`TierInput`) | Optional Joel editorial tier overrides (`slug`, `tier`, `why`) |
| `pattern-library.json` | `pattern-library.ts` (`PatternLibrary`) | Alexandrian pattern language, strict excess-property check, redirects |
| `pattern-tags.json` / `pattern-language-evidence.json` | `pattern-tags.ts` / `wiki.ts` | Historical tag browser, creator matrix, and evidence inventory |
| `episode-evidence.json` | `pattern-language.ts` | Verified episode timestamps and durations |
| `seed-evidence.json` | `wiki.ts` (`Evidence`) | Retained public seed figure-and-URL inventory (keep fixed) |
| `skill-tree.json` | `apps/site/src/skill-tree.ts` (`SkillTreeSchema`) | DAG of skills (`desk`/`garage`/`flex`), prerequisites, done-when proofs, and project links |

## Public MCP skills contract

- Public skills live in `skills/<name>/SKILL.md` and are registered in `apps/site/scripts/mcp-skills.ts`.
- Frontmatter must contain ONLY single-line `name` and `description` keys; verified by `scripts/check-skills-frontmatter.mjs` and `apps/web/test/mcp.test.ts`.
- Repo-internal authoring skills and principles live in `.agents/skills/` and are never exported by the public Worker.

## Verification commands

```bash
node scripts/check-skills-frontmatter.mjs
pnpm --filter @rat-stack/site generate
pnpm turbo run check test build --summarize
# After production deployment
pnpm --filter @rat-stack/site smoke:og
```
