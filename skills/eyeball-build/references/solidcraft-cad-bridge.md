# SolidCraft CAD Bridge (Eyeball Curriculum)

Use SolidCraft to edit parametric eyeball geometry, catch 3D interferences _before_ printing, and export `.3mf`/`.step` for FDM or `.mjcf`/`.urdf` for MuJoCo simulation.

## 1. CLI & Headless MCP Workflow

### CLI (Batch Build, Eval, Parameter Sweeps)

Run strict parameter validation on every edit so invalid expressions fail before any mesh is written:

```bash
solidcraft-cli run eyeball-demo.json \
  --param-check strict \
  --quality fine \
  --out out/eyeball-demo.3mf \
  --out out/eyeball-demo.step \
  --save out/eyeball-demo.sc

# Measure mass, volume, bbox, and watertight status without writing exports
solidcraft-cli eval stage1-eye-target.json

# Test a single tolerance tweak without modifying the source JSON
solidcraft-cli eval stage1-servo-mount.json --param "fit_clear=0.5 mm"
```

Pass criteria on `eval`: `open_bodies_skipped: 0`, every printable body has `"closed": true`, and zero timeline feature errors.

### Headless MCP (`solidcraft`)

Start SolidCraft's headless stdio MCP server with `solidcraft-cli mcp --headless --param-check strict` (or register it once via `solidcraft-cli mcp setup`). Key tools:

- `list_commands` / `describe_command` — inspect exact command schemas before calling `execute` or `batch`.
- `inspect_design` / `measure` — read parameter table, bounding boxes, and mass properties.
- `set_parameter` / `check_parameters` — update named dimensions and verify rebuild health.
- `execute` / `batch` — run geometry edits, `inspect.interference`, `inspect.clearance`, and `motion.interference`.
- `export` — write `.3mf`, `.step`, `.stl`, `.mjcf`, or `.urdf` after checks pass.

## 2. Verified Parametric Baselines

### Core Concentric Eyeball (`eyeball-demo.json`)

| Parameter | Verified Value | Role / Resulting Geometry |
| --- | --- | --- |
| `eye_od` | `30 mm` | Sclera sphere outer diameter (within `28–32 mm` FDM target) |
| `eye_wall` | `2.0 mm` | Hollow sclera shell wall (`26.0 mm` inner cavity) |
| `lid_gap` | `0.8 mm` | Radial clearance between sclera OD and lid ID (`31.6 mm` lid ID) |
| `lid_thick` | `1.6 mm` | Upper & lower eyelid shell thickness (`34.8 mm` lid OD) |
| `iris_d` | `14 mm` | Front iris recess bore (`Iris_Insert` OD `13.6 mm` = `iris_d - 0.4 mm`, `1.4 mm` thick) |
| `pivot_d` | `2.4 mm` | X-axis pivot bore through sclera, lids, and cradle (`+0.4 mm` slip over M2/2 mm pin) |
| `ring_gap` | `1.0 mm` | Radial clearance between lid OD and rear gimbal cradle ID (`36.8 mm` ID) |
| `ring_thick` | `2.5 mm` | Rear gimbal cradle shell wall (`41.8 mm` OD) |

### Stage 1 v3 Printable Parts (`Class 2.1`)

| Part / Export | Verified Dimensions & Mass | Key Printability Features |
| --- | --- | --- |
| `stage1-servo-mount.3mf` (`stage1-servo-mount.json`) | `56 × 42 × 28 mm` base+pedestal, `4.0 mm` floor (`0.00 mm³` insertion interference across `dz = 0..18 mm`) | `23.2 × 12.6 mm` MG90S pocket (`22.8 × 12.2 mm` body + `0.4 mm` `fit_clear`, `0.6 mm` top chamfer); `-X` wire-boot insertion channel + `9.0 mm` upper ear bridge (`3.0 mm` solid floor under `6.0 mm` `Ø1.8 mm` M2 self-tapping pilots at `27.6 mm` span); 4× M3 base holes; `shaft_x = -5.5 mm` top index notch. |
| `stage1-eye-target.3mf` (`stage1-eye-target.json`) | `Ø30 mm` single-shell (`shells = 1`) vented target, `11.40 g` | `flat_cut_z = -9.0 mm` (`Ø24.0 mm` flat base); unbroken `18.0 × 6.2 × 2.6 mm` horn slot + `Ø7.6 mm` hub counterbore + top `Ø5.6 mm` screwdriver access bore + unified `Ø1.8 mm` M2 pilot; `Ø14 mm × 2.2 mm` iris recess backed by an unhollowed internal boss. |

## 3. Mandatory 3D Clearance Checklist (Run Every Edit)

