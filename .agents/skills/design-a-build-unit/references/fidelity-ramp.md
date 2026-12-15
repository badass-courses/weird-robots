# Physical fidelity ramp and board-agnostic hardware contract

Reference for `design-a-build-unit` and `prototype-cardboard-cad`.

## Five-stage physical fidelity ramp

From `VISION.md` and _Ten Steps to Complex Learning_ (§4.8): keep psychological fidelity high while stepping physical and functional fidelity up only when the current medium stops teaching the next constraint.

| Stage | Medium & tooling | What it proves | What it strips out |
| --- | --- | --- | --- |
| **1. 2D planar card** | Cardstock/corrugated links, brass brads, steel rule, 1:1 US Letter (8.5×11) / A4 sheet | Pure geometry, link ratios, pivot spacing, dead centers, stroke, transmission angle | Out-of-plane stiffness, CAD, printers, firmware |
| **2. 3D folded cardboard** | Scored/folded E-flute or chipboard, skewers, ping-pong ball | Structural clearance, cheek shelves, concentric shells, hand-driven bind checks | Servos, power supplies, microcontrollers |
| **3. Stop-motion & manual** | Printed degree ticks (`15°`/`30°`), overhead camera/onion-skin | Timing, arcs, saccade snap, blink cadence, expressive motion before power | Electrical chatter, PWM tuning, wiring faults |
| **4. Single-actuator rig** | 1 hobby servo (for example, `MG90S`), printed/card mount, isolated `5.0 V regulated` rail | Horn zeroing, pushrod leverage, PWM-to-angle mapping, software hard-stops | Multi-axis coupling, vision pipelines |
| **5. Multi-DOF rigid/wired** | 3D-printed/machined parts, multi-axis gimbals or pushrods, closed-loop control | Packaging clearances (IPD), coupled axes (eyelid-pitch), burst current, vision/AI loops | None — full integrated bench build |

## Board-agnostic hardware contract

Do not lock a build unit's mechanical or electrical design to one microcontroller vendor. Specify the **electrical and signal contract** so an ESP32, Raspberry Pi Pico (RP2040), or Arduino drops in cleanly:

- **Isolated actuator rail:** Dedicated `5.0 V regulated` supply sized for simultaneous stall/snap burst (for example, `≥ 4 A` for four `MG90S` servos) with a `1000 µF 16 V` bulk electrolytic capacitor across `V+`/`GND`, a `5 A` inline fuse, and an inline `SPST` kill switch. Never power servos from MCU USB 5 V.
- **Common reference only:** Tie MCU `GND` to driver `GND`; power driver logic `VCC` from MCU logic (`3.3 V` or `5 V` per board) and servo power `V+` exclusively from the bench supply.
- **Standard PWM interface:** Specify pulse width in microseconds (`500–2500 µs`, center `1500 µs` at `50 Hz`) and standard I2C driver wiring (for example, `PCA9685` at `0x40`) rather than board-specific pin numbers alone.
- **Safe zeroing protocol:** Always center channels at `1500 µs` with horns detached, fit horns perpendicular, then jog `±50 µs` to record mechanical `min_us`/`max_us` before running any sweep.
- **Text/serial host boundary:** When a host PC drives targets (for example, webcam gaze tracking), specify a plain newline-delimited coordinate/angle message so firmware stays tiny and swappable.
