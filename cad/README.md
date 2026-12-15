# SolidCraft CAD Workspace (`cad/`)

Portable parametric SolidCraft CAD models and verification scripts for `weirdrobots.com`. Scratch exports written under `cad/**/out/` (`.3mf`, `.step`, `.stl`, `.sc`, `.mjcf`, `.urdf`) are gitignored; verified printable and interchange artifacts are exported explicitly into `apps/web/public/eyeball/`.

## Model Index

| Path | Role | Key Parameters / Built-In Checks | Public Artifact Mapping |
| --- | --- | --- | --- |
| `cad/eyeball/eyeball-demo.json` | Core concentric eyeball baseline: hollow sclera (`Eyeball_Sclera`), `Iris_Insert`, `Cornea_Cap`, concentric `Upper_Eyelid` & `Lower_Eyelid`, `Rear_Gimbal_Cradle`, and `MG90S_Servo_Ref` | `eye_od`, `eye_wall`, `lid_gap`, `lid_thick`, `lid_inter_gap`, `iris_d`, `pivot_d`, `ear_d`, `ring_gap`, `ring_thick` | Reference baseline for `/projects/eyeball` |
| `cad/eyeball/full-eye-assembly.json` | Full dual-lid gimbaled eye assembly with servos, mounts, bearing cap, and concentric eyelids | `eye_od`, `eye_wall`, `lid_gap`, `lid_thick`, `iris_d`, `pivot_d`, `m2_pilot_d`, `servo_len`, `servo_wid`, `fit_clear`, `base_z`, `base_t` | Reference assembly (`out/full-eye-assembly.sc` verified with `check-eye-gaze.py`) |
| `cad/eyeball/stage1-assembly.json` | Class 2.1 Stage 1 fit-check assembly combining stand, `MG90S_Servo_Ref`, and vented eyeball target | `eye_od`, `servo_len`, `servo_wid`, `fit_clear`, `ear_span`, `clamp_x`, `stand_h`, `base_t`, `ear_bridge_h`, `m2_pilot_d`, `shaft_x`, `horn_span`, `horn_wid`, `horn_depth`, `driver_bore_d`, `shaft_screw_d` | `apps/web/public/eyeball/stage1-assembly.step` |
| `cad/eyeball/stage1-servo-mount.json` | Printable Stage 1 v3 MG90S servo pedestal stand (`56 × 42 × 30 mm`, `4.0 mm` floor, `±X` cable relief, M3 base holes, top shaft index notch) | `servo_len`, `servo_wid`, `fit_clear`, `ear_span`, `clamp_x`, `stand_h`, `base_t`, `ear_bridge_h`, `m2_pilot_d`, `shaft_x` | `apps/web/public/eyeball/stage1-servo-mount.3mf` |
| `cad/eyeball/stage1-eye-target.json` | Printable Stage 1 v3 single-shell `Ø30 mm` vented eyeball target with flat base, horn slot, hub counterbore, top screwdriver bore, and `Ø14 mm` iris recess | `eye_od`, `iris_d`, `iris_depth`, `flat_cut_z`, `horn_span`, `horn_wid`, `horn_depth`, `driver_bore_d`, `shaft_screw_d`, `m2_pilot_d` | `apps/web/public/eyeball/stage1-eye-target.3mf` |
| `cad/eyeball/sheet1-four-bar.json` | Sheet 1 cardboard crank-rocker four-bar linkage kinematic CAD + MuJoCo MJCF export | Built-in `motion.study`, `inspect.interference`, `motion.plot`, `motion.trace`, `motion.interference`, `file.export_mjcf` | Matches `tools/eyeball-sheets/sheet_cardboard_four_bar.py` |
| `cad/eyeball/sheet2-hand-eye.json` | Sheet 2 hand-driven eyeball linkage kinematic CAD + MuJoCo MJCF export | Built-in `motion.study`, `inspect.interference`, `motion.plot`, `motion.trace`, `motion.interference`, `file.export_mjcf` | Matches `tools/eyeball-sheets/sheet_cardboard_hand_eye.py` |
| `cad/eyeball/sheet3-blink-lid.json` | Sheet 3 concentric blink-lid linkage kinematic CAD + MuJoCo MJCF export | Built-in `motion.study`, `inspect.measure`, `inspect.interference`, `motion.plot`, `motion.trace`, `motion.interference`, `file.export_mjcf` | Matches `tools/eyeball-sheets/sheet_cardboard_blink_lid.py` |
| `cad/eyeball/check-eye-gaze.py` | Verification script confirming diagonal gaze poses (`yaw=±30°`, `pitch=±25°`) move the iris accurately while keeping socket, lids, and servo frame fixed | Uses `solidcraft-cli eval` against `cad/eyeball/out/full-eye-assembly.sc` | Kinematic regression check |
| `cad/examples/bracket.json` | Upstream SolidCraft parametric L-bracket example for quick CLI smoke tests | `width`, `thickness` | CLI sanity check |

