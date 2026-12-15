---
name: prototype-cardboard-cad
description: Author and validate 1:1 monochrome US Letter (8.5×11) / A4 cardboard blueprints and SolidCraft parametric CAD assemblies with honest verification reporting.
disable-model-invocation: true
---

# Prototype cardboard sheets and parametric CAD

Use this workflow when generating or revising printable 1:1 cardboard templates (`tools/eyeball-sheets/` → `apps/web/public/<project>/`) or parametric SolidCraft CAD prototypes.

## 1. 1:1 monochrome US Letter (8.5×11) / A4 cardboard sheet rules

Follow `tools/eyeball-sheets/BRIEF.md` and `tools/eyeball-sheets/style.py`:

- **True 1:1 scale on US Letter landscape (`279.4 × 215.9 mm`, default `*.svg`) and A4 landscape (`297.0 × 210.0 mm`, companion `*-a4.svg`):** Every cut part is drawn in millimeters at 1:1 scale with hole-to-hole dimensions (`dim()`).
- **`100.0 mm` print calibration bar:** Every sheet includes an exact `100.0 mm` calibration bar strictly inside the printer safe margin (`y = 191.5 mm` on US Letter; `y = 188.0 mm` on A4). Builders verify `99.5–100.5 mm` with a steel rule at 100% Actual Size print before making a single cut.
- **Pure monochrome only:** Use strictly `#000` and `#fff` with `opacity="1"`. Zero color, zero grey fills, zero alpha blending. Convey cut/fold/center/dimension meaning through line weight, dash style, hatch, and solid vs. outline.
- **Square 90° cuts by default:** Keep links and structural strips straight-cut with 90° ends (fast and accurate against a steel straightedge) unless a curved edge or arc is mechanically required for clearance or concentric rotation.
- **Step registration ticks:** Include printed angular ticks (`30°` crank steps, `15°` blink steps, etc.) on moving zones so builders can verify step travel and optional slow-mo stopwatch timing before touching a servo.
- **Legible technical layout:** Keep all content inside the safe area (US Letter `X: 16.5..262.9 mm`, `Y: 16.5..183.0 mm`; A4 `X: 15.0..282.0 mm`, `Y: 15.0..179.5 mm`; title block bottom right). Minimum font size `≥ 2.2 mm` (body notes `≥ 2.6 mm`), at least `1 mm` clear space around every label, leader lines instead of text over geometry, and a `legend()` listing only the line types used on that sheet.

### Cardboard validation loop

Run until every check passes cleanly:

```bash
cd tools/eyeball-sheets
python3 sheet_<name>.py
xmllint --noout ../../apps/web/public/eyeball/<name>.svg ../../apps/web/public/eyeball/<name>-a4.svg
python3 validate_cardboard.py
rsvg-convert -w 1800 -b white ../../apps/web/public/eyeball/<name>.svg -o /tmp/bp/<name>.png
```

Inspect the rendered PNG directly (not just raw SVG text) for overlapping labels, clipped lines, or ambiguous fold/cut marks. `validate_cardboard.py` enforces both Layer A (kinematic & collision math) and Layer B (US Letter + A4 1:1 scale, pure monochrome, font size, bounds, overlap, and `100.0 mm` bar).

## 2. SolidCraft parametric CAD and interference checks

- **Single parameter block:** Drive mating shells, wall thicknesses, pivot bores, and radial clearances from one named parameter dictionary (for example, `eye_od`, `eye_wall`, `lid_gap`, `lid_thick`, `iris_d`, `pivot_d`) so scaling from 30 mm to 24 mm recalculates every mating part cleanly.
- **Watertight exports:** Evaluate with `solidcraft-cli` and export `.step`, `.3mf`/`.stl`, and `.sc`. Confirm **zero open bodies** and report exact bounding dimensions, volume, and mass.
- **Full-stroke interference sweep:** Sweep every moving joint across its full commanded travel (for example, `360°` crank rotation or full yaw/pitch/blink envelope) and confirm **0 collisions** (state frame count and exact sweep range).
- **Simulation handoff:** Export URDF or MJCF (`file.export_urdf`, `file.export_mjcf`) when dynamic saccade timing or multi-axis coupling needs simulation before printing revised linkages.

## 3. Honest verification reporting

Never report "looks good" or conflate math checks with physical bench testing. Report all three gates explicitly in your summary:

1. **Math / SVG gate:** `validate_cardboard.py` result (Layer A + Layer B) and rendered PNG visual review verdict.
2. **CAD / sweep gate:** SolidCraft closed-body count, mass/dimensions, and exact kinematic sweep frame/collision count.
3. **Bench status:** Either **bench-tested** (physically printed/cut/assembled, `100 mm` calibration bar verified with steel rule, motion checked from rest on the bench) or explicitly labeled **bench-untested (math/CAD only)**.
