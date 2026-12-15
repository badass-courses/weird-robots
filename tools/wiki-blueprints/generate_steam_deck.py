#!/usr/bin/env python3
"""Generate Mode B light+dark blueprint SVG for weirdrobots.com/steam-deck."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import blueprint_kit

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "tools/idea-blueprints"))

from common import (  # noqa: E402
    INK,
    PAPER,
    PX_SW,
    block_box,
    new_idea_fig,
    panel_divider,
    panel_header,
    to_light_and_dark,
)

OUT_DIR = REPO_ROOT / "apps/web/public/blueprints"
VALIDATOR = Path(blueprint_kit.__file__).with_name("validate_blueprint.py")


def build_steam_deck() -> str:
    fig = new_idea_fig(
        sid="wbsd",
        fig_code="CTRL 01",
        title="STEAM DECK · HANDHELD ROBOT CONTROLLER & FIELD COCKPIT",
        right_tag="STEAMOS LINUX · 16+ INPUTS · 7 IN HUD",
        desc="Two-panel schematic of Valve Steam Deck as a field robot controller: Panel A front control surface showing 7-inch touchscreen live HUD, dual capacitive thumbsticks, dual 32.5 mm haptic trackpads, analog triggers, 6-axis gyro, and rear L4/L5/R4/R5 dead-man grip paddles; Panel B SteamOS transport stack bridging Browser Gamepad API, 50 Hz UDP, ROS 2/MAVLink, and USB-C serial to rovers, legs, ROVs, and arms.",
        spec_line="VALVE STEAM DECK (LCD 400 NIT / OLED 1000 NIT) · 16 GB LPDDR5 · DUAL STICKS + HAPTIC TRACKPADS + 6-AXIS IMU + 4 REAR PADDLES",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "CONTROL SURFACE & LIVE HUD"))

    # Outer Steam Deck handheld body silhouette (x=54..432, y=132..252)
    body_d = (
        "M82,134 L404,134 L430,156 L430,236 L404,254 L360,254 L346,240 "
        "L140,240 L126,254 L82,254 L56,236 L56,156 Z"
    )
    fig.add(
        fig.path(body_d, PX_SW["outline"], PAPER),
        # Central 7" / 7.4" 1280x800 touchscreen HUD
        fig.rect(162, 146, 162, 84, PX_SW["outline"], PAPER),
        fig.rect(168, 152, 150, 72, PX_SW["thin"], PAPER, dash="hidden"),
        fig.text(243, 174, "7-IN LIVE HUD", 9.5, 700, "middle"),
        fig.text(243, 189, "CAM · LIDAR · V/A", 9.0, 400, "middle"),
        fig.text(243, 206, "1280x800 TOUCH", 9.0, 400, "middle"),
        # Left controls: D-pad, capacitive stick, 32.5mm haptic trackpad
        fig.rect(72, 152, 22, 8, PX_SW["med"], PAPER),
        fig.rect(79, 145, 8, 22, PX_SW["med"], PAPER),
        fig.circle(118, 162, 12, PX_SW["outline"], PAPER),
        fig.circle(118, 162, 4, PX_SW["thin"], INK),
        fig.rect(104, 186, 28, 28, PX_SW["med"], PAPER),
        fig.text(118, 203, "TP", 9.0, 700, "middle"),
        # Right controls: capacitive stick, ABXY cluster, 32.5mm haptic trackpad
        fig.circle(368, 162, 12, PX_SW["outline"], PAPER),
        fig.circle(368, 162, 4, PX_SW["thin"], INK),
        fig.circle(404, 152, 4.0, PX_SW["med"], PAPER),
        fig.circle(404, 168, 4.0, PX_SW["med"], PAPER),
        fig.circle(396, 160, 4.0, PX_SW["med"], PAPER),
        fig.circle(412, 160, 4.0, PX_SW["med"], PAPER),
        fig.rect(354, 186, 28, 28, PX_SW["med"], PAPER),
        fig.text(368, 203, "TP", 9.0, 700, "middle"),
        # Top analog trigger / bumper tabs + USB-C port
        fig.rect(82, 126, 46, 8, PX_SW["med"], INK),
        fig.rect(358, 126, 46, 8, PX_SW["med"], INK),
        fig.rect(233, 128, 20, 6, PX_SW["thin"], PAPER),
        # Callout labels above & below body
        fig.text(105, 114, "L1/L2 + STICK", 9.0, 700, "middle"),
        fig.text(243, 114, "USB-C + 6-AXIS IMU", 9.0, 700, "middle"),
        fig.text(381, 114, "R1/R2 + STICK", 9.0, 700, "middle"),
        # Rear grip paddle dashed indicators (L4/L5 & R4/R5)
        fig.rect(136, 256, 78, 18, PX_SW["thin"], PAPER, dash="hidden"),
        fig.text(175, 268, "REAR L4/L5", 9.0, 700, "middle"),
        fig.rect(272, 256, 78, 18, PX_SW["thin"], PAPER, dash="hidden"),
        fig.text(311, 268, "REAR R4/R5", 9.0, 700, "middle"),
        fig.text(243, 294, "HOLD REAR PADDLE = SOFTWARE DEAD-MAN ENABLE", 9.0, 700, "middle"),
    )

    # Panel B: SteamOS Linux transport stack
    fig.add(panel_header(fig, 476.0, 82.0, "B", "STEAMOS FIELD TRANSPORT STACK"))
    fig.add(
        block_box(fig, 488, 106, 134, 146, "STEAM DECK", "STEAMOS LINUX"),
        block_box(fig, 660, 106, 182, 40, "WEB COCKPIT / WS", "MOSS · ELECTROPUP"),
        block_box(fig, 660, 159, 182, 40, "50 Hz UDP / MAVLINK", "MOCHI · ROVs · DRONES"),
        block_box(fig, 660, 212, 182, 40, "USB-C SERIAL / CAN", "EYEBALL · PAROL6 · CNC"),
        fig.signal_arrow(622, 126, 660, 126, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(622, 179, 660, 179, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(622, 232, 660, 232, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(665, 278, "WI-FI 6E / TAILSCALE · USB-C ETHERNET TETHER", 9.0, 700, "middle"),
        fig.text(665, 294, "PAIR WITH PHYSICAL E-STOP ON LITHIUM ROBOTS", 9.0, 400, "middle"),
    )
    return fig.render()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    adaptive = build_steam_deck()

    cache_base = Path(os.environ.get("TMPDIR") or (Path.home() / ".cache"))
    cache_base.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="wiki-bp-check-", dir=cache_base))
    try:
        tmp_file = tmp_dir / "steam-deck-controller.svg"
        tmp_file.write_text(adaptive, encoding="utf-8")
        if VALIDATOR.exists():
            res = subprocess.run(
                [sys.executable, str(VALIDATOR), "--mode", "figure", str(tmp_file)],
                text=True,
                capture_output=True,
            )
            print(res.stdout)
            if res.stderr:
                print(res.stderr, file=sys.stderr)
            if res.returncode != 0:
                sys.exit(res.returncode)
        light_svg, dark_svg = to_light_and_dark(adaptive)
        (OUT_DIR / "steam-deck-controller.svg").write_text(light_svg, encoding="utf-8")
        (OUT_DIR / "steam-deck-controller-dark.svg").write_text(dark_svg, encoding="utf-8")
        print(f"Wrote steam-deck-controller light+dark SVGs to {OUT_DIR}")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