## Common CLI Commands

Verify `solidcraft-cli` is installed on `PATH`:

```bash
which solidcraft-cli && solidcraft-cli --version
```

### Evaluate Watertightness, Bounding Boxes, Volume, and Mass (`eval`)

```bash
solidcraft-cli eval cad/eyeball/eyeball-demo.json
solidcraft-cli eval cad/eyeball/stage1-servo-mount.json
solidcraft-cli eval cad/eyeball/stage1-eye-target.json

# Test a single tolerance tweak without editing the JSON source
solidcraft-cli eval cad/eyeball/stage1-servo-mount.json --param "fit_clear=0.5 mm"
```

Pass criteria: `open_bodies_skipped: 0`, every printable body reports `"closed": true`, and zero timeline errors.

### Batch Build and Export (`run`)

```bash
mkdir -p cad/eyeball/out cad/examples/out

# Upstream bracket smoke test
solidcraft-cli run cad/examples/bracket.json \
  --param-check strict \
  --out cad/examples/out/bracket.step \
  --save cad/examples/out/bracket.sc

# Stage 1 printable parts + interchange assembly (publish verified files to apps/web/public/eyeball/)
solidcraft-cli run cad/eyeball/stage1-servo-mount.json \
  --param-check strict \
  --quality fine \
  --out apps/web/public/eyeball/stage1-servo-mount.3mf \
  --save cad/eyeball/out/stage1-servo-mount.sc

solidcraft-cli run cad/eyeball/stage1-eye-target.json \
  --param-check strict \
  --quality fine \
  --out apps/web/public/eyeball/stage1-eye-target.3mf \
  --save cad/eyeball/out/stage1-eye-target.sc

solidcraft-cli run cad/eyeball/stage1-assembly.json \
  --param-check strict \
  --quality fine \
  --out apps/web/public/eyeball/stage1-assembly.step \
  --save cad/eyeball/out/stage1-assembly.sc
```

### Full-Stroke Dynamic Interference (`motion.interference`)

The three linkage models (`sheet1-four-bar.json`, `sheet2-hand-eye.json`, `sheet3-blink-lid.json`) already embed static `inspect.interference` and dynamic `motion.study` + `motion.interference` sweeps. Run them from `cad/eyeball/` so their `out/*.mjcf` exports stay inside the gitignored `cad/eyeball/out/` directory:

```bash
(cd cad/eyeball && mkdir -p out && solidcraft-cli run sheet1-four-bar.json --param-check strict)
(cd cad/eyeball && mkdir -p out && solidcraft-cli run sheet2-hand-eye.json --param-check strict)
(cd cad/eyeball && mkdir -p out && solidcraft-cli run sheet3-blink-lid.json --param-check strict)
```

For any custom assembly edit, run both static clearance and a full-stroke motion sweep before publishing `.3mf` or `.step` artifacts:

```json
{"command": "inspect.interference", "params": {}},
{"command": "inspect.clearance", "params": {}},
{"command": "motion.study", "params": {"name": "Full_Sweep", "steps": 140, "keys": [{"joint": "J_Eye_Yaw", "points": [[0, 0.0], [35, 35.0], [105, -35.0], [140, 0.0]]}]}},
{"command": "motion.interference", "params": {"study": "Full_Sweep", "samples": 141, "budget_s": 60.0}}
```
