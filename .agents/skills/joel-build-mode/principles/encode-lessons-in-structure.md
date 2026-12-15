# Encode lessons in structure

**Applies when:** fixing a recurring mistake or broken contract.

Turn repeated corrections into schemas, lint rules, tests, or validator scripts instead of adding more prose warnings. Pick the strongest check that holds automatically, and state plainly what remains manual.

**Why:** Prose rules rely on every future agent remembering to read and obey them; structural checks fail loudly before bad work ships.

**Example:** `scripts/check-skills-frontmatter.mjs` enforces strict public MCP frontmatter and `agents/openai.yaml` invocation guards, and `tools/eyeball-sheets/validate_cardboard.py` catches overlapping blueprint labels and off-scale calibration bars.

**Held by:** `scripts/check-skills-frontmatter.mjs`; `tools/eyeball-sheets/validate_cardboard.py`; `oxlint.config.ts`; `lefthook.yml`.

**Prior art:** Adapted from `rat-stack-mode`'s `encode-lessons-in-structure.md` and `pstack`'s `principle-encode-lessons-in-structure` (`LICENSE-pstack`).
