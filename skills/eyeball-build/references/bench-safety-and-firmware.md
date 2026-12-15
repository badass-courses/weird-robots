# Bench Safety & MicroPython Firmware (RP2040 + PCA9685)

Hardware safety gate and mode-aware MicroPython firmware for Raspberry Pi Pico (RP2040) driving MG90S servos through an Adafruit 815 PCA9685 (`0x40`, `50 Hz`) across **Session `2.1a`/`2.1b` (single yaw servo in the Stage 1 v3 stand)** and **Session `2.2` (full 4-servo `α1.0`)**.

## 1. Pre-Power Safety Gate (Confirm Before Any PWM)

Confirm **both** items with the maker before sending any PWM-enabling code:

1. **Isolated regulated `5.0 V` power & `3.3 V` logic rail:**
   - PCA9685 `VCC` → Pico **`3.3 V` (`3V3(OUT)`, Pin 36)** (NOT `5 V`/`VBUS` — keeps I2C at `3.3 V` for RP2040).
   - **Never wire anything to the 6-pin logic header's `V+` pin:** it is tied live to the `5.0 V` servo power rail — one slipped jumper backfeeds `5 V` straight into Pico `3V3` and can kill the RP2040.
   - **Onboard passives (Adafruit 815):** the breakout already has **onboard `10 kΩ` I2C pull-ups** to `VCC` and an **onboard `OE` pull-down** to `GND` — no external pull-up resistors and no extra 5th `OE` wire are needed.
   - PCA9685 `V+` (2-pin screw terminal) → dedicated **regulated `5.0 V` (`>= 4 A`) bench supply** (never Pico USB `5 V`, and avoid `6.0 V`): regulated `5.0 V` sits cleanly inside `MG90S`'s `4.8–6.0 V` spec, runs cooler with lower stall current spikes than `6.0 V`, and triggers `3.3 V` PCA9685 PWM reliably across cheap clones (whereas `6.0 V` raises both stall heat and logic high-threshold risk).
   - **`1000 µF 16 V` electrolytic cap** across `V+`/`GND` (verify polarity: stripe/short lead → `GND`).
   - **Common `GND`** tied between Pico and the `5.0 V` bench PSU; inline `5 A` fuse and SPST kill switch within reach.
2. **Servo horns detached:** all MG90S horns are **physically off the splines** before first power-up so an unzeroed angle cannot snap linkages or strip gears. Once centered at `1500 µs`, attach each horn **straight across (perpendicular to the servo body)**.

## 2. Shared PCA9685 Driver (`pca9685.py`)

Channel map: `0: yaw`, `1: pitch`, `2: upper_lid`, `3: lower_lid`. Save `pca9685.py` to the Pico first:

```python
# pca9685.py — Minimal MicroPython PCA9685 driver (50 Hz, microsecond API)
import time

class PCA9685:
    def __init__(self, i2c, addr=0x40, freq=50):
        self.i2c, self.addr, self.period_us = i2c, addr, 1_000_000 / freq
        self._w(0x00, 0x10)  # Sleep to set prescale
        self._w(0xFE, int(round(25_000_000 / (4096 * freq))) - 1)
        self._w(0x00, 0x20)  # Wake + auto-increment
        time.sleep_ms(5)
        self._w(0x00, 0xA0)  # Restart

    def _w(self, reg, val):
        self.i2c.writeto_mem(self.addr, reg, bytes((val & 0xFF,)))

    def write_us(self, ch, us):
        ticks = max(0, min(4095, int(us * 4096 / self.period_us)))
        self.i2c.writeto_mem(self.addr, 0x06 + 4 * ch, bytes((0, 0, ticks & 0xFF, (ticks >> 8) & 0x0F)))

    def release(self, ch):
        self.i2c.writeto_mem(self.addr, 0x06 + 4 * ch, bytes((0, 0, 0, 0x10)))  # FULL_OFF (duty=0)

    def release_all(self):
        for ch in range(16):
            self.release(ch)
```

## 3. Bring-Up Workflow & Mode-Aware Zeroing (`eyeball_zero.py`)

