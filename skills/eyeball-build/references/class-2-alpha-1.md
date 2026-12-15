# Class 2: First Powered Single Eye — Will's 2017 α1.0 (`2.1` – `2.3`)

Load this reference when coaching, printing, wiring, or iterating on [Class 2: First powered single eye (Will's 2017 α1.0)](https://weirdrobots.com/projects/eyeball/class-2-alpha-1) and its atomic session pages:

- `2.1` [Your first powered servo](https://weirdrobots.com/projects/eyeball/first-servo)
- `2.2` [Build and tear down Will's 2017 α1.0](https://weirdrobots.com/projects/eyeball/alpha-1-teardown)
- `2.3` [Fix one real flaw](https://weirdrobots.com/projects/eyeball/fix-one-flaw)
- Exact millimeter dimensions, `eyeball-demo.json`, 6-body table & URDF/MJCF exports: [Stage 1 CAD specs](https://weirdrobots.com/projects/eyeball/cad-specs)
- Atomic glossary terms: `/glossary/brownout`, `/glossary/pwm-pulse-width`, `/glossary/zeroing`, `/glossary/software-endstop`, `/glossary/saccade`, `/glossary/pushrod`, `/glossary/eyelid-pitch-coupling`, `/glossary/dof`, `/glossary/backlash`, `/glossary/concentric-pivot`, `/glossary/ipd`

## 2.1 Repeat one glance in three sittings

1. USB logic only. Scan for 64 (0x40). A second answer at 112 can be normal. Leave motor power disconnected.
2. Follow the pre-power checks in the lesson. Center one bare shaft. Stop with the switch off, both supplies disconnected and the horn off.
3. Bolt down the motor, center it again and seat the horn at the second prompt. Fit the eye with power off. Calibrate only after assembly. Use the measured quiet range even if it falls short of the target.

### Downloads & 3D inspection

- **Interactive 3D viewer (orbit, explode, X-ray, `±35°` saccade preview):** `https://eyeball-stage1-cad.wzrrd.sh/`
- **Stand v3 (`56 × 42 × 30 mm`):** `https://weirdrobots.com/eyeball/stage1-servo-mount.3mf`
  - `4.0 mm` solid floor, vertical MG90S pocket at **`23.2 × 12.6 mm`** with `0.6 mm` beveled top edge (chamfer), `-X` cable insertion channel (`3.1 × 5.0 mm`), `7.0 × 17.0 mm` under-ear wire relief windows, `9.0 mm` ear bridge with `Ø1.8 mm` M2 pilots, `2.5 mm` base fillets, `X = -5.5 mm` center mark on the stand, and four ISO M3 base holes.
- **Hollowed eyeball target v3 (`30 mm` OD, `shells = 1`, `11.40 g`):** `https://weirdrobots.com/eyeball/stage1-eye-target.3mf`
  - Vented single-shell hollow cavity, flat print base at `Z = -9.0 mm`, recessed `Ø14 × 2.2 mm` front iris pocket, unbroken `6.2 × 18.0 × 2.6 mm` underside horn slot, and top `Ø5.6 mm` screwdriver access bore.
- **Full assembly STEP v3:** `https://weirdrobots.com/eyeball/stage1-assembly.step`
- Both `.3mf` parts print flat on the build plate with **zero supports** (~30 min on FDM).

### Spoiler-locked `Sketch it out` answer keys

> **DO NOT REVEAL UNTIL MAKER GUESSES.** `## Sketch it out` sits above `bench-wiring.svg` on purpose. Ask both questions before the maker inspects the wiring layout or flips the `5.0 V regulated` switch.

1. **Prompt 1:** What happens if you attach the servo horn while the shaft is at an unknown angle and then command `1500 µs`?
   - **LOCKED KEY:** The servo drives at full speed toward `1500 µs`, slamming the eyeball or linkage into a physical stop, drawing stall current (`~700–1000 mA` per MG90S), and potentially stripping gears or cracking the mount.
2. **Prompt 2:** What happens if you power four MG90S servos straight off the microcontroller's USB `5 V` pin during a fast blink?
   - **LOCKED KEY:** Four snapping MG90S servos pull a **`2–4 A` current burst**, dragging the USB `5 V` rail down and triggering a board **brownout / reset / USB disconnect** mid-blink.

### `2.1` Bench Done Check

- With clear travel and saved limits, switch on for `hold_stops()` and `run_demo()`. Both move immediately. Record left and right travel, noise and resets. Cut motor power for contact, heat or sustained noise.
- After a clean run, optionally compare `beat(0)` and `beat(600)` with hands clear. Switch off after each.

## `2.2` Build and tear down Will Cogley's 2017 `α1.0`

### Canonical files vs. Notion zip trap (flag this proactively!)

- **Canonical 2017 source (USE THIS):** `https://www.instructables.com/3D-Printed-Animatronic-Eye-Mechanism-on-the-Cheap/`
  - Contains the authentic 2017 single-eye `α1.0` package: **4 STLs** + the **62-line `EyeMech.ino`** sketch for Arduino.
- **TRAP TO AVOID:** Will Cogley's archived Notion page for `α1.0` accidentally attaches his **2019 dual-eye zip archive** instead of the 2017 single-eye files. Always verify the maker downloaded the 4 single-eye STLs from Instructables before slicing.
- Companion videos:
  - Original 2017 build: `https://www.youtube.com/watch?v=I7IxOmThaxw`
  - 8-day postmortem: `https://www.youtube.com/watch?v=VdHVS0dpmdQ`

### How Class 1 maps onto `α1.0`

- `Sheet 0` (four-bar) -> every servo horn -> pushrod -> eye/lid arm (`±35°` horn arcs replace `360°` cranks).
- `Sheet 1` (hand-driven eye) -> central 2-axis U-joint + rear yaw & pitch pushrods.
- `Sheet 2` (concentric lid) -> upper & lower printed eyelids sharing the eyeball center, with both lids driven separately.

### Modern desk swaps (keep 2017 geometry, drop 2017 headaches)

1. **MG90S metal-gear servos** (buy from one batch for matched toothed shafts and housings) instead of plastic-gear SG90s.
2. **Raspberry Pi Pico (`RP2040` / `Pico 2`, MicroPython) + Adafruit `PCA9685` (`0x40` on `GP4` `SDA` / `GP5` `SCL`) + isolated `5.0 V regulated` (`≥ 4 A`) rail + `1000 µF 16 V` capacitor** from `2.1` instead of Will's original 2017 Arduino `5 V` pin power.
3. **`INPUT_PULLUP`** on the blink button (or host serial command) instead of external breadboard pull-down resistor.
4. **Printed pivot or brass-stub U-joint** if bent-wire U-joint assembly is fiddly to square.

### 2.2 Assemble one motion at a time

1. Set `MODE = "alpha1"`, copy the file and reset. Re-import `eyeball_zero` and check for channels 0–3. Center all four bare shafts and leave the horns off. Switch off and unplug both supplies before fitting parts.
2. Dry fit the eye and lids. Check by hand before installing motors. Center one bare shaft at a time and seat its horn at the second prompt. Release, switch off and connect its rod. Repeat for yaw, pitch, upper lid and lower lid.
3. Ask what the upper lid will do and which joint will wobble. Run `eyeball_zero.limits()` for all four. From behind, plus means right, up or open. Never force the gears.
4. Switch off, `import eye_saccades`, clear the path, switch on for `eye_saccades.gaze_grid()` and two calls to `eye_saccades.blink_now()`. That makes nine looks and three blinks. Switch off. The optional GP15 button works only during `run_demo()`.
5. After the test, discuss the Pico code. It adds 0.75 times normalized pitch to the upper lid command. Physical angles depend on calibration. Record one flaw for 2.3.

## 2.3 Let the maker choose

Ask for one change and a way to measure it. Repeat the measurement three times before and after. Record the middle reading and the spread. Offer the worked wiggle example only if needed. A worse or inconclusive result counts. Keep the better part, check clearance, recalibrate all four and repeat the same test. If the rig binds, keep it off.

After a clean result try the same two pauses as 2.1. This time the eye blinks before returning. Ask which take reads differently and why.
