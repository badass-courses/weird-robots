# Lookup before inventing

**Applies when:** citing learning science, kinematics, electronics formulas, or repo figures.

Check the source references (Step 0 in `VISION.md`) and the owning `.brain/data/*.json` files before quoting rules, dimensions, or creator stats. When a fact is missing or unrecorded, say so plainly instead of filling the gap from memory.

**Why:** Invented formulas, misquoted book sections, and plausible-sounding channel stats corrupt the curriculum and erode reader trust.

**Example:** `.brain/data/channels.json` records `"Not recorded."` for missing watch-page fields, and `VISION.md` lists the editions of _Ten Steps to Complex Learning_ and Norton's _Design of Machinery_.

**Held by:** `VISION.md` (Step 0); `apps/site/scripts/figures.ts` and `apps/site/scripts/watch-data.ts`; `.agents/skills/design-a-build-unit/references/four-cid-rubric.md`.

**Prior art:** Adapted from `rat-stack-mode`'s `look-it-up-first.md` and `pstack` (`LICENSE-pstack`).