Every CAD change must pass all four checks before handing `.3mf`/`.step` to the maker:

1. **Static AND dynamic interference (`0` collisions):** Append static `inspect.interference` (plus `inspect.clearance` to confirm concentric gaps `>= 0.6 mm`) **and** a full-sweep `motion.interference` check:
   ```json
   {"command": "inspect.interference", "params": {}},
   {"command": "inspect.clearance", "params": {}},
   {"command": "motion.study", "params": {"name": "Full_Sweep", "steps": 140, "keys": [{"joint": "J_Eye_Yaw", "points": [[0, 0.0], [35, 35.0], [105, -35.0], [140, 0.0]]}]}},
   {"command": "motion.interference", "params": {"study": "Full_Sweep", "samples": 141, "budget_s": 60.0}}
   ```
   A clean static assembly never proves dynamic clearance across `±35°` gaze or `0°–65°` blink sweeps.
2. **Bore slip-fit clearances (diametral):**
   - Cardboard / wood linkages (`sheet0..2`): check each fit separately (`Ø4.0 mm` bore on `Ø3.8 mm` brass brad; `Ø3.5 mm` Sheet 2 ear bore on `Ø3.0 mm` skewer; `Ø2.5 mm` bore on `Ø2.4 mm` crossbar; `+0.1 mm` only for press-fit eyeball skewer bore).
   - FDM M2 / shaft bores & servo pockets: **`+0.2–0.4 mm`** diametral (`Ø2.4 mm` bore for M2/2.0 mm pivot; `+0.4 mm` total `fit_clear` on MG90S `23.2 × 12.6 mm` pocket).
3. **Horn-slot breakout on curved shells:**
   - Cutting a rectangular horn slot too close to the pole breaks through the sphere wall. Keep `flat_cut_z` shallow enough that the flat-base radius exceeds half the horn span by **`>= 2.0 mm`** (at `eye_od = 30 mm`, `flat_cut_z = -9.0 mm` gives `R_flat = 12.0 mm` vs. `horn_span / 2 = 9.0 mm` → `3.0 mm` unbroken rim wall).
   - Subtract hub and iris bosses from the inner hollowing solid _before_ cutting the cavity so neither the horn pocket nor the iris recess breaches the shell interior.
4. **Cable-boot relief on the correct wall:**
   - An MG90S wire boot exits out the **`−X` narrow end** beneath the mounting ear (`z ≈ stand_h - 15.5 mm`), not the broad `±Y` side. Cut symmetric under-ear windows on **`±X`** (`7.0 × 17.5 mm`) so the servo drops in either orientation without pinching leads or weakening the `6.5 mm` ear-screw bridge.

## 4. Export Commands (FDM & Simulation)

```json
{"command": "file.export_3mf", "params": {"path": "out/part.3mf", "quality": "fine"}}
{"command": "file.export_step", "params": {"path": "out/part.step"}}
{"command": "file.export_mjcf", "params": {"path": "out/assembly.mjcf"}}
{"command": "file.export_urdf", "params": {"path": "out/assembly.urdf"}}
```

- **FDM prints:** export `.3mf` (`--quality fine`, chord `5e-5 × size`) for slicers and `.step` for CAD interchange.
- **Simulation:** assemblies built with `component.create` + `joint.as_built` export directly via `file.export_mjcf` (MuJoCo XML + per-component `.stl` meshes) or `file.export_urdf`.

## 5. Class 2.3 Workflow ("Fix One 2017 α1.0 Failure Mode")

Constrain the maker to **one** targeted CAD fix per cycle:

| α1.0 Failure Mode | Single CAD Fix | Verification Gate |
| --- | --- | --- |
| Pushrod slop / backlash | Swap bent-wire holes for M2 ball-link clevis bores (`+0.2 mm` slip) | `0` dynamic collisions across `±35°` yaw/pitch |
| Non-concentric lid rub | Align lids & sclera on `(0,0,0)` U-joint cradle, `lid_gap >= 0.8 mm` | `inspect.clearance` min gap `>= 0.6 mm` over `0°–65°` blink |
| Loose or pinched MG90S | `23.2 × 12.6 mm` pocket + `7.0 × 17.5 mm` `±X` under-ear windows | Servo drops flush, `6.5 mm` ear bridge intact |
| Flat sticker eye | Hollow `2.4 mm` sclera + recessed `Ø14 × 2.2 mm` iris pocket + boss | `closed: true`, `open_bodies_skipped: 0`, `~8.2 g` shell |

Workflow: edit only that feature → run `solidcraft-cli run ... --param-check strict` + `inspect.interference` + `motion.interference` → export `.3mf` + `.step` → log `CHANGED / EXPECTED / HAPPENED` → verify with a cold-camera clip.
