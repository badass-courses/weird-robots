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
