# Real bench proof

**Applies when:** claiming a template, mechanism, CAD assembly, or site route works.

Verify the actual rendered or physical artifact: measure the `100 mm` print calibration bar with a steel rule, pass a physical bench `Done check` from rest (no filming or camera-clip requirement), run a full-stroke SolidCraft collision sweep, or verify live HTTP 200 and `smoke:og`. Report math-checked, CAD-checked, and physically bench-tested as separate facts—never "looks plausible."

**Why:** Clean SVG code, passing types, or a confident summary do not prove that cardboard folds without binding or that a deployed route serves 200.

**Example:** `tools/eyeball-sheets/validate_cardboard.py` checks kinematics, monochrome print rules, and the `100.0 mm` bar; `pnpm --filter @rat-stack/site smoke:og` checks every live route and OG image on `https://weirdrobots.com`.

**Held by:** `tools/eyeball-sheets/validate_cardboard.py`; `apps/infra/scripts/deploy.sh` (`smoke:og`); `.agents/skills/prototype-cardboard-cad/SKILL.md`.

**Prior art:** Adapted from `rat-stack-mode`'s `check-the-actual-artifact.md`, `tstack` proof-driven recipes, and `pstack` (`LICENSE-pstack`).
