---
name: solidcraft
description: SolidCraft parametric CAD workflow, CLI and MCP tooling, clearance verification, and Weird Robots workspace map.
---

# SolidCraft CAD workflow

## 1. Check the local installation

Use a verified SolidCraft CLI release for your operating system. Confirm the installed version with `solidcraft-cli --version` before running model checks. Keep installers and scratch exports outside the repository.

## 2. Headless MCP & CLI Modes

### Headless MCP (`solidcraft`)

Start or configure the headless stdio MCP server with strict parameter checking:

```bash
solidcraft-cli mcp --headless --param-check strict
```

Key MCP tools:

- `list_commands`, `describe_command` — inspect exact SolidCraft command schemas before calling `execute` or `batch`.
- `inspect_design`, `measure` — inspect parameter tables, bounding boxes, volume, mass, and closed-body status.
- `set_parameter`, `check_parameters` — update named dimensions and confirm rebuild health.
- `execute`, `batch` — apply parametric geometry edits, `inspect.interference`, `inspect.clearance`, `motion.study`, and `motion.interference`.
- `export` — write `.3mf`, `.step`, `.stl`, `.mjcf`, or `.urdf` after every check passes.

### Batch CLI (`run` and `eval`)

Use strict parameter validation and fine mesh quality on every printable export:

```bash
# Evaluate watertightness, bbox, volume, and mass without writing exports
solidcraft-cli eval cad/eyeball/eyeball-demo.json
solidcraft-cli eval cad/eyeball/stage1-servo-mount.json --param "fit_clear=0.5 mm"

# Build and export printable .3mf, interchange .step, and editable .sc
solidcraft-cli run cad/eyeball/stage1-servo-mount.json \
  --param-check strict \
  --quality fine \
  --out apps/web/public/eyeball/stage1-servo-mount.3mf \
  --save cad/eyeball/out/stage1-servo-mount.sc
```

Scratch exports under `cad/**/out/` stay untracked via `.gitignore`. Only verified deliverables belong in `apps/web/public/eyeball/`.

## 3. Mandatory 4-Point CAD Verification Gate

Every parametric CAD edit must pass all four checks before shipping `.3mf`, `.step`, `.mjcf`, or `.urdf` files:

1. **Watertight solids (`open_bodies_skipped: 0`, `closed: true`):** Every printable body returned by `solidcraft-cli eval` / `run` must report `"closed": true`, `open_bodies_skipped: 0`, and zero timeline feature errors.
2. **Static AND full-stroke dynamic clearance (`0` collisions):** Run static `inspect.interference` + `inspect.clearance` (confirming concentric eyelid gaps `>= 0.6 mm`) **and** a full-stroke `motion.study` + `motion.interference` sweep across the full commanded travel (`±35°` gaze, `0°–65°` blink, or `360°` crank rotation) confirming `0` collisions.
3. **Bore slip-fit tolerances (diametral):**
   - Cardboard / wood linkages (`sheet1..3`): **`+0.2 mm`** slip fit (`Ø4.0 mm` on `Ø3.8 mm` brad, `Ø3.2 mm` on `Ø3.0 mm` skewer, `Ø2.5 mm` on `Ø2.4 mm` crossbar; `+0.1 mm` only for press-fit eyeball skewer bore).
   - FDM M2 / pivot bores & servo pockets: **`+0.2–0.4 mm`** diametral (`Ø2.4 mm` pivot bore for M2/2.0 mm pin; `+0.4 mm` total `fit_clear` on MG90S `23.2 × 12.6 mm` pocket).
4. **Horn-slot rim wall & MG90S cable relief:**
   - Keep `flat_cut_z` shallow enough that the flat-base radius exceeds half the horn span by **`>= 2.0 mm`** (for `eye_od = 30 mm`, `flat_cut_z = -9.0 mm` gives `R_flat = 12.0 mm` vs. `horn_span / 2 = 9.0 mm` → `3.0 mm` unbroken rim wall), and protect hub/iris bosses before hollowing.
   - Cut symmetric MG90S under-ear cable-boot relief windows on **`±X`** (narrow ends beneath the mounting ears, never the broad `±Y` sides) so leads never pinch and the upper ear-screw bridge stays intact.

## 4. Weird Robots CAD & Blueprint Workspace Map

- `cad/eyeball/*.json` — canonical parametric SolidCraft models (`eyeball-demo`, `full-eye-assembly`, `stage1-assembly`, `stage1-servo-mount`, `stage1-eye-target`, `sheet1-four-bar`, `sheet2-hand-eye`, `sheet3-blink-lid`).
- `cad/examples/bracket.json` — upstream SolidCraft L-bracket smoke-test model.
- `cad/eyeball/check-eye-gaze.py` — kinematic regression script verifying diagonal gaze poses keep socket, lids, and servo frame fixed.
- `cad/README.md` — full model index, CLI recipes, and export mappings into `apps/web/public/eyeball/`.
- `tools/eyeball-sheets/` — 1:1 US Letter / A4 monochrome printable cardboard SVG generators and `validate_cardboard.py`.
- `tools/glossary-diagrams/` — Mode B monochrome schematic generators (`generate.py`, `generate_mobile.py`).
- `apps/web/src/features/blueprints/` — live `@effect/ui` interactive kinematic simulators.
- `skills/eyeball-build/references/solidcraft-cad-bridge.md` — public learner-facing SolidCraft CAD spec.

## 5. Publishing

Keep machine names, personal file paths and local configuration out of public instructions and examples.
