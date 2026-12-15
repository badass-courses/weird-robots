# Teardown Worksheet, Formulas, and Troubleshooting Matrix

Load this reference when filling out `teardown-template.svg`, checking planar DOF, timing slow-mo blinks, or diagnosing a rub, bind, buzz, or reset.

## 1. Shared teardown worksheet (`teardown-template.svg`)

- Assets (1:1 US Letter (8.5×11) / A4 landscape, `5 mm` dot grid): [US Letter (8.5×11)](https://weirdrobots.com/eyeball/teardown-template.svg) · [A4](https://weirdrobots.com/eyeball/teardown-template-a4.svg).
- Check the **100 mm calibration bar** (`99.5–100.5 mm`) before sketching.
- One note or a sketch is enough. For a longer teardown, choose among these five blocks.
  1. **Motion map:** Sketch pivot center, stroke arc, and minimum clearance gap on the `5 mm` dot grid.
  2. **Planar DOF check:** Count links and joints using Grübler's equation below.
  3. **Part ledger:** For each part, write what motion it **allows**, what it **blocks**, and what load it **carries**.
  4. **Guess-first-then-measure table:** Predicted vs. measured angular travel (`°`), backlash (`°`), minimum radial gap (`mm`), and blink time (`ms`).
  5. **`CHANGE ONE THING` log:** Exactly one variable per test:
     - `CHANGED:` exact part, dimension, or pulse-width edit
     - `EXPECTED:` predicted direction and magnitude before testing
     - `HAPPENED:` observed bench measurement after testing

## 2. Planar Grübler DOF calculator

For a planar mechanism:

```text
M = 3(n - 1) - 2*j1 - j2
```

- `n` = total number of rigid links **including the fixed ground frame**
- `j1` = number of 1-DOF lower pairs (pin/revolute joints, sliding/prismatic joints)
- `j2` = number of 2-DOF higher pairs (cam contact, pin-in-slot)

### Standard sanity checks for this curriculum

- **Four-bar linkage (`Sheet 0`, `1.1`, or one servo pushrod chain):** `n = 4` (ground, crank/horn, coupler/pushrod, rocker/arm), `j1 = 4` pin joints, `j2 = 0` -> `M = 3(4 - 1) - 2(4) - 0 = 9 - 8 = 1` DOF (one input angle uniquely determines the whole loop).
- **Over-constrained bind (`M <= 0`):** If adding a second guide or misaligning a pin creates an extra constraint without compliance, `M` drops to `0` and the linkage jams.
- **Floppy under-constrained linkage (`M >= 2`):** Missing crossbar (e.g. `1.3` lid ears without the `55 mm` tail crossbar) lets left and right sides twist independently.

## 3. Slow-mo blink frame calculator

```text
duration_ms = (frames / fps) * 1000
```

- **Human blink target:** **`100–150 ms`** (`~120 ms` nominal).
- Quick reference table:
  - At `120 fps`: `12 frames = 100 ms`, `14–15 frames = 117–125 ms`, `18 frames = 150 ms`.
  - At `240 fps`: `24 frames = 100 ms`, `29 frames = 121 ms`, `36 frames = 150 ms`.
  - At `60 fps` (coarse fallback): `6 frames = 100 ms`, `9 frames = 150 ms`.

## 4. Symptom -> cause -> fix matrix

For any powered servo issue (`2.1`–`2.3`), switch off first. Disconnect both supplies before adjusting wiring or removing parts. Clear any jam before restoring power.

1. Power rail steady at `5.0 V`?
2. I2C (`0x40`) and PWM signal reaching the driver?
3. Horn centered at `1500 µs` before mounting?
4. Linkage moves freely by hand with power off?

| Stage | Symptom | Likely cause | Fix |
| --- | --- | --- | --- |
| Class 1 (all) | Cut parts don't line up or holes miss marks | Printer scaled US Letter / A4 sheet ("fit to page") | Measure `100 mm` calibration bar (`99.5–100.5 mm`); reprint at 100% Actual Size |
| `1.1` Sheet 0 | Coupler catches left brad around `201°` | Left ground brad dome sits on top face | Invert left ground brad so dome is under box lid and legs fold flat |
| `1.1` Sheet 0 | Joints feel loose or twist out of plane | Torn punch hole or brad pinched too tight | Re-punch with screw punch/sharp awl; leave hairline wiggle room |
| `1.1` Sheet 0 | Crank jams before `360°` | Non-Grashof link lengths (`s + l > p + q`, e.g. `65 mm` break strip) | Verify `100/30/90/70 mm` hole-to-hole distances |
| `1.2` Sheet 1 | Ping-pong ball rubs face plate window | Cheek shelves under `16 mm` setback or glue flaps folded inward | Set `B` and `C` at full `16 mm` setback with flaps folded outward (`B` up, `C` down) |
| `1.2` Sheet 1 | Pushrod binds near `±35°` extremes | Unequal lever arms or `O2` offset from `X = +54 mm` | Match both levers to `30 mm` hole-to-hole and check `O2` at `X = +54 mm`, `Z = 35 mm` |
| `1.2` Sheet 1 | Ping-pong ball melts or dents | High-temp hot glue nozzle touched ABS shell | Use low-temp glue gun (`L-270`) or PVA + tape on skewer |
| `1.3` Sheet 2 | Lid twists sideways when pulling thread | Ears `D` and `E` not tied rigidly together or thread off-center | Install `55 mm` tail crossbar through both `Ø2.5 mm` tail holes; tie thread dead center |
| `1.3` Sheet 2 | Lid gap balloons on one side and scrapes on the other | Pivot skewer is off-center from ball center (even `2–5 mm`) | Re-center horizontal skewer through exact ball center; verify `44 mm` clear span on `F` and free `Ø3.5 mm` ear holes |
| `2.1` Stage 1 v3 | Servo does not move at all | Missing common `GND` or wrong I2C wiring/address | Tie MCU `GND` to `5.0 V regulated` supply `GND`; run I2C scan to confirm PCA9685 at `0x40` |
| `2.1–2.2` | MCU resets or USB disconnects on fast jump/blink | Servos powered from USB `5 V` or missing bulk cap | Move `V+` to isolated `5.0 V regulated` (`≥ 4 A`) supply + `1000 µF 16 V` cap across `V+`/`GND` |
| `2.1–2.2` | Servo buzzes or warms at end of travel | Driven past mechanical stop or tight spline offset | Switch off and inspect the fit, then reduce travel during calibration and re-zero horns at `1500 µs` |
| `2.1–2.2` | Servo chatters quietly while holding still | Pot/joystick noise or holding torque against slight preload | Add `1–2%` (`5–10 µs`) software deadband or detach PWM after `150–250 ms` stillness |
| `2.2` `α1.0` | Downloaded files have two eyes instead of one | Pulled archived Notion zip (2019 dual-eye trap) | Download canonical 2017 4 STLs + `EyeMech.ino` from Instructables |
| `2.2` `α1.0` | Eye stares like a mannequin when looking up/down | Upper lid fixed instead of coupled to gaze pitch | Check CH2 direction, limits and rod fit. The Pico code already adds 0.75 times normalized pitch. |
| `2.2–2.3` | Loose gaze tracking (`>3–5°` play) | Loose bent paperclip holes or unshimmed servo mount | Pick one `2.3` fix: M2 ball-links/clevis or `23.2 × 12.6 mm` beveled M2 servo pocket |
