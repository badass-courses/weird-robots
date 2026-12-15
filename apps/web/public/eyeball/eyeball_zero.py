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