Select the channel mode to match the hardware on the bench so Session `2.1` builders never get tripped up by 4-channel prompts while only `CH0` is plugged in:

- **Session `2.1a` & `2.1b` (Stage 1 v3 single yaw axis):** `MODE = "stage1"` → `ACTIVE_CHANNELS = (0,)`
- **Session `2.2` (full 4-servo `α1.0`):** `MODE = "alpha1"` → `ACTIVE_CHANNELS = (0, 1, 2, 3)`

Use the interactive shell. Re-import modules after every soft reset. The older `2.1a` label covers sittings one and two, and `2.1b` means sitting three.

1. Check I2C with USB alone. In the next sitting complete the power checks and run `eyeball_zero.center()` with the horn removed. Switch on only at the first prompt. Leave the shaft bare at the second. Press Enter, switch off and unplug both supplies.
2. Mount the servo. Center again with the horn off. Seat the horn at the second prompt, press Enter, then switch off before fitting the target. Follow the lesson for the fit and the separate `eyeball_zero.limits()` step. Do not jump straight from centering into calibration.
3. Save both quiet stops for every active channel. Switch off. After checking clearance, switch on for the motion tests below. They start immediately. Switch off for any binding, heat or sustained noise.

```python
# eyeball_zero.py — Resumable center() & limits() calibration for 2.1a / 2.1b / 2.2
# Run from an interactive REPL (mpremote repl or Thonny Shell), NOT `mpremote run`.
# Set MODE = "stage1" for Session 2.1a/2.1b (CH0 yaw only)
# Set MODE = "alpha1" for Session 2.2 (CH0-CH3 full 4-servo alpha1.0), then re-copy & Ctrl-D
import json
from machine import I2C, Pin
from pca9685 import PCA9685

MODE = "stage1"  # "stage1" -> (0,) | "alpha1" -> (0, 1, 2, 3)
CHANNEL_NAMES = {0: "yaw", 1: "pitch", 2: "upper_lid", 3: "lower_lid"}
SIGN_PROMPTS = {
    "yaw": "+ = look RIGHT (yaw); enter 'inv' if '+' moves LEFT",
    "pitch": "+ = look UP (pitch); enter 'inv' if '+' moves DOWN",
    "upper_lid": "+ = lid OPEN (upper lid); enter 'inv' if '+' closes",
    "lower_lid": "+ = lid OPEN (lower lid); enter 'inv' if '+' closes",
}
ACTIVE_CHANNELS = (0,) if MODE == "stage1" else (0, 1, 2, 3)
BACKOFF_US, ABS_MIN, ABS_MAX = 25, 600, 2400

def _connect_pca(channels):
    i2c = I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000)
    found = i2c.scan()
    if 0x40 not in found:
        raise RuntimeError(f"PCA9685 not found at 0x40 (saw {[hex(a) for a in found]}); check 3.3V VCC, GND, GP4/GP5")
    print(f"1. I2C OK: PCA9685 found at 0x40. Active channels: {channels}")
    return PCA9685(i2c, addr=0x40, freq=50)

def center(channels=ACTIVE_CHANNELS, release_after=True):
    """Session 2.1a / 2.1b pre-horn step: verify 0x40, energize V+, drive 1500 us."""
    pca = _connect_pca(channels)
    try:
        input("2. Verify 0x40 found above. Now flip SPST kill switch ON and press Enter to drive 1500 us...")
        for ch in channels:
            pca.write_us(ch, 1500)
        ch_list = ", ".join(f"CH{ch}({CHANNEL_NAMES[ch]})" for ch in channels)
        input(
            f"{ch_list} centered at 1500 us. For a bare-shaft check leave horns OFF. "
            "Only at the mounting step, seat the horn as shown in the lesson. Press Enter: "
        )
        return pca
    except BaseException:
        pca.release_all()
        raise
    finally:
        if release_after:
            pca.release_all()

def limits(channels=ACTIVE_CHANNELS, out_path="servo-limits.json", pca=None):
    """Session 2.1b / 2.2 step: jog silent software endstops and write servo-limits.json."""
    owns_pca = pca is None
    if owns_pca:
        pca = _connect_pca(channels)
        input("2. Verify 0x40 found above. Now flip SPST kill switch ON and press Enter to drive 1500 us...")

    mode_name = "stage1" if tuple(channels) == (0,) else "alpha1"
    saved = {"_meta": {"mode": mode_name, "active_channels": list(channels)}}

    try:
        print("Sign check: + = look RIGHT (yaw) / look UP (pitch) / lid OPEN; 'inv' resets to 1500 us and flips '+'")
        print("Cmds: +/- (±50us), f+/f- (±10us), b (25us buzz backoff), min, max, inv, next")

        for ch in channels:
            name = CHANNEL_NAMES[ch]
            pos, lo, hi, inv = 1500, 1500, 1500, False
            pca.write_us(ch, pos)
            print(f"--- Calibrating CH{ch} ({name}): {SIGN_PROMPTS[name]} ---")
            while True:
                cmd = input(f"[{name} ch{ch} @{pos}us lo={lo} hi={hi} inv={inv}]> ").strip()
                if cmd in ("+", "-", "f+", "f-"):
                    step = 50 if len(cmd) == 1 else 10
                    sign = -1 if inv else 1
                    delta = step * sign * (1 if cmd.endswith("+") else -1)
                    pos = max(ABS_MIN, min(ABS_MAX, pos + delta))
                    pca.write_us(ch, pos)
                elif cmd == "b":  # Immediate 25 us backoff toward center on buzz/stall
                    pos += max(-BACKOFF_US, min(BACKOFF_US, 1500 - pos))
                    pca.write_us(ch, pos)
                    print(f"Backed off {BACKOFF_US} us -> {pos} us (check for silence)")
                elif cmd in ("min", "max"):
                    if pos < 1500:
                        lo = pos
                        print(f"Saved pulse stop: min_us={lo}")
                    elif pos > 1500:
                        hi = pos
                        print(f"Saved pulse stop: max_us={hi}")
                    else:
                        print("Jog away from 1500 us before recording a stop.")
                elif cmd == "inv":
                    inv = not inv
                    pos = 1500  # Return safely to center so asymmetric stops never bind
                    pca.write_us(ch, pos)
                    print(f"inv={inv}: reset to 1500 us; '+' now drives {'lower' if inv else 'higher'} us — jog '+' to verify")
                elif cmd == "next":
                    if not (lo < 1500 < hi):
                        print("Record both sides of 1500 us (min_us < 1500 < max_us) before next.")
                        continue
                    saved[name] = {"ch": ch, "center_us": 1500, "min_us": lo, "max_us": hi, "invert": inv}
                    pca.write_us(ch, 1500)
                    break

        with open(out_path, "w") as f:
            json.dump(saved, f)
        print(f"Saved {out_path} ({mode_name}, channels={list(channels)})")
    finally:
        if owns_pca:
            pca.release_all()

def run_zero(channels=ACTIVE_CHANNELS, out_path="servo-limits.json"):
    """Run center() then limits() in a single sitting."""
    pca = center(channels=channels, release_after=False)
    try:
        limits(channels=channels, out_path=out_path, pca=pca)
    finally:
        pca.release_all()

if __name__ == "__main__":
    run_zero()
```

