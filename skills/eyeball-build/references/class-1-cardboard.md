# Class 1: Cardboard and Paper Mechanics (`1.1` – `1.3`)

Load this reference when coaching or troubleshooting [Class 1: Cardboard and paper mechanics](https://weirdrobots.com/projects/eyeball/class-1-cardboard) and its atomic session pages:

- `1.1` [Four-bar linkage](https://weirdrobots.com/projects/eyeball/four-bar-linkage) (`Sheet 0`)
- `1.2` [Hand-driven eye](https://weirdrobots.com/projects/eyeball/hand-driven-eye) (`Sheet 1`)
- `1.3` [Blinking lid](https://weirdrobots.com/projects/eyeball/blinking-lid) (`Sheet 2`)
- Tools, verified Amazon ASINs & reading shelf: [Cardboard bench kit](https://weirdrobots.com/projects/eyeball/bench-kit)
- Atomic glossary terms: `/glossary/crank-rocker`, `/glossary/dead-point`, `/glossary/transmission-angle`, `/glossary/grashof-condition`, `/glossary/pushrod`, `/glossary/tiller`, `/glossary/parallelogram-linkage`, `/glossary/concentric-pivot`, `/glossary/saccade`, `/glossary/eyelid-pitch-coupling`

## Mandatory calibration bar gate (all three sheets)

Before cutting **any** 1:1 US Letter (8.5×11) / A4 landscape SVG (`Sheet 0`, `Sheet 1`, `Sheet 2`, or `teardown-template.svg` / `*-a4.svg`):

- Print at **100% Actual Size** (never fit-to-page, shrink-to-printable-area, or auto-scale).
- Measure the printed **100 mm calibration bar** at bottom right with a metric ruler.
- **Pass band:** `99.5–100.5 mm`.
- If the bar measures outside `99.5–100.5 mm` (for example `96 mm` or `104 mm`), stop immediately and fix printer scaling before cutting a single strip.

## Printable sheet specs

| Unit | SVG assets (1:1 US Letter / A4) | Key geometry | Model checks |
| --- | --- | --- | --- |
| `1.1` Four-bar crank-rocker | [US Letter (8.5×11)](https://weirdrobots.com/eyeball/cardboard-four-bar.svg) · [A4](https://weirdrobots.com/eyeball/cardboard-four-bar-a4.svg) | `100/30/90/70 mm` links, `16 mm` square-end strips, `Ø4 mm` brad holes, `Ø3 mm` coupler pencil holes (`30/30/30 mm`), `30°` step ticks | `0` collisions across `360°` with the **left ground brad inverted** (dome under box lid) so `COUPLER` clears at `201°` |
| `1.2` Hand-driven eye | [US Letter (8.5×11)](https://weirdrobots.com/eyeball/cardboard-hand-eye.svg) · [A4](https://weirdrobots.com/eyeball/cardboard-hand-eye-a4.svg) | `Ø40 mm` ping-pong ball, `A` face plate (`100 × 70 mm`, `Ø34 mm` aperture), `B/C` cheek shelves (`16 mm` setback -> `3.35 mm` rim gap, glue flaps folded outward: `B` up, `C` down), `D` tiller (`30 mm` arm), `54 mm` straw pushrod, `O2` at `X = +54 mm`, `Z = 35 mm` | `1:1` yaw across `±35°`, transmission angle `μ ≥ 55°`, `0` collisions across `141` frames |
| `1.3` Concentric blinking lid | [US Letter (8.5×11)](https://weirdrobots.com/eyeball/cardboard-blink-lid.svg) · [A4](https://weirdrobots.com/eyeball/cardboard-blink-lid-a4.svg) | `Ø40 mm` ball on `G1 + G2` X-stand (ball center `38 mm` above base), `D/E` ears (`R25` 90° arc, `Ø3.5 mm` pivot holes, `Ø2.5 mm` tail holes), `F` lid band (`56 × 38 mm`, `44 mm` clear span + `6 mm` glue tabs, curled over `Ø50 mm` glass to `R23..R25`, `3.0 mm` radial gap), `55 mm` rigid tail crossbar, `15°` blink ticks | `65°` concentric blink sweep with even `2–3 mm` gap, `0` collisions across `131` frames |

## Spoiler-locked `Sketch it out` answer keys

> **DO NOT REVEAL UNTIL MAKER GUESSES.** `## Sketch it out` sits above `<blueprint-sim>` on purpose. Accept an approximate prediction in words or a sketch **before** dragging the simulator or calling `set_sim_params` / `inspect_clearance` / `trigger_deliberate_break`, let them try the cardboard and compare the simulation, and only then confirm with the key below.

### `1.1` Four-bar linkage (`Sheet 0`)

- **Prompt 1:** Roughly how many degrees will the `70 mm` rocker swing for one full spin of the `30 mm` crank?
  - **LOCKED KEY:** **`51.77°`** total rocker swing per `360°` crank revolution, with asymmetric speed between forward and return strokes and two pause points (dead points) at reversal.
- **Prompt 2:** If you swap the `30 mm` crank for a `65 mm` strip, will the input link still spin all the way around?
  - **LOCKED KEY:** **No — it locks up.** Shortest + longest (`65 + 100 = 165 mm`) exceeds the sum of the other two links (`90 + 70 = 160 mm`), violating the Grashof condition (`s + l <= p + q`), so no link can complete a full `360°` rotation.

### `1.2` Hand-driven eye (`Sheet 1`)

- **Prompt:** If you move the pushrod pin hole on the rear tiller **closer** to the ball's skewer axis (shorter lever arm), will the eyeball swing **more** or **less** for the same hand-lever angle?
  - **LOCKED KEY:** **More angular swing** for the same pushrod stroke (`Δθ ≈ stroke / r` — for example, the printed 25 mm hole gives roughly 1.2 times the initial response), **at the cost of lower mechanical advantage** (higher pushrod force), steeper transmission angles, and earlier binding or pushrod-to-ball contact at the shorter setting.

### `1.3` Concentric blinking lid (`Sheet 2`)

- **Prompt:** Sketch what happens to the `3.0 mm` gap around the front of the eyeball if you shift the horizontal lid skewer `5 mm` backward from the ball's center.
  - **LOCKED KEY:** The lid traces an **eccentric arc** relative to the sphere: the gap **widens open** at the top and **closes to zero / scrapes dead into the front of the ball** mid-blink. This proves physically why 3D-printed lids must share exact `(0, 0, 0)` with the eyeball.

## Step-by-step progression across Class 1 & break-it-on-purpose tests

Use one complete movement per build. Offer a hint at the first snag. Let the maker compare the two conditions before discussing the answer.

1. **1.1** Mark both guesses on the mat. Guide the first hinge, then check both arms. Both moving pins point up through two strips only. Tape a scrap eyebrow to the rocker. Pause after the first turn. Later, mark both reversals and compare the two cranks.
2. **1.2** Trace a second shelf and stack the pair to pierce them. Test free rotation above the tape collar before attaching the straw. Let the maker locate the first contact. Restore the 30 mm hole after the comparison.
3. **1.3** Invite a build from the sheet. Offer step help as needed. Check a centered skewer, square 55 mm rear crossbar and even gap through a dry swing before adding the return. Compare the offset on a scrap ear.

Use the physical test before the simulator. Optional acting study on any rig. Try the same movement twice, changing only the length of a pause.

## Optional slow-mo blink stopwatch check (`1.3`)

- Optional stopwatch measurement: set phone slow-mo mode to **120 fps** or **240 fps** with a side view of the lid.
- Pull the waxed thread **UP** for a few clean blinks.
- Count frames from first lid motion to full `65°` close (and full close + open cycle).
- Compute duration: `duration_ms = (frames / fps) * 1000`.
- Compare against a real human blink: **`100–150 ms`** (`0.10–0.15 s`). At `240 fps`, `120 ms` is about `29` frames; at `120 fps`, about `14` frames.

## Class 1 unit bench done checks

- **1.1** Turn the short crank unaided. Mark each reversal by aligning the ruler through both rocker pins, then subtract the readings. Try the spare, restore the original and note what changed. The trace is optional.
- **1.2** Steer 35° each way on the 30 mm setting. Compare with the printed 25 mm hole. Stop at first contact. Restore the original setting.
- **1.3** Pull five smooth 65° blinks. Try the 5 mm offset on a scrap ear. Leave the working ball intact. Timing is optional.