## 4. Ballistic Saccades (`2.1b` Single-Axis & `2.2` Full `α1.0` `0.75×` Lid Coupling)

Import `eye_saccades` after each reset. It checks the saved ranges and estimates travel time from commanded pulse changes. The rig has no position feedback to the Pico. Watch the actual travel. A quiet hold of 800 ms or more may release the motors.

- `stage1`. Check three-second powered holds with `hold_stops()` and the calibrated glance sequence with `run_demo()`.
- `alpha1`. Run `gaze_grid()` for nine looks and one blink. Call `blink_now()` twice more. The optional GP15 button is read during holds in `run_demo()` only.
- After passing the relevant test, try `beat(0)` and `beat(600)` one at a time with hands clear. Switch off after each. Only the delay changes. The four-servo version adds a blink before returning.

```python
# eye_saccades.py — Ballistic saccades, physics-safe travel hold & 0.75x lid coupling
# Auto-supports Session 2.1b single-servo ("yaw" only) and Session 2.2 full 4-servo alpha1.0
import json, time
try:
    import random
except ImportError:
    import urandom as random
from machine import I2C, Pin
from pca9685 import PCA9685

FULL_KEYS = ("yaw", "pitch", "upper_lid", "lower_lid")
ABS_MIN_US, ABS_MAX_US = 600, 2400
BLINK_BTN_PIN = 15  # Optional active-low momentary button wired GP15 -> GND
LAST_US = {}        # Tracks last commanded pulse width (us) per channel

def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v

def travel_time_ms(delta_us):
    """Conservative MG90S travel hold from actual pulse delta (~10 us/deg, >=400 deg/s + 40 ms margin)."""
    return max(140, int(abs(delta_us) * 0.25) + 40)

def load_limits(path="servo-limits.json"):
    try:
        with open(path) as f:
            data = json.load(f)
    except (OSError, ValueError) as exc:
        raise RuntimeError(f"REFUSED: {path} missing or corrupt. Run eyeball_zero.limits() first.") from exc

    if not isinstance(data, dict):
        raise RuntimeError(f"REFUSED: {path} is not a JSON object. Run eyeball_zero.limits() first.")

    meta = data.get("_meta")
    meta = meta if isinstance(meta, dict) else {}
    mode = meta.get("mode") or ("alpha1" if all(k in data for k in FULL_KEYS) else "stage1")
    if mode not in ("stage1", "alpha1"):
        raise RuntimeError("REFUSED: unknown mode")
    required = ("yaw",) if mode == "stage1" else FULL_KEYS
    if mode == "stage1" and any(k in data for k in FULL_KEYS[1:]):
        raise RuntimeError("REFUSED: extra channels in stage1")
    for k in required:
        c = data.get(k)
        try:
            valid = (
                isinstance(c, dict)
                and type(c["ch"]) is int and c["ch"] == FULL_KEYS.index(k)
                and type(c.get("invert", False)) is bool
                and all(type(c[key]) is int for key in ("min_us", "center_us", "max_us"))
                and (ABS_MIN_US <= c["min_us"] < c["center_us"] < c["max_us"] <= ABS_MAX_US)
            )
        except (KeyError, TypeError):
            valid = False
        if not valid:
            raise RuntimeError(f"REFUSED: invalid limits for {k} in {path}")
    return mode, data

def norm_to_us(cfg, norm):
    n = clamp(-norm if cfg.get("invert") else norm, -1.0, 1.0)
    span = (cfg["max_us"] - cfg["center_us"]) if n >= 0 else (cfg["center_us"] - cfg["min_us"])
    return int(clamp(cfg["center_us"] + n * span, cfg["min_us"], cfg["max_us"]))

def _drive_channel(pca, lim, name, norm):
    cfg = lim[name]
    target_us = norm_to_us(cfg, clamp(norm, -1.0, 1.0))
    prev_us = LAST_US.get(name)
    # Unknown boot position assumes worst-case full calibrated span
    delta_us = (cfg["max_us"] - cfg["min_us"]) if prev_us is None else abs(target_us - prev_us)
    pca.write_us(cfg["ch"], target_us)
    LAST_US[name] = target_us
    return delta_us

def apply_gaze(pca, lim, yaw, pitch=0.0, base_open=0.35):
    max_delta_us = _drive_channel(pca, lim, "yaw", yaw)
    if "pitch" in lim:
        max_delta_us = max(max_delta_us, _drive_channel(pca, lim, "pitch", pitch))
    if "upper_lid" in lim:
        upper_lid = clamp(base_open + 0.75 * pitch, -1.0, 1.0)
        max_delta_us = max(max_delta_us, _drive_channel(pca, lim, "upper_lid", upper_lid))
    if "lower_lid" in lim:
        lower_lid = clamp(base_open - 0.25 * pitch, -1.0, 1.0)
        max_delta_us = max(max_delta_us, _drive_channel(pca, lim, "lower_lid", lower_lid))
    return max_delta_us

def blink(pca, lim, yaw, pitch=0.0, close_ms=120):
    if "upper_lid" not in lim or "lower_lid" not in lim:
        return
    d_close = max(
        _drive_channel(pca, lim, "upper_lid", -1.0),
        _drive_channel(pca, lim, "lower_lid", -1.0),
    )
    time.sleep_ms(max(close_ms, travel_time_ms(d_close)))  # Full lid close
    d_open = apply_gaze(pca, lim, yaw, pitch)
    time.sleep_ms(travel_time_ms(d_open))  # Keep PWM active until lids finish reopening

def saccade(pca, lim, yaw, pitch=0.0, hold_ms=900, release_on_hold=True, blink_btn=None):
    delta_us = apply_gaze(pca, lim, yaw, pitch)
    travel_ms = travel_time_ms(delta_us)
    time.sleep_ms(travel_ms)  # Keep PWM driven until MG90S physically reaches target
    if release_on_hold and hold_ms >= 800:
        pca.release_all()     # Silence MG90S chatter only during quiet holds >= 800 ms
    if blink_btn is None:
        time.sleep_ms(hold_ms)
        return
    remaining = hold_ms
    prev_btn = blink_btn.value()  # Edge-detect active-low press so holding triggers once
    while remaining > 0:
        step = 25 if remaining > 25 else remaining
        time.sleep_ms(step)
        remaining -= step
        cur_btn = blink_btn.value()
        if prev_btn == 1 and cur_btn == 0:
            blink(pca, lim, yaw, pitch, close_ms=120)
            if release_on_hold and remaining >= 800:
                pca.release_all()
        prev_btn = cur_btn

def beat(wait_ms, path="servo-limits.json"):
    """After checking travel, compare a quick return with a held look. Alpha1 blinks first."""
    if type(wait_ms) is not int or wait_ms not in (0, 600):
        raise ValueError("Choose 0 or 600 ms")
    mode, lim = load_limits(path)
    LAST_US.clear()
    pca = PCA9685(I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000), addr=0x40, freq=50)
    try:
        saccade(pca, lim, 0.0, hold_ms=400)
        saccade(pca, lim, -0.6, hold_ms=wait_ms, release_on_hold=False)
        if mode == "alpha1":
            blink(pca, lim, -0.6)
        saccade(pca, lim, 0.0, hold_ms=400)
    finally:
        pca.release_all()

def hold_stops(hold_s=3.0, path="servo-limits.json"):
    """Session 2.1b done-check: hold -35 deg, 0 deg, +35 deg under active PWM for hold_s so any buzz is audible."""
    _, lim = load_limits(path)
    LAST_US.clear()
    pca = PCA9685(I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000), addr=0x40, freq=50)
    hold_ms = max(800, int(hold_s * 1000))
    try:
        for yaw in (-1.0, 0.0, 1.0, 0.0):
            saccade(pca, lim, yaw, 0.0, hold_ms=hold_ms, release_on_hold=False)
    finally:
        pca.release_all()

def gaze_grid(hold_ms=900, path="servo-limits.json"):
    """Session 2.2 done-check: step through all 9 gaze points (3x3 yaw x pitch) with 0.75x lid coupling."""
    mode, lim = load_limits(path)
    if mode != "alpha1":
        raise RuntimeError("REFUSED: gaze_grid() requires 4-servo alpha1 limits (MODE = 'alpha1').")
    LAST_US.clear()
    pca = PCA9685(I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000), addr=0x40, freq=50)
    try:
        for pitch in (-0.6, 0.0, 0.6):
            for yaw in (-0.8, 0.0, 0.8):
                saccade(pca, lim, yaw, pitch, hold_ms=hold_ms, release_on_hold=True)
        blink(pca, lim, 0.0, 0.0, close_ms=120)
    finally:
        pca.release_all()

def blink_now(yaw=0.0, pitch=0.0, close_ms=120, path="servo-limits.json"):
    """Session 2.2 REPL helper: trigger one calibrated blink and release."""
    _, lim = load_limits(path)
    LAST_US.clear()
    pca = PCA9685(I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000), addr=0x40, freq=50)
    try:
        blink(pca, lim, yaw, pitch, close_ms=close_ms)
    finally:
        pca.release_all()

def run_demo(path="servo-limits.json", use_button=True):
    mode, limits = load_limits(path)
    LAST_US.clear()
    pca = PCA9685(I2C(0, scl=Pin(5), sda=Pin(4), freq=400_000), addr=0x40, freq=50)
    blink_btn = Pin(BLINK_BTN_PIN, Pin.IN, Pin.PULL_UP) if (use_button and mode == "alpha1") else None
    try:
        saccade(pca, limits, 0.0, 0.0, hold_ms=600)
        if mode == "stage1":
            # Session 2.1b: Stage 1 v3 ±35° yaw saccade sequence (calibrated full-scale = ±35°)
            for yaw in (-1.0, 0.0, 1.0, -1.0, 0.6, -0.6, 1.0, 0.0):
                saccade(pca, limits, yaw, 0.0, hold_ms=800)
        else:
            # Session 2.2: Full 4-servo alpha1.0 saccades + 0.75x lid coupling + blink
            for step in range(20):
                yaw = (random.getrandbits(8) / 127.5 - 1.0) * 0.8
                pitch = (random.getrandbits(8) / 127.5 - 1.0) * 0.6
                hold_ms = 600 + (random.getrandbits(10) % 1400)
                saccade(pca, limits, yaw, pitch, hold_ms=hold_ms, blink_btn=blink_btn)
                if step % 4 == 3:
                    blink(pca, limits, yaw, pitch, close_ms=120)
    finally:
        pca.release_all()

if __name__ == "__main__":
    run_demo()
```

## 5. Bench Failure-Mode Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| **Pico brownout / USB reset** on move | Servo inrush sags shared 5 V rail | Power `V+` (screw terminal) from isolated **regulated `5.0 V >= 4 A`** PSU + `1000 µF 16 V` cap across `V+`/`GND` (check polarity) + common `GND`. |
| **Hot / twitching servos or missed pulses** on a `6.0 V` supply | `6.0 V` raises MG90S stall heat/current spikes and logic high-threshold risk on cheap clones driven by `3.3 V` PWM | Lower bench PSU to **regulated `5.0 V` (`>= 4 A`)** — sits cleanly inside `MG90S`'s `4.8–6.0 V` spec, runs cooler with lower stall current spikes, and triggers `3.3 V` PCA9685 PWM reliably. |
| **Pico gets hot / dead `3V3` rail** after wiring PCA9685 | Jumper slipped onto the 6-pin logic header's `V+` pin (right beside `VCC`), backfeeding `5.0 V` into Pico `3V3` | Immediately flip SPST kill switch OFF. Leave the 6-pin header's `V+` pin completely unconnected; wire `3V3(OUT)` only to `VCC` and feed servo power only via the 2-pin `V+` screw terminal. |
| **Eye stops halfway / parks near center** during saccades | PWM cut (`release_all()`) too early (`40–70 ms`) before `MG90S` finishes a full swing | Use `travel_time_ms(delta_us) = max(140, int(abs(delta_us) * 0.25) + 40)` from actual pulse-width delta so PWM stays active until travel finishes, and only release on quiet holds `>= 800 ms`. |
| **Servo buzzes / heats** at endstop | Mechanical bind or over-travel | Immediately back off **`20–30 µs`** (`b` in `eyeball_zero.py`) toward `1500 µs` in `servo-limits.json`; verify silence under active PWM with `eye_saccades.hold_stops()`. |
| **Inverted lid or yaw direction** | Mirrored horn or opposite mount | Flip `"invert": true` for that channel in `servo-limits.json` (or enter `inv` during `eyeball_zero.limits()` — resets safely to `1500 µs` and flips live `+` direction) instead of editing coupling math. |
| **`OSError: [Errno 5] EIO`** on I2C | Wrong pins, unpowered `VCC`, or missing common `GND` | Run `i2c.scan()` for `0x40` (`64`); verify PCA9685 `VCC` is `3.3 V` (not `5 V`), `GND` tied, `SDA`/`SCL` on `GP4`/`GP5` (Adafruit 815 already has onboard `10 kΩ` pull-ups and onboard `OE` pull-down). |
