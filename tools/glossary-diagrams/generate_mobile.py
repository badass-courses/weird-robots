#!/usr/bin/env python3
"""Generate 9 Mode B mobile portrait (420 px wide) technical blueprint SVGs.

Companion vertically stacked portrait plates for every multi-panel horizontal
figure on weirdrobots.com, wired via zero-JS <picture> media queries:
  <picture>
    <source media="(max-width: 639.98px)" srcset="...-mobile.svg" />
    <img src="....svg" alt="..." />
  </picture>

All 9 plates use BlueprintFigure(width=420, height=H), adaptive_style(),
unique sid prefixes, strict #000/#fff monochrome presentation attributes, and
typography >= 10.0 px for 1:1 legibility on a 390 px phone viewport.
"""
from __future__ import annotations

import math
from pathlib import Path

from blueprint_kit import (
    INK,
    PAPER,
    PX_SW,
    BlueprintFigure,
    annular_arc_path,
    circle_intersect,
    polar,
)

OUT_DIR = Path(__file__).resolve().parent / "out"
W = 420


def _arc_path(
    cx: float,
    cy: float,
    r: float,
    a0_deg: float,
    a1_deg: float,
) -> str:
    """Open SVG arc path from a0_deg to a1_deg (math degrees: 0=+X, 90=-Y)."""
    p0 = polar(cx, cy, r, a0_deg)
    p1 = polar(cx, cy, r, a1_deg)
    sweep = 0 if a1_deg > a0_deg else 1
    large = 1 if abs(a1_deg - a0_deg) > 180.0 else 0
    return f"M{p0[0]:.1f},{p0[1]:.1f} A{r:.1f},{r:.1f} 0 {large} {sweep} {p1[0]:.1f},{p1[1]:.1f}"


def _sector_path(
    cx: float,
    cy: float,
    r: float,
    a0_deg: float,
    a1_deg: float,
) -> str:
    """Closed circular pie sector from a0_deg CCW to a1_deg (math degrees)."""
    p0 = polar(cx, cy, r, a0_deg)
    p1 = polar(cx, cy, r, a1_deg)
    sweep_deg = (a1_deg - a0_deg) % 360.0
    large = 1 if sweep_deg > 180.0 else 0
    return (
        f"M{cx:.1f},{cy:.1f} L{p0[0]:.1f},{p0[1]:.1f} "
        f"A{r:.1f},{r:.1f} 0 {large} 0 {p1[0]:.1f},{p1[1]:.1f} Z"
    )


def _circle_intersect_top(
    p0: tuple[float, float],
    r0: float,
    p1: tuple[float, float],
    r1: float,
) -> tuple[float, float]:
    """Return the intersection of two circles with the smaller SVG y (visually higher)."""
    c1 = circle_intersect(p0, r0, p1, r1, upper=True)
    c2 = circle_intersect(p0, r0, p1, r1, upper=False)
    return c1 if c1[1] <= c2[1] else c2


def _pin(fig: BlueprintFigure, x: float, y: float, r: float = 3.2) -> str:
    return fig.circle(x, y, r, PX_SW["med"], PAPER) + fig.circle(x, y, 1.1, 0, INK, "none")


def _ground_triangle(fig: BlueprintFigure, cx: float, cy: float, w: float = 16.0, h: float = 11.0) -> str:
    """Classic kinematic grounded pin base triangle with 45 deg hatch strip underneath."""
    base_y = cy + h
    return "\n".join(
        [
            fig.path(
                f"M{cx:.1f},{cy:.1f} L{cx - w / 2:.1f},{base_y:.1f} H{cx + w / 2:.1f} Z",
                PX_SW["med"],
                PAPER,
            ),
            fig.hatched_rect(cx - w / 2 - 3.0, base_y, w + 6.0, 6.0, "HATCH45", PX_SW["thin"]),
            fig.line(cx - w / 2 - 4.0, base_y, cx + w / 2 + 4.0, base_y, PX_SW["outline"]),
            _pin(fig, cx, cy, 3.2),
        ]
    )


def _servo_bus_lead(fig: BlueprintFigure, x1: float, x2: float, y: float) -> str:
    """Distinct 3-conductor servo bus (PWM / V+ / GND) with triple diagonal conductor slashes."""
    mx = (x1 + x2) / 2.0 - 2.0
    return "\n".join(
        [
            fig.signal_arrow(x1, y, x2, y, PX_SW["outline"], marker="OPEN_ARROW"),
            fig.line(mx - 8.0, y + 4.5, mx - 2.0, y - 4.5, PX_SW["thin"]),
            fig.line(mx - 3.0, y + 4.5, mx + 3.0, y - 4.5, PX_SW["thin"]),
            fig.line(mx + 2.0, y + 4.5, mx + 8.0, y - 4.5, PX_SW["thin"]),
        ]
    )


# =============================================================================
# 1. class-1-overview-mobile.svg (420 x 876)
# =============================================================================
def build_class_1_overview_mobile() -> str:
    h = 876
    fig = BlueprintFigure(
        sid="c1m",
        width=W,
        height=h,
        fig_code="FIG C1",
        title="CLASS 1: 2D \u2192 2.5D \u2192 3D RIGS",
        right_tag="",
        desc=(
            "Mobile portrait three-stage architectural progression of the three Class 1 physical cardboard rigs: "
            "1.1 2D four-bar crank-rocker loop (100/30/90/70 mm, measured rocker swing), "
            "1.2 2.5D steered ping-pong ball eye (40 mm ball behind 34 mm window with 30-54-30 parallelogram, +/-35 deg yaw), "
            "and 1.3 3D concentric blink lid (40 mm ball on X-stand with R23..R25 lid, 65 deg blink, +3.0 mm gap), "
            "mapped to the real 4-servo eye."
        ),
        spec_lines=[
            ("THREE CARD RIGS IN ONE AFTERNOON \u00b7 1:1 LETTER / A4 SHEETS", 10.0, 700),
            ("THEN CLASS 2 ADDS SERVOS & PRINTED TOLERANCES", 10.0, 400),
        ],
    )

    px = 28.0
    pw = 364.0
    ph = 224.0
    gap = 32.0
    y0s = [60.0, 60.0 + ph + gap, 60.0 + 2.0 * (ph + gap)]  # 60, 316, 572 -> bottom 796

    for py in y0s:
        map_y = py + ph - 28.0
        fig.add(
            fig.rect(px, py, pw, ph, PX_SW["med"], PAPER),
            fig.line(px, py + 28.0, px + pw, py + 28.0, PX_SW["hair"]),
            fig.line(px, map_y, px + pw, map_y, PX_SW["thin"]),
        )

    # Vertical progression arrows between stages
    for gy in (y0s[0] + ph, y0s[1] + ph):
        fig.add(
            fig.signal_arrow(W / 2.0, gy + 5.0, W / 2.0, gy + gap - 5.0, PX_SW["outline"], marker="OPEN_ARROW"),
        )

    # -------------------------------------------------------------------------
    # PANEL 1.1: 2D FOUR-BAR LINKAGE (100 / 30 / 90 / 70 mm)
    # -------------------------------------------------------------------------
    p1y = y0s[0]
    map1_y = p1y + ph - 28.0
    fig.add(
        fig.badge(px + 8.0, p1y + 5.0, "1.1", 34.0, 18.0, 10.5),
        fig.text(px + 50.0, p1y + 18.0, "2D PLANAR LOOP \u00b7 FOUR-BAR", 10.5, 700, "start"),
    )

    s1 = 1.20
    d_mm, a_mm, b_mm, c_mm = 100.0, 30.0, 90.0, 70.0
    o2 = (px + 74.0, p1y + 146.0)
    o4 = (o2[0] + d_mm * s1, o2[1])
    a_r, b_r, c_r = a_mm * s1, b_mm * s1, c_mm * s1

    trace_pts = []
    for deg in range(0, 360, 4):
        pa = polar(o2[0], o2[1], a_r, float(deg))
        pb = _circle_intersect_top(pa, b_r, o4, c_r)
        trace_pts.append(((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0))
    trace_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in trace_pts) + " Z"

    beta_min = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm + a_mm) ** 2) / (2 * d_mm * c_mm)))
    beta_max = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm - a_mm) ** 2) / (2 * d_mm * c_mm)))
    ang_r1 = 180.0 - beta_min  # 92.05 deg
    ang_r2 = 180.0 - beta_max  # 143.82 deg
    r_b1 = polar(o4[0], o4[1], c_r, ang_r1)
    r_b2 = polar(o4[0], o4[1], c_r, ang_r2)

    pa_cur = polar(o2[0], o2[1], a_r, 62.0)
    pb_cur = _circle_intersect_top(pa_cur, b_r, o4, c_r)

    fig.add(
        fig.line(o2[0] - 48.0, o2[1], o4[0] + 18.0, o4[1], PX_SW["hair"], "centre"),
        fig.circle(o2[0], o2[1], a_r, PX_SW["thin"], "none", dash="fine"),
        fig.line(o4[0], o4[1], r_b1[0], r_b1[1], PX_SW["hair"], "fine"),
        fig.line(o4[0], o4[1], r_b2[0], r_b2[1], PX_SW["hair"], "fine"),
        fig.rotary_arc(o4[0], o4[1], c_r + 10.0, ang_r1, ang_r2, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.path(trace_d, PX_SW["med"], "none", dash="trace"),
        fig.line(o2[0], o2[1], pa_cur[0], pa_cur[1], PX_SW["heavy"]),
        fig.line(pa_cur[0], pa_cur[1], pb_cur[0], pb_cur[1], PX_SW["outline"]),
        fig.line(o4[0], o4[1], pb_cur[0], pb_cur[1], PX_SW["outline"]),
        _ground_triangle(fig, o2[0], o2[1], 14.0, 10.0),
        _ground_triangle(fig, o4[0], o4[1], 14.0, 10.0),
        _pin(fig, pa_cur[0], pa_cur[1], 3.2),
        _pin(fig, pb_cur[0], pb_cur[1], 3.2),
        fig.text(o4[0] - 32.0, p1y + 45.0, "?\u00b0", 10.0, 700, "middle"),
        fig.text(o2[0] - a_r - 12.0, o2[1] - 30.0, "360\u00b0", 10.0, 700, "middle"),
        # Clean right-hand spec column
        fig.text(px + 232.0, p1y + 82.0, "100/30/90/70 mm", 10.0, 700, "start"),
        fig.text(px + 232.0, p1y + 102.0, "CRANK-ROCKER", 10.0, 400, "start"),
        fig.text(px + 232.0, p1y + 118.0, "+ COUPLER LOOP", 10.0, 400, "start"),
        fig.text(px + 232.0, p1y + 144.0, "4 STRIPS \u00b7 4 BRADS", 10.0, 400, "start"),
        fig.text(px + 232.0, p1y + 162.0, "SHEET 0", 10.0, 700, "start"),
        fig.text(px + pw / 2.0, map1_y + 18.0, "MAPS TO: SERVO HORN + PUSHROD", 10.0, 700, "middle"),
    )

    # -------------------------------------------------------------------------
    # PANEL 1.2: 2.5D STEERED EYE (Top view Ø40 ball + Ø34 window + 30-54-30)
    # -------------------------------------------------------------------------
    p2y = y0s[1]
    map2_y = p2y + ph - 28.0
    fig.add(
        fig.badge(px + 8.0, p2y + 5.0, "1.2", 34.0, 18.0, 10.5),
        fig.text(px + 50.0, p2y + 18.0, "2.5D HAND-DRIVEN EYE (TOP)", 10.5, 700, "start"),
    )

    s2 = 1.65
    yaw_deg = 22.0
    o_hand = (px + 72.0, p2y + 98.0)
    o_ball = (o_hand[0] + 54.0 * s2, o_hand[1])
    r_ball = 20.0 * s2
    arm_len = 30.0 * s2
    win_half = 17.0 * s2
    fp_x = o_ball[0] + r_ball + 7.0

    arm_ang = -90.0 + yaw_deg
    p_hand_tip = polar(o_hand[0], o_hand[1], arm_len, arm_ang)
    p_ball_tip = polar(o_ball[0], o_ball[1], arm_len, arm_ang)
    p_handle = polar(o_hand[0], o_hand[1], 32.0, 90.0 + yaw_deg)
    p_pupil = polar(o_ball[0], o_ball[1], r_ball, yaw_deg)
    p_gaze_end = polar(o_ball[0], o_ball[1], r_ball + 22.0, yaw_deg)

    fig.add(
        fig.line(px + 18.0, o_ball[1], fp_x + 42.0, o_ball[1], PX_SW["hair"], "centre"),
        fig.rect(fp_x, o_ball[1] - 48.0, 6.5, 48.0 - win_half, PX_SW["outline"], PAPER),
        fig.rect(fp_x, o_ball[1] + win_half, 6.5, 48.0 - win_half, PX_SW["outline"], PAPER),
        fig.circle(o_ball[0], o_ball[1], r_ball, PX_SW["outline"], PAPER),
        fig.circle(p_pupil[0], p_pupil[1], 4.2, 0, INK, "none"),
        fig.signal_arrow(p_pupil[0], p_pupil[1], p_gaze_end[0], p_gaze_end[1], PX_SW["med"], marker="OPEN_ARROW"),
        fig.rotary_arc(o_ball[0], o_ball[1], r_ball + 28.0, -35.0, 35.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.line(o_hand[0], o_hand[1], p_handle[0], p_handle[1], PX_SW["heavy"]),
        fig.line(o_hand[0], o_hand[1], p_hand_tip[0], p_hand_tip[1], PX_SW["outline"]),
        fig.line(o_ball[0], o_ball[1], p_ball_tip[0], p_ball_tip[1], PX_SW["outline"]),
        fig.line(p_hand_tip[0], p_hand_tip[1], p_ball_tip[0], p_ball_tip[1], PX_SW["heavy"]),
        fig.line(p_hand_tip[0], p_hand_tip[1], p_ball_tip[0], p_ball_tip[1], PX_SW["thin"], stroke=PAPER),
        _pin(fig, o_hand[0], o_hand[1], 3.4),
        _pin(fig, o_ball[0], o_ball[1], 3.4),
        _pin(fig, p_hand_tip[0], p_hand_tip[1], 2.8),
        _pin(fig, p_ball_tip[0], p_ball_tip[1], 2.8),
        fig.text(px + 42.0, p2y + 52.0, "LEVER", 10.0, 700, "middle"),
        fig.text(o_ball[0] - 4.0, p2y + 52.0, "\u00d840 BALL", 10.0, 700, "middle"),
        fig.text(fp_x + 4.0, p2y + 44.0, "\u00d834", 10.0, 700, "middle"),
        fig.text(fp_x + 38.0, p2y + 132.0, "\u00b135\u00b0", 10.0, 700, "start"),
        fig.text((p_hand_tip[0] + p_ball_tip[0]) / 2.0, p2y + 166.0, "30\u201354\u201330 STRAW", 10.0, 700, "middle"),
        fig.text(px + pw - 14.0, p2y + 166.0, "1:1 YAW \u00b7 SH 1", 10.0, 400, "end"),
        fig.text(px + pw / 2.0, p2y + 186.0, "PARALLELOGRAM YAW + WINDOW MASK", 10.0, 400, "middle"),
        fig.text(px + pw / 2.0, map2_y + 18.0, "MAPS TO: REAR-DRIVEN YAW", 10.0, 700, "middle"),
    )

    # -------------------------------------------------------------------------
    # PANEL 1.3: 3D CONCENTRIC BLINKING LID (Side view Ø40 ball + R23..R25 lid)
    # -------------------------------------------------------------------------
    p3y = y0s[2]
    map3_y = p3y + ph - 28.0
    fig.add(
        fig.badge(px + 8.0, p3y + 5.0, "1.3", 34.0, 18.0, 10.5),
        fig.text(px + 50.0, p3y + 18.0, "3D BLINKING LID (SIDE VIEW)", 10.5, 700, "start"),
    )

    s3 = 2.0
    c3x, c3y = px + 132.0, p3y + 112.0
    r3_ball = 20.0 * s3     # 40.0
    r3_in = 23.0 * s3       # 46.0
    r3_out = 25.0 * s3      # 50.0
    base_y = p3y + 168.0

    open_lid_d = annular_arc_path(c3x, c3y, r3_in, r3_out, 28.0, 118.0)
    closed_lid_d = annular_arc_path(c3x, c3y, r3_in, r3_out, -37.0, 53.0)
    tail_p = polar(c3x, c3y, r3_out, 118.0)
    tail_end = polar(c3x, c3y, r3_out + 18.0, 145.0)
    stand_left = (c3x - 24.0, base_y)
    stand_right = (c3x + 24.0, base_y)
    cradle_l = polar(c3x, c3y, r3_ball, -125.0)
    cradle_r = polar(c3x, c3y, r3_ball, -55.0)
    gap3_pt = polar(c3x, c3y, (r3_ball + r3_in) / 2.0, 62.0)

    fig.add(
        fig.line(c3x - 62.0, c3y, c3x + 70.0, c3y, PX_SW["hair"], "centre"),
        fig.line(c3x, c3y - 60.0, c3x, base_y + 2.0, PX_SW["hair"], "centre"),
        fig.path(
            f"M{stand_left[0]:.1f},{stand_left[1]:.1f} L{cradle_l[0]:.1f},{cradle_l[1]:.1f} "
            f"A{r3_ball:.1f},{r3_ball:.1f} 0 0 0 {cradle_r[0]:.1f},{cradle_r[1]:.1f} "
            f"L{stand_right[0]:.1f},{stand_right[1]:.1f} Z",
            PX_SW["med"],
            PAPER,
        ),
        fig.line(c3x, c3y + r3_ball, c3x, base_y, PX_SW["thin"], "fine"),
        fig.line(px + 54.0, base_y, px + 210.0, base_y, PX_SW["outline"]),
        fig.circle(c3x, c3y, r3_ball, PX_SW["outline"], PAPER),
        fig.path(_arc_path(c3x, c3y, r3_ball, -16.0, 16.0), PX_SW["heavy"], "none"),
        fig.path(closed_lid_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_lid_d, PX_SW["outline"], PAPER),
        fig.line(tail_p[0], tail_p[1], tail_end[0], tail_end[1], PX_SW["med"]),
        fig.pivot(c3x, c3y, r_outer=6.0, cross_half=9.5),
        fig.rotary_arc(c3x, c3y, r3_out + 12.0, -37.0, 28.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(c3x - 56.0, p3y + 56.0, "R23..R25", 10.0, 700, "middle"),
        fig.leader(
            gap3_pt[0],
            gap3_pt[1],
            px + 224.0,
            p3y + 54.0,
            10.0,
            [("+3.0 mm GAP", 10.0, 700), ("UNIFORM", 10.0, 400)],
            line_step=14.0,
        ),
        fig.text(px + 234.0, c3y + 2.0, "65\u00b0 BLINK", 10.0, 700, "start"),
        fig.text(px + 234.0, c3y + 20.0, "\u00d840 ON X-STAND", 10.0, 400, "start"),
        fig.text(px + 234.0, c3y + 38.0, "COAXIAL SKEWER", 10.0, 400, "start"),
        fig.text(px + 234.0, c3y + 56.0, "SHEET 2", 10.0, 700, "start"),
        fig.text(px + pw / 2.0, map3_y + 18.0, "MAPS TO: SHARED-ORIGIN EYELID", 10.0, 700, "middle"),
    )

    return fig.render()


# =============================================================================
# 2. glossary-brownout-mobile.svg (420 x 654)
# =============================================================================
def build_glossary_brownout_mobile() -> str:
    h = 654
    fig = BlueprintFigure(
        sid="gbrm",
        width=W,
        height=h,
        fig_code="GLOS 06",
        title="SERVO BROWNOUT \u00b7 RAIL SAG VS ISOLATED",
        right_tag="",
        desc=(
            "Mobile portrait two-panel electrical schematic and voltage waveform comparison: "
            "Panel A shows a shared USB 5 V rail sagging below the ~3.0-4.3 V MCU brownout threshold during a 2-4 A 4-servo blink burst, causing an MCU reset; "
            "Panel B shows an isolated 5.0 V >= 4 A servo supply with a 1000 uF bulk capacitor holding ripple under 0.2 V while MCU 3.3 V logic stays flat over common GND."
        ),
        spec_lines=[
            ("4 \u00d7 MG90S BLINK BURST = 2\u20134 A \u00b7 KEEP SERVO V+ OFF USB", 10.0, 700),
            ("PLACE 1000 \u00b5F BULK CAP AT PCA9685 V+ TERMINAL", 10.0, 400),
        ],
    )

    div_y = 318.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    pw_w = 306.0
    ax0 = 76.0

    # --- PANEL A: SHARED USB 5 V (RESETS MCU) ---
    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "SHARED USB 5 V (RESETS MCU)", 10.5, 700, "start"),
    )

    sy_a = 100.0
    fig.add(
        fig.rect(28.0, 86.0, 72.0, 28.0, PX_SW["outline"], PAPER),
        fig.text(64.0, 104.0, "USB 5 V", 10.0, 700, "middle"),
        fig.line(100.0, sy_a, 294.0, sy_a, PX_SW["heavy"]),
        fig.circle(178.0, sy_a, 3.0, 0, INK, "none"),
        fig.line(178.0, sy_a, 178.0, 114.0, PX_SW["med"]),
        fig.rect(136.0, 114.0, 84.0, 22.0, PX_SW["med"], PAPER),
        fig.text(178.0, 129.0, "MCU 3.3 V", 10.0, 700, "middle"),
        fig.rect(294.0, 86.0, 98.0, 28.0, PX_SW["outline"], PAPER),
        fig.text(343.0, 104.0, "4\u00d7 SERVOS", 10.0, 700, "middle"),
        fig.text(238.0, 92.0, "2\u20134 A SPIKE", 10.0, 700, "middle"),
    )

    def v_to_ya(volts: float) -> float:
        return 260.0 - (volts - 2.0) * 32.0

    ya_5v = v_to_ya(5.0)    # 164.0
    ya_bo = v_to_ya(3.8)    # 202.4
    ya_bot = 264.0
    ya_top = 148.0

    def ax_t(u: float) -> float:
        return ax0 + u * pw_w

    sag_pts = [
        (ax_t(0.00), ya_5v),
        (ax_t(0.16), ya_5v),
        (ax_t(0.21), v_to_ya(2.65)),
        (ax_t(0.28), v_to_ya(2.55)),
        (ax_t(0.37), v_to_ya(2.90)),
        (ax_t(0.44), v_to_ya(3.80)),
        (ax_t(0.51), ya_5v),
        (ax_t(1.00), ya_5v),
    ]
    sag_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sag_pts)
    u_dn = 0.16 + 0.05 * (5.0 - 3.8) / (5.0 - 2.65)
    dip_pts = [
        (ax_t(u_dn), ya_bo),
        (ax_t(0.21), v_to_ya(2.65)),
        (ax_t(0.28), v_to_ya(2.55)),
        (ax_t(0.37), v_to_ya(2.90)),
        (ax_t(0.44), ya_bo),
    ]
    dip_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in dip_pts) + " Z"

    fig.add(
        fig.signal_arrow(ax0, ya_bot, ax0, ya_top, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(ax0, ya_bot, ax0 + pw_w + 10.0, ya_bot, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(ax0 - 4.0, ya_5v, ax0, ya_5v, PX_SW["thin"]),
        fig.text(ax0 - 6.0, ya_5v + 3.5, "5.0 V", 10.0, 700, "end"),
        fig.line(ax0 - 4.0, ya_bo, ax0, ya_bo, PX_SW["thin"]),
        fig.text(ax0 - 6.0, ya_bo + 3.5, "3.8 V", 10.0, 400, "end"),
        fig.line(ax0 - 4.0, v_to_ya(2.5), ax0, v_to_ya(2.5), PX_SW["thin"]),
        fig.text(ax0 - 6.0, v_to_ya(2.5) + 3.5, "2.5 V", 10.0, 400, "end"),
        fig.line(ax0, ya_bo, ax0 + pw_w, ya_bo, PX_SW["med"], "hidden"),
        fig.text(ax_t(0.55), ya_bo - 7.0, "BROWNOUT (~3.0\u20134.3 V)", 10.0, 700, "start"),
        fig.path(dip_d, PX_SW["thin"], "HATCH45", "none"),
        fig.path(sag_d, PX_SW["heavy"], "none"),
        fig.fault_badge(216.0, 224.0, "MCU RESET \u00b7 FAULT", w=176.0, h=24.0, size=10.0, band_w=26.0),
        fig.text(28.0, 294.0, "BLINK BURST SAGS SHARED RAIL", 10.0, 400, "start"),
        fig.text(ax0 + pw_w + 8.0, 294.0, "TIME (ms)", 10.0, 700, "end"),
    )

    # --- PANEL B: ISOLATED 5.0 V >= 4 A + 1000 uF CAP ---
    pb = div_y
    fig.add(
        fig.badge(26.0, pb + 10.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, pb + 23.0, "ISOLATED 5.0 V \u2265 4 A + 1000 \u00b5F", 10.5, 700, "start"),
    )

    sb_y = pb + 50.0
    cap_x = 272.0
    fig.add(
        fig.rect(28.0, sb_y - 12.0, 44.0, 24.0, PX_SW["med"], PAPER),
        fig.text(50.0, sb_y + 3.5, "USB", 10.0, 700, "middle"),
        fig.line(72.0, sb_y, 86.0, sb_y, PX_SW["med"]),
        fig.rect(86.0, sb_y - 12.0, 48.0, 24.0, PX_SW["med"], PAPER),
        fig.text(110.0, sb_y + 3.5, "MCU", 10.0, 700, "middle"),
        fig.rect(152.0, sb_y - 12.0, 78.0, 24.0, PX_SW["outline"], PAPER),
        fig.text(191.0, sb_y + 3.5, "5V \u2265 4A", 10.0, 700, "middle"),
        fig.line(230.0, sb_y, 326.0, sb_y, PX_SW["heavy"]),
        fig.rect(326.0, sb_y - 12.0, 68.0, 24.0, PX_SW["outline"], PAPER),
        fig.text(360.0, sb_y + 3.5, "PCA9685", 10.0, 700, "middle"),
        # Common GND bus
        fig.line(110.0, sb_y + 12.0, 110.0, sb_y + 32.0, PX_SW["thin"], "fine"),
        fig.line(110.0, sb_y + 32.0, 360.0, sb_y + 32.0, PX_SW["med"], "fine"),
        fig.line(360.0, sb_y + 12.0, 360.0, sb_y + 32.0, PX_SW["thin"], "fine"),
        fig.circle(110.0, sb_y + 32.0, 2.5, 0, INK, "none"),
        fig.circle(360.0, sb_y + 32.0, 2.5, 0, INK, "none"),
        # Bulk 1000 uF capacitor
        fig.circle(cap_x, sb_y, 2.6, 0, INK, "none"),
        fig.circle(cap_x, sb_y + 32.0, 2.6, 0, INK, "none"),
        fig.line(cap_x, sb_y, cap_x, sb_y + 11.0, PX_SW["outline"]),
        fig.line(cap_x - 8.0, sb_y + 11.0, cap_x + 8.0, sb_y + 11.0, PX_SW["heavy"]),
        fig.path(
            f"M{cap_x - 8.0:.1f},{sb_y + 21.0:.1f} Q{cap_x:.1f},{sb_y + 16.0:.1f} {cap_x + 8.0:.1f},{sb_y + 21.0:.1f}",
            PX_SW["outline"],
            "none",
        ),
        fig.line(cap_x, sb_y + 19.0, cap_x, sb_y + 32.0, PX_SW["outline"]),
        fig.text(cap_x - 11.0, sb_y + 11.0, "+", 10.0, 700, "end"),
        fig.text(cap_x + 11.0, sb_y + 21.0, "1000\u00b5F", 10.0, 700, "start"),
        fig.text(182.0, sb_y + 46.0, "COMMON GND ONLY", 10.0, 700, "middle"),
    )

    def v_to_yb(volts: float) -> float:
        return pb + 214.0 - (volts - 2.0) * 32.0

    yb_5v = v_to_yb(5.0)    # pb + 118
    yb_bo = v_to_yb(3.8)    # pb + 156.4
    yb_3v3 = v_to_yb(3.3)   # pb + 172.4
    yb_bot = pb + 218.0
    yb_top = pb + 102.0

    ok_pts = [
        (ax_t(0.00), yb_5v),
        (ax_t(0.20), yb_5v),
        (ax_t(0.26), v_to_yb(4.82)),
        (ax_t(0.36), v_to_yb(4.86)),
        (ax_t(0.46), yb_5v),
        (ax_t(1.00), yb_5v),
    ]
    ok_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in ok_pts)

    fig.add(
        fig.signal_arrow(ax0, yb_bot, ax0, yb_top, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(ax0, yb_bot, ax0 + pw_w + 10.0, yb_bot, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(ax0 - 4.0, yb_5v, ax0, yb_5v, PX_SW["thin"]),
        fig.text(ax0 - 6.0, yb_5v + 3.5, "5.0 V", 10.0, 700, "end"),
        fig.line(ax0 - 4.0, yb_bo, ax0, yb_bo, PX_SW["thin"]),
        fig.text(ax0 - 6.0, yb_bo + 3.5, "3.8 V", 10.0, 400, "end"),
        fig.line(ax0 - 4.0, yb_3v3, ax0, yb_3v3, PX_SW["thin"]),
        fig.text(ax0 - 6.0, yb_3v3 + 3.5, "3.3 V", 10.0, 700, "end"),
        fig.line(ax0, yb_bo, ax0 + pw_w, yb_bo, PX_SW["hair"], "hidden"),
        fig.path(ok_d, PX_SW["heavy"], "none"),
        fig.text(ax_t(0.32), yb_5v + 20.0, "< 0.2 V RIPPLE (4 A BURST)", 10.0, 700, "start"),
        fig.text(ax_t(0.76), yb_5v - 8.0, "SERVO 5.0 V", 10.0, 700, "middle"),
        fig.line(ax0, yb_3v3, ax0 + pw_w, yb_3v3, PX_SW["outline"]),
        fig.text(ax_t(0.54), yb_3v3 + 20.0, "MCU 3.3 V LOGIC \u00b7 ROCK FLAT", 10.0, 700, "middle"),
        fig.text(28.0, pb + 246.0, "BULK CAP ABSORBS TRANSIENT", 10.0, 400, "start"),
        fig.text(ax0 + pw_w + 8.0, pb + 246.0, "TIME (ms)", 10.0, 700, "end"),
    )

    return fig.render()


# =============================================================================
# 3. glossary-concentric-pivot-mobile.svg (420 x 654)
# =============================================================================
def build_glossary_concentric_pivot_mobile() -> str:
    h = 654
    fig = BlueprintFigure(
        sid="gcnm",
        width=W,
        height=h,
        fig_code="GLOS 04",
        title="CONCENTRIC PIVOT \u00b7 SHARED VS OFFSET",
        right_tag="",
        desc=(
            "Mobile portrait two-panel side elevation of the 40 mm eyeball (R20) and R23..R25 eyelid shell: "
            "Panel A shows coaxial shared origin (0,0) maintaining a constant +3.0 mm radial gap across the full 65 deg blink sweep; "
            "Panel B shows a -5.0 mm aft pivot offset causing the clearance to balloon to +8.0 mm while the front rim dives -2.0 mm into the ball."
        ),
        spec_lines=[
            ("CONCENTRIC RADII KEEP GAP CONSTANT AT EVERY ANGLE", 10.0, 700),
            ("EVEN 5 MM OFFSET RUINS A 3 MM CLEARANCE \u00b7 2.2 PX/MM", 10.0, 400),
        ],
    )

    div_y = 318.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    sc = 2.2
    r_ball = 20.0 * sc   # 44.0 px
    r_in = 23.0 * sc     # 50.6 px
    r_out = 25.0 * sc    # 55.0 px
    off_px = 5.0 * sc    # 11.0 px

    # --- PANEL A: SHARED ORIGIN (0, 0) ---
    cax, cay = 132.0, 188.0
    open_a = annular_arc_path(cax, cay, r_in, r_out, 28.0, 155.0)
    closed_a = annular_arc_path(cax, cay, r_in, r_out, -37.0, 90.0)
    gap_top_pt = polar(cax, cay, (r_ball + r_in) / 2.0, 90.0)
    gap_front_pt = polar(cax, cay, (r_ball + r_in) / 2.0, -24.0)

    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "SHARED ORIGIN (0, 0) \u00b7 EVEN GAP", 10.5, 700, "start"),
        fig.line(cax - r_out - 14.0, cay, cax + r_out + 24.0, cay, PX_SW["hair"], "centre"),
        fig.line(cax, cay - r_out - 14.0, cax, cay + r_out + 12.0, PX_SW["hair"], "centre"),
        fig.circle(cax, cay, r_ball, PX_SW["outline"], PAPER),
        fig.path(_arc_path(cax, cay, r_ball, -15.0, 15.0), PX_SW["heavy"], "none"),
        fig.path(closed_a, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_a, PX_SW["outline"], PAPER),
        fig.pivot(cax, cay, r_outer=6.0, cross_half=9.5),
        fig.rotary_arc(cax, cay, r_out + 12.0, -37.0, 28.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(cax + r_out + 20.0, cay + 14.0, "65\u00b0", 10.0, 700, "start"),
        fig.text(cax + r_out + 20.0, cay + 28.0, "BLINK", 10.0, 400, "start"),
        fig.leader(
            gap_top_pt[0],
            gap_top_pt[1],
            218.0,
            106.0,
            12.0,
            [("+3.0 mm GAP", 10.0, 700), ("CONSTANT EVERYWHERE", 10.0, 400)],
            line_step=14.5,
        ),
        fig.leader(
            gap_front_pt[0],
            gap_front_pt[1],
            218.0,
            246.0,
            12.0,
            [("+3.0 mm FRONT GAP", 10.0, 700), ("CLEARS FULL SWEEP", 10.0, 400)],
            line_step=14.5,
        ),
        fig.text(cax - 44.0, 118.0, "R23..R25", 10.0, 700, "end"),
        fig.text(cax - 36.0, 254.0, "\u00d840 (R20)", 10.0, 400, "end"),
        fig.text(W / 2.0, 300.0, "BALL CENTER & LID SKEWER COAXIAL", 10.0, 400, "middle"),
    )

    # --- PANEL B: OFFSET PIVOT (-5.0 mm AFT) ---
    cbx, cby = 178.0, 456.0
    pbx = cbx - off_px

    open_b = annular_arc_path(pbx, cby, r_in, r_out, 18.0, 185.0)
    closed_b = annular_arc_path(pbx, cby, r_in, r_out, -47.0, 120.0)
    p_int_hi = _circle_intersect_top((cbx, cby), r_ball, (pbx, cby), r_in)
    c_both = (
        circle_intersect((cbx, cby), r_ball, (pbx, cby), r_in, upper=True),
        circle_intersect((cbx, cby), r_ball, (pbx, cby), r_in, upper=False),
    )
    p_int_lo = c_both[0] if c_both[0][1] > c_both[1][1] else c_both[1]
    lens_d = (
        f"M{p_int_hi[0]:.1f},{p_int_hi[1]:.1f} "
        f"A{r_ball:.1f},{r_ball:.1f} 0 0 1 {p_int_lo[0]:.1f},{p_int_lo[1]:.1f} "
        f"A{r_in:.1f},{r_in:.1f} 0 0 0 {p_int_hi[0]:.1f},{p_int_hi[1]:.1f} Z"
    )
    impact_pt = (pbx + r_in, cby)
    wide_gap_x = (pbx - r_in + cbx - r_ball) / 2.0

    fig.add(
        fig.badge(26.0, div_y + 10.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, div_y + 23.0, "OFFSET PIVOT (-5.0 mm AFT)", 10.5, 700, "start"),
        fig.line(pbx - r_out - 14.0, cby, cbx + r_ball + 26.0, cby, PX_SW["hair"], "centre"),
        fig.line(cbx, cby - r_out - 12.0, cbx, cby + r_out + 10.0, PX_SW["hair"], "centre"),
        fig.line(pbx, cby - 20.0, pbx, cby + 28.0, PX_SW["thin"], "fine"),
        fig.circle(cbx, cby, r_ball, PX_SW["outline"], PAPER),
        fig.path(lens_d, PX_SW["thin"], "HATCH45", INK),
        fig.path(closed_b, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_b, PX_SW["outline"], PAPER),
        # Both pivots
        fig.circle(cbx, cby, 4.5, PX_SW["outline"], PAPER),
        fig.circle(cbx, cby, 1.8, 0, INK, "none"),
        fig.circle(pbx, cby, 4.5, PX_SW["outline"], INK),
        fig.circle(pbx, cby, 1.6, 0, PAPER, "none"),
        # Outside-ticked dimension for -5.0 mm offset cleanly below ball
        fig.line(pbx, cby + 8.0, pbx, cby + r_ball + 19.0, PX_SW["hair"]),
        fig.line(cbx, cby + 8.0, cbx, cby + r_ball + 19.0, PX_SW["hair"]),
        fig.line(pbx - 10.0, cby + r_ball + 14.0, pbx, cby + r_ball + 14.0, PX_SW["thin"], marker_end="TICK"),
        fig.line(cbx + 10.0, cby + r_ball + 14.0, cbx, cby + r_ball + 14.0, PX_SW["thin"], marker_end="TICK"),
        fig.line(pbx, cby + r_ball + 14.0, cbx, cby + r_ball + 14.0, PX_SW["thin"]),
        fig.text((pbx + cbx) / 2.0, cby + r_ball + 29.0, "-5.0 mm", 10.0, 700, "middle"),
        # Wide +8.0 mm gap ticks & leader
        fig.line(pbx - r_in, cby + 4.0, pbx - r_in, cby + 24.0, PX_SW["hair"]),
        fig.line(cbx - r_ball, cby + 4.0, cbx - r_ball, cby + 24.0, PX_SW["hair"]),
        fig.line(pbx - r_in, cby + 19.0, cbx - r_ball, cby + 19.0, PX_SW["thin"], marker_start="TICK", marker_end="TICK"),
        fig.leader(
            wide_gap_x,
            cby - 4.0,
            106.0,
            div_y + 58.0,
            -8.0,
            [("+8.0 mm GAP", 10.0, 700), ("BALLOONS", 10.0, 400)],
            line_step=14.0,
        ),
        # Vector cross-mark (×) at deepest -2.0 mm front impact
        fig.line(impact_pt[0] - 4.0, impact_pt[1] - 4.0, impact_pt[0] + 4.0, impact_pt[1] + 4.0, PX_SW["heavy"]),
        fig.line(impact_pt[0] - 4.0, impact_pt[1] + 4.0, impact_pt[0] + 4.0, impact_pt[1] - 4.0, PX_SW["heavy"]),
        fig.leader(
            impact_pt[0] + 2.0,
            impact_pt[1] - 4.0,
            246.0,
            div_y + 56.0,
            10.0,
            [("-2.0 mm COLLISION", 10.0, 700), ("RIM DIVES IN", 10.0, 400)],
            line_step=14.5,
        ),
        fig.fault_badge(240.0, cby + 46.0, "SCRAPE \u00b7 FAULT", w=152.0, h=24.0, size=10.0, band_w=26.0),
        fig.text(W / 2.0, div_y + 248.0, "PIVOT SHIFTED 5 mm BACK \u2192 FRONT SCRAPES", 10.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 4. glossary-eyelid-pitch-coupling-mobile.svg (420 x 654)
# =============================================================================
def build_glossary_eyelid_pitch_coupling_mobile() -> str:
    h = 654
    fig = BlueprintFigure(
        sid="gepm",
        width=W,
        height=h,
        fig_code="GLOS 01",
        title="EYELID-PITCH COUPLING (0\u00d7 VS +0.75\u00d7)",
        right_tag="",
        desc=(
            "Mobile portrait side cross-section comparison of a 30 mm eyeball pitched +20 deg upward: "
            "Panel A shows an uncoupled static eyelid (0x) where the iris collides behind the static upper lid, "
            "and Panel B shows +0.75x coupled lid tracking (+15 deg upper lid rotation) preserving a clean 0.8 mm radial gap."
        ),
        spec_lines=[
            ("LID_PITCH = BASE_OPEN + 0.75 \u00d7 GAZE_PITCH \u00b7 LOWER ~0.25\u00d7", 10.0, 700),
            ("KEEPS IRIS UNOCCLUDED ACROSS \u00b120\u00b0 \u00b7 2.9 PX/MM", 10.0, 400),
        ],
    )

    div_y = 318.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    sc = 2.9
    r_eye = 15.0 * sc     # 43.5 px
    r_in = 15.8 * sc      # 45.82 px
    r_out = 18.0 * sc     # 52.2 px
    gaze = 20.0
    iris_half = 18.0
    base_up = 26.0
    base_lo = -26.0

    def draw_common_eye(cx: float, cy: float, coupled: bool) -> None:
        p_dn = polar(cx, cy, r_out + 18.0, -20.0)
        p_up = polar(cx, cy, r_out + 32.0, gaze)
        fig.add(
            fig.line(cx - r_out - 12.0, cy, cx + r_out + 38.0, cy, PX_SW["hair"], "centre"),
            fig.line(cx, cy - r_out - 12.0, cx, cy + r_out + 12.0, PX_SW["hair"], "centre"),
            fig.line(cx, cy, p_dn[0], p_dn[1], PX_SW["thin"], "hidden"),
            fig.text(p_dn[0] + 4.0, p_dn[1] + 4.0, "-20\u00b0 REF", 10.0, 400, "start"),
            fig.circle(cx, cy, r_eye, PX_SW["outline"], PAPER),
            fig.circle(cx, cy, r_eye - 5.5, PX_SW["hair"], "none", dash="fine"),
        )

        i0, i1 = gaze - iris_half, gaze + iris_half
        if not coupled:
            fig.add(
                fig.path(_arc_path(cx, cy, r_eye, i0, base_up), PX_SW["heavy"], "none"),
                fig.path(_arc_path(cx, cy, r_eye, base_up, i1), PX_SW["outline"], "none", dash="fine"),
                fig.path(annular_arc_path(cx, cy, r_eye - 8.5, r_eye, base_up, i1), PX_SW["thin"], "HATCH45"),
            )
            up_d = annular_arc_path(cx, cy, r_in, r_out, base_up, 128.0)
            lo_d = annular_arc_path(cx, cy, r_in, r_out, -118.0, base_lo)
            fig.add(
                fig.path(up_d, 0, PAPER, "none"),
                fig.path(up_d, PX_SW["outline"], "HATCH135", INK),
                fig.path(lo_d, 0, PAPER, "none"),
                fig.path(lo_d, PX_SW["outline"], "HATCH135", INK),
            )
        else:
            fig.add(fig.path(_arc_path(cx, cy, r_eye, i0, i1), PX_SW["heavy"], "none"))
            rest_up_d = annular_arc_path(cx, cy, r_in, r_out, base_up, 128.0)
            fig.add(fig.path(rest_up_d, PX_SW["thin"], "none", dash="hidden"))
            up_d = annular_arc_path(cx, cy, r_in, r_out, base_up + 15.0, 128.0 + 15.0)
            lo_d = annular_arc_path(cx, cy, r_in, r_out, -118.0 + 5.0, base_lo + 5.0)
            fig.add(
                fig.path(up_d, 0, PAPER, "none"),
                fig.path(up_d, PX_SW["outline"], "HATCH135", INK),
                fig.path(lo_d, 0, PAPER, "none"),
                fig.path(lo_d, PX_SW["outline"], "HATCH135", INK),
            )

        fig.add(
            fig.signal_arrow(cx, cy, p_up[0], p_up[1], PX_SW["med"], marker="OPEN_ARROW"),
            fig.pivot(cx, cy, r_outer=6.0, cross_half=9.5),
            fig.rotary_arc(cx, cy, r_out + 16.0, 0.0, gaze, tick_len=3.5, both=False, marker="OPEN_ARROW"),
        )

    # --- PANEL A: UNCOUPLED (0x STATIC LID) ---
    cax, cay = 114.0, 194.0
    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "UNCOUPLED (0\u00d7 \u00b7 FIXED LID)", 10.5, 700, "start"),
    )
    draw_common_eye(cax, cay, coupled=False)

    occ_pt = polar(cax, cay, r_eye - 1.0, 32.0)
    gaze_lbl_a = polar(cax, cay, r_out + 24.0, 10.0)
    fig.add(
        fig.text(gaze_lbl_a[0] + 4.0, gaze_lbl_a[1] + 4.0, "+20\u00b0 GAZE", 10.0, 700, "start"),
        fig.leader(
            occ_pt[0],
            occ_pt[1],
            224.0,
            106.0,
            12.0,
            [("IRIS OCCLUDED", 10.0, 700), ("LID STAYS AT 0\u00b0", 10.0, 400)],
            line_step=14.5,
        ),
        fig.fault_badge(206.0, 246.0, "COLLISION / OCCLUDED", w=188.0, h=24.0, size=10.0, band_w=26.0),
        fig.text(300.0, 294.0, "MANNEQUIN STARE", 10.0, 700, "middle"),
        fig.text(cax, 294.0, "\u00d830 mm EYE", 10.0, 400, "middle"),
    )

    # --- PANEL B: COUPLED (+0.75x TRACKS GAZE) ---
    cbx, cby = 114.0, 464.0
    fig.add(
        fig.badge(26.0, div_y + 10.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, div_y + 23.0, "COUPLED (+0.75\u00d7 \u00b7 TRACKS GAZE)", 10.5, 700, "start"),
    )
    draw_common_eye(cbx, cby, coupled=True)

    lid_arc_r = r_out + 12.0
    lid_lbl_pt = polar(cbx, cby, lid_arc_r + 14.0, 35.0)
    gap_pt = polar(cbx, cby, (r_eye + r_in) / 2.0, 56.0)
    gaze_lbl_b = polar(cbx, cby, r_out + 24.0, 10.0)
    fig.add(
        fig.rotary_arc(cbx, cby, lid_arc_r, base_up, base_up + 15.0, tick_len=3.5, both=False, marker="OPEN_ARROW"),
        fig.text(lid_lbl_pt[0] + 18.0, lid_lbl_pt[1] - 4.0, "+15\u00b0 UPPER LID", 10.0, 700, "start"),
        fig.text(lid_lbl_pt[0] + 18.0, lid_lbl_pt[1] + 11.0, "(0.75 \u00d7 20\u00b0)", 10.0, 400, "start"),
        fig.text(gaze_lbl_b[0] + 4.0, gaze_lbl_b[1] + 4.0, "+20\u00b0 GAZE", 10.0, 700, "start"),
        fig.leader(
            gap_pt[0],
            gap_pt[1],
            218.0,
            div_y + 54.0,
            12.0,
            [("0.8 mm RADIAL GAP", 10.0, 700), ("IRIS UNOBSTRUCTED", 10.0, 400)],
            line_step=14.5,
        ),
        fig.text(cbx + 8.0, div_y + 246.0, "SHARED (0,0,0) PIVOT", 10.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 5. glossary-grashof-condition-mobile.svg (420 x 674)
# =============================================================================
def build_glossary_grashof_condition_mobile() -> str:
    h = 674
    fig = BlueprintFigure(
        sid="ggrm",
        width=W,
        height=h,
        fig_code="GLOS 03",
        title="GRASHOF CONDITION (s + l \u2264 p + q)",
        right_tag="",
        desc=(
            "Mobile portrait two-panel comparison of Grashof condition using Lesson 0 links (ground 100 mm, coupler 90 mm, rocker 70 mm): "
            "Panel A shows crank s=30 mm (30+100=130 <= 160, +30 mm margin, full 360 deg crank rotation and 51.77 deg rocker swing), "
            "Panel B shows crank s=65 mm (65+100=165 > 160, -5 mm deficit, stalling at +/-151 deg with a 58 deg hatched dead/lockup zone)."
        ),
        spec_lines=[
            ("s = SHORTEST \u00b7 l = LONGEST \u00b7 p, q = OTHER TWO LINKS", 10.0, 700),
            ("BOUNDARY AT CRANK = 60.0 MM \u00b7 1.00 PX/MM", 10.0, 400),
        ],
    )

    div_y = 328.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    sc = 1.00
    d_mm, b_mm, c_mm = 100.0, 90.0, 70.0
    d_px, b_px, c_px = d_mm * sc, b_mm * sc, c_mm * sc

    # --- PANEL A: GRASHOF CRANK-ROCKER (s = 30 mm) ---
    a1_mm = 30.0
    a1_px = a1_mm * sc
    o2_a = (114.0, 224.0)
    o4_a = (o2_a[0] + d_px, o2_a[1])

    beta_min = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm + a1_mm) ** 2) / (2 * d_mm * c_mm)))
    beta_max = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm - a1_mm) ** 2) / (2 * d_mm * c_mm)))
    ang_r1 = 180.0 - beta_min
    ang_r2 = 180.0 - beta_max
    r1_pt = polar(o4_a[0], o4_a[1], c_px, ang_r1)
    r2_pt = polar(o4_a[0], o4_a[1], c_px, ang_r2)

    loop_pts = []
    for deg in range(0, 360, 4):
        pa = polar(o2_a[0], o2_a[1], a1_px, float(deg))
        pb = _circle_intersect_top(pa, b_px, o4_a, c_px)
        loop_pts.append(((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0))
    loop_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in loop_pts) + " Z"

    pa_a = polar(o2_a[0], o2_a[1], a1_px, 115.0)
    pb_a = _circle_intersect_top(pa_a, b_px, o4_a, c_px)

    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "GRASHOF CRANK-ROCKER (s = 30 mm)", 10.5, 700, "start"),
        fig.line(o2_a[0] - 44.0, o2_a[1], o4_a[0] + 22.0, o4_a[1], PX_SW["hair"], "centre"),
        fig.circle(o2_a[0], o2_a[1], a1_px, PX_SW["med"], "none", dash="fine"),
        fig.rotary_arc(o2_a[0], o2_a[1], a1_px + 10.0, 140.0, 220.0, tick_len=0.0, both=False, marker="OPEN_ARROW"),
        fig.text(o2_a[0] - a1_px - 16.0, o2_a[1] + 4.0, "360\u00b0", 10.0, 700, "end"),
        fig.line(o4_a[0], o4_a[1], r1_pt[0], r1_pt[1], PX_SW["hair"], "fine"),
        fig.line(o4_a[0], o4_a[1], r2_pt[0], r2_pt[1], PX_SW["hair"], "fine"),
        fig.rotary_arc(o4_a[0], o4_a[1], c_px + 10.0, ang_r1, ang_r2, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(o4_a[0] - 32.0, 128.0, "51.77\u00b0 SWEEP", 10.0, 700, "middle"),
        fig.path(loop_d, PX_SW["med"], "none", dash="trace"),
        fig.line(o2_a[0], o2_a[1], pa_a[0], pa_a[1], PX_SW["heavy"]),
        fig.line(pa_a[0], pa_a[1], pb_a[0], pb_a[1], PX_SW["outline"]),
        fig.line(o4_a[0], o4_a[1], pb_a[0], pb_a[1], PX_SW["outline"]),
        _ground_triangle(fig, o2_a[0], o2_a[1], 14.0, 10.0),
        _ground_triangle(fig, o4_a[0], o4_a[1], 14.0, 10.0),
        _pin(fig, pa_a[0], pa_a[1], 3.0),
        _pin(fig, pb_a[0], pb_a[1], 3.0),
        fig.text(o2_a[0] - 30.0, 180.0, "s=30", 10.0, 700, "middle"),
        fig.text((pa_a[0] + pb_a[0]) / 2.0 - 12.0, (pa_a[1] + pb_a[1]) / 2.0 - 18.0, "q=90", 10.0, 400, "middle"),
        fig.text(o4_a[0] + 8.0, (o4_a[1] + pb_a[1]) / 2.0 + 4.0, "p=70", 10.0, 400, "start"),
        fig.text(o2_a[0] + d_px * 0.56, o2_a[1] + 46.0, "l = 100 (GROUND)", 10.0, 400, "middle"),
        # Right equation box
        fig.rect(256.0, 126.0, 138.0, 66.0, PX_SW["thin"], PAPER),
        fig.text(325.0, 146.0, "30 + 100 = 130", 10.0, 700, "middle"),
        fig.text(325.0, 164.0, "\u2264 70 + 90 = 160", 10.0, 700, "middle"),
        fig.text(325.0, 182.0, "+30 mm MARGIN", 10.0, 700, "middle"),
        fig.text(W / 2.0, 308.0, "FULL 360\u00b0 CRANK \u00b7 CLOSED COUPLER LOOP", 10.0, 400, "middle"),
    )

    # --- PANEL B: NON-GRASHOF LOCKUP (s = 65 mm) ---
    a2_mm = 65.0
    a2_px = a2_mm * sc
    o2_b = (128.0, 472.0)
    o4_b = (o2_b[0] + d_px, o2_b[1])

    theta_stall = math.degrees(math.acos((d_mm**2 + a2_mm**2 - (b_mm + c_mm) ** 2) / (2 * d_mm * a2_mm)))
    dead_a0 = theta_stall
    dead_a1 = 360.0 - theta_stall

    pa_stall_hi = polar(o2_b[0], o2_b[1], a2_px, dead_a0)
    pa_stall_lo = polar(o2_b[0], o2_b[1], a2_px, dead_a1)
    frac = b_mm / (b_mm + c_mm)
    pb_stall = (
        pa_stall_hi[0] + frac * (o4_b[0] - pa_stall_hi[0]),
        pa_stall_hi[1] + frac * (o4_b[1] - pa_stall_hi[1]),
    )
    dead_sector_d = _sector_path(o2_b[0], o2_b[1], a2_px, dead_a0, dead_a1)

    fig.add(
        fig.badge(26.0, div_y + 10.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, div_y + 23.0, "NON-GRASHOF LOCKUP (s = 65 mm)", 10.5, 700, "start"),
        fig.line(o2_b[0] - a2_px - 16.0, o2_b[1], o4_b[0] + 22.0, o4_b[1], PX_SW["hair"], "centre"),
        fig.path(_arc_path(o2_b[0], o2_b[1], a2_px, -theta_stall, theta_stall), PX_SW["med"], "none", dash="fine"),
        fig.path(dead_sector_d, 0, PAPER, "none"),
        fig.path(dead_sector_d, PX_SW["outline"], "HATCH45", INK),
        fig.line(o2_b[0], o2_b[1], pa_stall_lo[0], pa_stall_lo[1], PX_SW["thin"], "hidden"),
        fig.line(o2_b[0], o2_b[1], pa_stall_hi[0], pa_stall_hi[1], PX_SW["heavy"]),
        fig.line(pa_stall_hi[0], pa_stall_hi[1], pb_stall[0], pb_stall[1], PX_SW["outline"]),
        fig.line(pb_stall[0], pb_stall[1], o4_b[0], o4_b[1], PX_SW["outline"]),
        _ground_triangle(fig, o2_b[0], o2_b[1], 14.0, 10.0),
        _ground_triangle(fig, o4_b[0], o4_b[1], 14.0, 10.0),
        _pin(fig, pa_stall_hi[0], pa_stall_hi[1], 3.0),
        _pin(fig, pb_stall[0], pb_stall[1], 3.0),
        fig.text(50.0, 424.0, "+151\u00b0", 10.0, 700, "middle"),
        fig.text(50.0, 524.0, "-151\u00b0", 10.0, 700, "middle"),
        fig.knockout_label(o2_b[0] - 42.0, o2_b[1], "58\u00b0 DEAD", 10.0, 700, pad_x=6.0, border=True),
        fig.knockout_label(148.0, 396.0, "b+c = 160 STRETCHED", 10.0, 400, pad_x=6.0),
        fig.rect(256.0, 384.0, 138.0, 66.0, PX_SW["thin"], PAPER),
        fig.text(325.0, 404.0, "65 + 100 = 165", 10.0, 700, "middle"),
        fig.text(325.0, 422.0, "> 70 + 90 = 160", 10.0, 700, "middle"),
        fig.text(325.0, 440.0, "-5 mm DEFICIT", 10.0, 700, "middle"),
        fig.fault_badge(238.0, 514.0, "LOCKUP \u00b7 STALLS", w=156.0, h=24.0, size=10.0, band_w=26.0),
        fig.text(W / 2.0, 584.0, "STALLS AT \u00b1151\u00b0 \u00b7 58\u00b0 UNREACHABLE ZONE", 10.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 6. glossary-saccade-mobile.svg (420 x 636)
# =============================================================================
def build_glossary_saccade_mobile() -> str:
    h = 636
    fig = BlueprintFigure(
        sid="gscm",
        width=W,
        height=h,
        fig_code="GLOS 05",
        title="SACCADE VS LINEAR SWEEP (GAZE/TIME)",
        right_tag="",
        desc=(
            "Mobile portrait two-panel oscilloscope plot comparing gaze angle vs time (0 to 1000 ms): "
            "Panel A shows a slow 400 ms robotic constant-velocity linear sweep and sine reference, "
            "Panel B shows a human 50 ms ballistic saccade (~400 deg/s), dead-flat 800 ms fixation hold (PWM detach/silent), "
            "and a ~120 ms coupled blink pulse overlay."
        ),
        spec_lines=[
            ("SACCADE: 30\u201380 MS AT 300\u2013500\u00b0/S \u00b7 FIXATION: DEAD STILL", 10.0, 700),
            ("COUPLED BLINK: ~100\u2013150 MS \u00b7 WAVEFORM NOT TO SCALE", 10.0, 400),
        ],
    )

    div_y = 310.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    x0 = 70.0
    pw_plot = 312.0

    def draw_axes(y_base: float, panel_badge: str, panel_title: str) -> tuple[float, float, float, float]:
        y_top = y_base + 56.0
        y_20 = y_base + 78.0
        y_0 = y_base + 148.0
        y_bot = y_base + 194.0
        fig.add(
            fig.badge(26.0, y_base + 8.0, panel_badge, 22.0, 18.0, 10.5),
            fig.text(56.0, y_base + 21.0, panel_title, 10.5, 700, "start"),
            fig.line(x0, y_20, x0 + pw_plot, y_20, PX_SW["hair"], "fine"),
            fig.line(x0, y_0, x0 + pw_plot, y_0, PX_SW["hair"], "fine"),
            fig.signal_arrow(x0, y_bot, x0, y_top - 8.0, PX_SW["med"], marker="OPEN_ARROW"),
            fig.signal_arrow(x0, y_bot, x0 + pw_plot + 10.0, y_bot, PX_SW["med"], marker="OPEN_ARROW"),
            fig.line(x0 - 4.0, y_20, x0, y_20, PX_SW["thin"]),
            fig.text(x0 - 7.0, y_20 + 3.5, "+20\u00b0", 10.0, 700, "end"),
            fig.line(x0 - 4.0, y_0, x0, y_0, PX_SW["thin"]),
            fig.text(x0 - 7.0, y_0 + 3.5, "0\u00b0", 10.0, 700, "end"),
            fig.text(x0 - 4.0, y_top - 12.0, "GAZE (\u00b0)", 10.0, 700, "start"),
        )
        for ms in (0, 200, 400, 600, 800, 1000):
            tx = x0 + ms * (pw_plot / 1000.0)
            fig.add(
                fig.line(tx, y_bot, tx, y_bot + 4.0, PX_SW["thin"]),
                fig.text(tx, y_bot + 17.0, str(ms), 10.0, 400, "middle"),
            )
        fig.add(fig.text(x0 + pw_plot, y_bot + 33.0, "TIME (ms)", 10.0, 700, "end"))
        return y_top, y_20, y_0, y_bot

    def x_t(ms: float) -> float:
        return x0 + ms * (pw_plot / 1000.0)

    # --- PANEL A: ROBOTIC LINEAR / SINE SWEEP ---
    _, ya_20, ya_0, ya_bot = draw_axes(50.0, "A", "ROBOTIC LINEAR / SINE SWEEP")

    lin_d = (
        f"M{x_t(0):.1f},{ya_0:.1f} L{x_t(100):.1f},{ya_0:.1f} "
        f"L{x_t(500):.1f},{ya_20:.1f} L{x_t(1000):.1f},{ya_20:.1f}"
    )
    sine_pts = []
    for k in range(41):
        u = k / 40.0
        t_ms = 100.0 + u * 400.0
        yv = ya_0 + (ya_20 - ya_0) * (0.5 - 0.5 * math.cos(math.pi * u))
        sine_pts.append((x_t(t_ms), yv))
    sine_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sine_pts)

    fig.add(
        fig.path(sine_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(lin_d, PX_SW["heavy"], "none"),
        fig.hdim(x_t(100), x_t(500), ya_bot - 16.0, ext_from_y=ya_0 + 4.0, label_txt="400 ms RAMP", size=10.0, above=True, marker="TICK"),
        fig.leader(
            x_t(250),
            ya_0 + (ya_20 - ya_0) * 0.375,
            x_t(220),
            110.0,
            10.0,
            [("50\u00b0/s LINEAR", 10.0, 700)],
            line_step=13.0,
        ),
        fig.text(x_t(310), 186.0, "SINE REF", 10.0, 400, "start"),
        fig.rect(x_t(515), 152.0, 152.0, 38.0, PX_SW["thin"], PAPER),
        fig.text(x_t(515) + 76.0, 168.0, "CONSTANT VELOCITY", 10.0, 700, "middle"),
        fig.text(x_t(515) + 76.0, 183.0, 'READS AS "ROBOT"', 10.0, 400, "middle"),
    )

    # --- PANEL B: HUMAN BALLISTIC SACCADE + FIXATION + BLINK ---
    _, yb_20, yb_0, yb_bot = draw_axes(div_y, "B", "HUMAN SACCADE + FIXATION + BLINK")

    sac_pts = [(x_t(0), yb_0), (x_t(100), yb_0)]
    for k in range(1, 20):
        u = k / 20.0
        s_u = u * u * (3.0 - 2.0 * u)
        sac_pts.append((x_t(100.0 + u * 50.0), yb_0 + (yb_20 - yb_0) * s_u))
    sac_pts.extend([(x_t(150), yb_20), (x_t(950), yb_20), (x_t(1000), yb_20)])
    sac_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sac_pts)

    blink_pts = []
    for k in range(25):
        u = k / 24.0
        t_ms = 90.0 + u * 120.0
        if u < 0.35:
            amp = math.sin((u / 0.35) * math.pi / 2.0)
        else:
            amp = math.cos(((u - 0.35) / 0.65) * math.pi / 2.0)
        blink_pts.append((x_t(t_ms), yb_0 + amp * 24.0))
    blink_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in blink_pts)
    blink_fill_d = blink_d + f" L{x_t(90):.1f},{yb_0:.1f} Z"

    fig.add(
        fig.path(blink_fill_d, PX_SW["thin"], "STIPPLE", "none"),
        fig.path(blink_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(sac_d, PX_SW["heavy"], "none"),
        fig.line(x_t(100), yb_20 - 10.0, x_t(100), yb_0, PX_SW["hair"], "fine"),
        fig.leader(
            x_t(125),
            (yb_0 + yb_20) / 2.0,
            x_t(235),
            yb_20 + 34.0,
            10.0,
            [("50 ms SACCADE", 10.0, 700), ("~400\u00b0/s BALLISTIC", 10.0, 400)],
            line_step=14.5,
        ),
        fig.hdim(x_t(150), x_t(950), yb_20 - 16.0, ext_from_y=yb_20 - 2.0, label_txt="800 ms FIXATION", size=10.0, above=False, marker="TICK"),
        fig.text(x_t(655), yb_20 + 20.0, "PWM DETACH / SILENT", 10.0, 700, "middle"),
        fig.leader(
            x_t(155),
            yb_0 + 15.0,
            x_t(295),
            yb_0 + 16.0,
            10.0,
            [("~120 ms COUPLED BLINK", 10.0, 700), ("MASKS LARGE JUMP", 10.0, 400)],
            line_step=14.0,
        ),
    )

    return fig.render()


# =============================================================================
# 7. glossary-transmission-angle-mobile.svg (420 x 836)
# =============================================================================
def build_glossary_transmission_angle_mobile() -> str:
    h = 836
    fig = BlueprintFigure(
        sid="gtrm",
        width=W,
        height=h,
        fig_code="GLOS 02",
        title="TRANSMISSION ANGLE (\u03bc) \u00b7 TORQUE VS JAM",
        right_tag="",
        desc=(
            "Mobile portrait three-panel kinematic comparison of linkage transmission angle mu between coupler force F and rocker arm R: "
            "Panel A optimal mu=90 deg (100% tangential torque), Panel B safe limit mu=35-45 deg (force decomposition into F_t and F_r), "
            "and Panel C toggle/jam mu approaching 0 deg (force pushes into pivot pin, lockup)."
        ),
        spec_lines=[
            ("EFFECTIVE TORQUE = F \u00b7 R \u00b7 SIN(\u03bc) \u00b7 KINEMATIC", 10.0, 700),
            ("SH 0 FOUR-BAR: \u03bc_MIN = 49.99\u00b0 \u00b7 SH 1: \u03bc_MIN = 55.00\u00b0", 10.0, 400),
        ],
    )

    panel_h = 240.0
    div1 = 50.0 + panel_h       # 290
    div2 = 50.0 + 2.0 * panel_h  # 530 -> Panel C ends at 770 (spec strip at 770)
    fig.add(
        fig.line(16.0, div1, W - 16.0, div1, PX_SW["med"]),
        fig.line(16.0, div2, W - 16.0, div2, PX_SW["med"]),
    )

    r_len = 90.0

    # --- PANEL A: OPTIMAL (mu = 90 deg) ---
    ya_o4 = 232.0
    ya_b = ya_o4 - r_len  # 142.0
    ax_o4 = 186.0
    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "OPTIMAL (\u03bc = 90\u00b0)", 10.5, 700, "start"),
        fig.line(68.0, ya_b, ax_o4, ya_b, PX_SW["outline"]),
        fig.signal_arrow(86.0, ya_b - 13.0, ax_o4 - 16.0, ya_b - 13.0, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(124.0, ya_b - 21.0, "F (COUPLER)", 10.0, 700, "middle"),
        fig.line(ax_o4, ya_o4, ax_o4, ya_b, PX_SW["heavy"]),
        fig.text(ax_o4 - 15.0, (ya_o4 + ya_b) / 2.0 + 4.0, "R", 10.5, 700, "middle"),
        fig.path(f"M{ax_o4 - 12.0:.1f},{ya_b:.1f} V{ya_b + 12.0:.1f} H{ax_o4:.1f}", PX_SW["thin"], "none"),
        fig.text(ax_o4 - 34.0, ya_b + 22.0, "\u03bc=90\u00b0", 10.0, 700, "middle"),
        fig.signal_arrow(ax_o4 + 4.0, ya_b, ax_o4 + 94.0, ya_b, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(ax_o4 + 54.0, ya_b - 11.0, "F_t = 100% F", 10.0, 700, "middle"),
        fig.text(ax_o4 + 54.0, ya_b + 20.0, "F_r = 0%", 10.0, 400, "middle"),
        fig.rotary_arc(ax_o4, ya_o4, 38.0, 84.0, 50.0, tick_len=3.0, both=False, marker="OPEN_ARROW"),
        fig.text(ax_o4 + 48.0, ya_o4 - 24.0, "MAX TORQUE", 10.0, 700, "start"),
        _ground_triangle(fig, ax_o4, ya_o4, 16.0, 11.0),
        _pin(fig, ax_o4, ya_b, 3.5),
        fig.text(W / 2.0, div1 - 14.0, "ALL FORCE TURNS THE ROCKER", 10.0, 400, "middle"),
    )

    # --- PANEL B: SAFE LIMIT (mu = 35-45 deg, drawn at 40 deg) ---
    yb_o4 = div1 + 186.0  # 476.0
    yb_b = yb_o4 - r_len  # 386.0
    bx_o4 = 186.0
    mu_b = 40.0
    rad_b = math.radians(mu_b)
    c_len_b = 60.0
    b_start = (bx_o4 - c_len_b * math.sin(rad_b), yb_b - c_len_b * math.cos(rad_b))
    f_len = 70.0
    ft_len = f_len * math.sin(rad_b)
    fr_len = f_len * math.cos(rad_b)
    f_tip = (bx_o4 + ft_len, yb_b + fr_len)

    fig.add(
        fig.badge(26.0, div1 + 8.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, div1 + 21.0, "SAFE LIMIT (\u03bc = 35\u00b0\u201345\u00b0)", 10.5, 700, "start"),
        fig.line(bx_o4, yb_o4, bx_o4, yb_b, PX_SW["heavy"]),
        fig.text(bx_o4 - 16.0, yb_o4 - 14.0, "R", 10.5, 700, "middle"),
        fig.line(b_start[0], b_start[1], bx_o4, yb_b, PX_SW["outline"]),
        fig.text(b_start[0] - 8.0, b_start[1] + 10.0, "F", 10.5, 700, "end"),
        fig.signal_arrow(bx_o4, yb_b, f_tip[0], f_tip[1], PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(bx_o4, yb_b, bx_o4 + ft_len, yb_b, PX_SW["med"], dash="fine", marker="OPEN_ARROW"),
        fig.signal_arrow(bx_o4, yb_b, bx_o4, yb_b + fr_len, PX_SW["med"], dash="fine", marker="OPEN_ARROW"),
        fig.line(bx_o4 + ft_len, yb_b, f_tip[0], f_tip[1], PX_SW["hair"], "fine"),
        fig.line(bx_o4, yb_b + fr_len, f_tip[0], f_tip[1], PX_SW["hair"], "fine"),
        fig.path(_arc_path(bx_o4, yb_b, 28.0, -90.0, -90.0 + mu_b), PX_SW["thin"], "none"),
        fig.text(bx_o4 + 15.0, yb_b + 38.0, "\u03bc", 10.0, 700, "middle"),
        fig.text(bx_o4 + ft_len + 10.0, yb_b + 2.0, "F_t = F\u00b7sin\u03bc", 10.0, 700, "start"),
        fig.text(bx_o4 + ft_len + 10.0, yb_b + 17.0, "(TORQUE)", 10.0, 400, "start"),
        fig.text(bx_o4 - 12.0, yb_b + fr_len * 0.54, "F_r = F\u00b7cos\u03bc", 10.0, 400, "end"),
        fig.text(bx_o4 - 12.0, yb_b + fr_len * 0.54 + 15.0, "(PIN LOAD)", 10.0, 400, "end"),
        fig.text(f_tip[0] + 7.0, f_tip[1] + 4.0, "F", 10.0, 700, "start"),
        _ground_triangle(fig, bx_o4, yb_o4, 16.0, 11.0),
        _pin(fig, bx_o4, yb_b, 3.5),
        fig.text(W / 2.0, div2 - 14.0, "BENCH FLOOR: \u03bc \u2265 30\u00b0\u201345\u00b0", 10.0, 700, "middle"),
    )

    # --- PANEL C: TOGGLE / JAM (mu -> 0 deg, drawn at 8 deg) ---
    yc_o4 = div2 + 186.0  # 716.0
    yc_b = yc_o4 - r_len  # 626.0
    cx_o4 = 128.0
    mu_c = 8.0
    rad_c = math.radians(mu_c)
    c_len_c = 48.0
    c_start = (cx_o4 - c_len_c * math.sin(rad_c), yc_b - c_len_c * math.cos(rad_c))
    f_len_c = 74.0

    fig.add(
        fig.badge(26.0, div2 + 8.0, "C", 22.0, 18.0, 10.5),
        fig.text(56.0, div2 + 21.0, "TOGGLE / JAM (\u03bc \u2192 0\u00b0)", 10.5, 700, "start"),
        fig.line(cx_o4, yc_o4, cx_o4, yc_b, PX_SW["heavy"]),
        fig.line(c_start[0], c_start[1], cx_o4, yc_b, PX_SW["outline"]),
        fig.text(c_start[0] - 10.0, c_start[1] + 10.0, "F", 10.5, 700, "end"),
        fig.signal_arrow(cx_o4 + 14.0, yc_b + 2.0, cx_o4 + 14.0, yc_b + f_len_c, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(cx_o4 + 30.0, yc_b + 32.0, "F_r \u2248 100% F", 10.0, 700, "start"),
        fig.text(cx_o4 + 30.0, yc_b + 48.0, "INTO PIVOT PIN", 10.0, 400, "start"),
        fig.line(cx_o4, yc_b, cx_o4 + 12.0, yc_b, PX_SW["thin"], "fine"),
        fig.text(cx_o4 + 30.0, yc_b + 4.0, "F_t \u2192 0", 10.0, 700, "start"),
        _ground_triangle(fig, cx_o4, yc_o4, 16.0, 11.0),
        _pin(fig, cx_o4, yc_b, 3.5),
        fig.line(cx_o4 - 16.0, yc_o4 - 6.0, cx_o4 - 10.0, yc_o4, PX_SW["outline"]),
        fig.line(cx_o4 - 16.0, yc_o4 + 6.0, cx_o4 - 10.0, yc_o4, PX_SW["outline"]),
        fig.line(cx_o4 + 16.0, yc_o4 - 6.0, cx_o4 + 10.0, yc_o4, PX_SW["outline"]),
        fig.line(cx_o4 + 16.0, yc_o4 + 6.0, cx_o4 + 10.0, yc_o4, PX_SW["outline"]),
        fig.fault_badge(216.0, yc_o4 - 22.0, "BIND / LOCKUP", w=164.0, h=24.0, size=10.0, band_w=26.0),
        fig.text(W / 2.0, div2 + 226.0, "COLLINEAR LINKS CANNOT DRIVE", 10.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 8. gimbal-vs-pushrod-mobile.svg (420 x 808)
# =============================================================================
def build_gimbal_vs_pushrod_mobile() -> str:
    h = 808
    fig = BlueprintFigure(
        sid="gpm",
        width=W,
        height=h,
        fig_code="FIG 02",
        title="2-DOF EYEBALL \u00b7 GIMBAL VS PUSHRODS",
        right_tag="",
        desc=(
            "Mobile portrait top-down blueprint comparing two 2-DOF eyeball architectures: "
            "A. Nested Cardan gimbal (~52-58 mm equatorial width crowding lids and 63 mm stereo IPD, uncut top-view rings without section hatch) "
            "versus B. Central universal pivot with 1 offset YAW pushrod (-X) and 1 centered PITCH pushrod (X=0, ~36 mm front width) "
            "plus a side-elevation inset showing the +Z vertical offset on a 45 deg lug driving pitch torque."
        ),
        spec_lines=[
            ("TOP VIEW (X\u2013Y PLANE) \u00b7 +Y FRONT \u00b7 NOT TO PRINT SCALE", 10.0, 700),
            ("~52\u201358 MM GIMBAL VS ~36 MM REAR-PUSHROD EYEMECH", 10.0, 400),
        ],
    )

    div_y = 338.0
    fig.add(fig.line(16.0, div_y, W - 16.0, div_y, PX_SW["med"]))

    # =========================================================================
    # PANEL A: NESTED CARDAN GIMBAL (y = 50..338)
    # =========================================================================
    fig.add(
        fig.badge(26.0, 58.0, "A", 22.0, 18.0, 10.5),
        fig.text(56.0, 71.0, "NESTED CARDAN GIMBAL", 11.0, 700, "start"),
        fig.text(26.0, 91.0, "Direct axes \u00b7 easy CAD \u00b7 bulky around equator", 10.0, 400, "start", italic=True),
    )

    acx, acy = 204.0, 198.0
    r_ball = 34.0
    r_in_in, r_in_out = 43.0, 49.0
    r_out_in, r_out_out = 56.0, 63.0

    # Axes
    fig.add(
        fig.line(acx - 78.0, acy, acx + 78.0, acy, PX_SW["hair"], "centre"),
        fig.line(acx, acy - 68.0, acx, acy + 68.0, PX_SW["hair"], "centre"),
    )

    # Outer yaw yoke (uncut top-view -> STIPPLE, NO section hatch!)
    outer_yoke_d = annular_arc_path(acx, acy, r_out_in, r_out_out, 132.0, 408.0)
    fig.add(
        fig.path(outer_yoke_d, 0, PAPER, "none"),
        fig.path(outer_yoke_d, PX_SW["outline"], "STIPPLE", INK),
    )

    # Inner pitch ring (uncut top-view -> crisp white ring)
    inner_ring_d = (
        f"M{acx + r_in_out:.1f},{acy:.1f} A{r_in_out:.1f},{r_in_out:.1f} 0 1 0 {acx - r_in_out:.1f},{acy:.1f} "
        f"A{r_in_out:.1f},{r_in_out:.1f} 0 1 0 {acx + r_in_out:.1f},{acy:.1f} Z "
        f"M{acx + r_in_in:.1f},{acy:.1f} A{r_in_in:.1f},{r_in_in:.1f} 0 1 1 {acx - r_in_in:.1f},{acy:.1f} "
        f"A{r_in_in:.1f},{r_in_in:.1f} 0 1 1 {acx + r_in_in:.1f},{acy:.1f} Z"
    )
    fig.add(fig.path(inner_ring_d, PX_SW["outline"], PAPER, INK, extra='fill-rule="evenodd"'))

    # Eyeball sphere + front iris arc (+Y UP)
    iris_l = polar(acx, acy, r_ball, 114.0)
    iris_r = polar(acx, acy, r_ball, 66.0)
    fig.add(
        fig.circle(acx, acy, r_ball, PX_SW["outline"], PAPER),
        fig.path(
            f"M{iris_l[0]:.1f},{iris_l[1]:.1f} A{r_ball:.1f},{r_ball:.1f} 0 0 1 {iris_r[0]:.1f},{iris_r[1]:.1f}",
            4.2,
            "none",
        ),
        fig.signal_arrow(acx, acy - r_in_out - 4.0, acx, acy - r_in_out - 24.0, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(acx + 10.0, acy - r_in_out - 13.0, "+Y", 10.0, 700, "start"),
        # Solid black pitch pins
        fig.rect(acx - r_in_out - 3.0, acy - 2.6, r_in_out - r_ball + 6.0, 5.2, PX_SW["thin"], INK),
        fig.rect(acx + r_ball - 3.0, acy - 2.6, r_in_out - r_ball + 6.0, 5.2, PX_SW["thin"], INK),
    )

    # Leaders for Panel A
    yoke_pt = polar(acx, acy, r_out_out, 150.0)
    fig.add(
        fig.leader(
            acx + r_in_out + 2.0,
            acy,
            296.0,
            acy,
            10.0,
            [("PITCH PINS", 10.0, 700)],
        ),
        fig.leader(
            yoke_pt[0],
            yoke_pt[1],
            116.0,
            136.0,
            -10.0,
            [("OUTER YOKE", 10.0, 700), ("+ INNER RING", 10.0, 400)],
            line_step=14.0,
        ),
        fig.hdim(acx - r_out_out, acx + r_out_out, 286.0, acy + 24.0, "~52\u201358 mm", size=10.0, marker="SLASH"),
        fig.text(W / 2.0, 322.0, "CROWDS EYELIDS & 63 MM STEREO IPD", 10.0, 700, "middle"),
    )

    # =========================================================================
    # PANEL B: CENTRAL PIVOT + REAR PUSHRODS + SIDE ELEVATION INSET (y = 338..742)
    # =========================================================================
    fig.add(
        fig.badge(26.0, div_y + 10.0, "B", 22.0, 18.0, 10.5),
        fig.text(56.0, div_y + 23.0, "CENTRAL PIVOT + REAR PUSHRODS", 10.5, 700, "start"),
        fig.text(26.0, div_y + 43.0, "Compact front \u00b7 offset YAW (-X) + centered PITCH", 10.0, 400, "start", italic=True),
    )

    bcx, bcy = 204.0, 474.0
    br_ball = 32.0
    r_lid = 39.0

    # Crosshair axes
    fig.add(
        fig.line(bcx - 54.0, bcy, bcx + 54.0, bcy, PX_SW["hair"], "centre"),
        fig.line(bcx, bcy - 48.0, bcx, 558.0, PX_SW["hair"], "centre"),
        # Dashed concentric lid envelope
        fig.path(
            f"M{bcx - r_lid:.1f},{bcy:.1f} A{r_lid:.1f},{r_lid:.1f} 0 0 1 {bcx + r_lid:.1f},{bcy:.1f}",
            PX_SW["outline"],
            "none",
            dash="hidden",
        ),
        # Eyeball sphere + iris
        fig.circle(bcx, bcy, br_ball, PX_SW["outline"], PAPER),
    )
    b_iris_l = polar(bcx, bcy, br_ball, 114.0)
    b_iris_r = polar(bcx, bcy, br_ball, 66.0)
    fig.add(
        fig.path(
            f"M{b_iris_l[0]:.1f},{b_iris_l[1]:.1f} A{br_ball:.1f},{br_ball:.1f} 0 0 1 {b_iris_r[0]:.1f},{b_iris_r[1]:.1f}",
            4.2,
            "none",
        ),
        # Central universal pivot
        fig.circle(bcx, bcy, 6.5, PX_SW["outline"], PAPER),
        fig.circle(bcx, bcy, 2.4, 0, INK, "none"),
        fig.line(bcx - 9.0, bcy, bcx + 9.0, bcy, PX_SW["hair"]),
        fig.line(bcx, bcy - 9.0, bcx, bcy + 9.0, PX_SW["hair"]),
        # Rear servo keep-out blocks: YAW (-X) and PITCH (X=0)
        fig.rect(94.0, 558.0, 68.0, 28.0, PX_SW["outline"], PAPER, dash="hidden"),
        fig.text(128.0, 576.0, "YAW (-X)", 10.0, 700, "middle"),
        fig.rect(170.0, 558.0, 68.0, 28.0, PX_SW["outline"], PAPER, dash="hidden"),
        fig.text(204.0, 576.0, "PITCH", 10.0, 700, "middle"),
    )

    yaw_lug = (bcx - 22.0, bcy + 23.0)
    yaw_srv = (128.0, 558.0)
    pitch_lug = (bcx, bcy + 22.6)
    pitch_srv = (bcx, 558.0)

    for (x0, y0), (x1, y1) in ((yaw_lug, yaw_srv), (pitch_lug, pitch_srv)):
        fig.add(
            fig.line(x0, y0, x1, y1, 4.4, stroke=INK, cap="round"),
            fig.line(x0, y0, x1, y1, 1.7, stroke=PAPER, cap="round"),
            fig.circle(x0, y0, 3.6, PX_SW["med"], PAPER),
            fig.circle(x0, y0, 1.2, 0, INK, "none"),
            fig.circle(x1, y1, 3.6, PX_SW["med"], PAPER),
            fig.circle(x1, y1, 1.2, 0, INK, "none"),
        )

    lid_b_pt = polar(bcx, bcy, r_lid, 36.0)
    fig.add(
        fig.text(bcx + 14.0, 534.0, "X = 0", 10.0, 700, "start"),
        fig.text(bcx + 14.0, 548.0, "(+Z LUG)", 10.0, 400, "start"),
        fig.leader(
            bcx - 6.5,
            bcy + 1.5,
            116.0,
            492.0,
            -12.0,
            [("CENTRAL", 10.0, 700), ("U-JOINT", 10.0, 700)],
            line_step=14.0,
        ),
        fig.leader(
            lid_b_pt[0],
            lid_b_pt[1],
            274.0,
            450.0,
            12.0,
            [("CONCENTRIC", 10.0, 700), ("LID ENV.", 10.0, 400)],
            line_step=14.0,
        ),
        fig.hdim(bcx - r_lid, bcx + r_lid, 418.0, bcy - 2.0, "~36 mm", size=10.0, marker="SLASH"),
    )

    # --- Full-width Horizontal Side-Elevation Inset (+Z PITCH) ---
    ix, iy, iw, ih = 32.0, 600.0, 356.0, 108.0
    fig.add(
        fig.rect(ix, iy, iw, ih, PX_SW["thin"], PAPER),
        f'<rect x="{ix:.1f}" y="{iy:.1f}" width="{iw:.1f}" height="20.0" fill="{INK}"/>',
        fig.text(ix + iw / 2.0, iy + 14.0, "SIDE ELEV. (+Z PITCH) \u00b7 45\u00b0 LUG", 10.0, 700, "middle", fill=PAPER),
    )

    scx, scy = 228.0, 666.0
    sr = 23.0
    sp_lug = polar(scx, scy, sr, 135.0)
    sp_srv = (ix + 48.0, sp_lug[1])
    s_i0 = polar(scx, scy, sr, 24.0)
    s_i1 = polar(scx, scy, sr, -24.0)
    pa0 = polar(scx, scy, sr + 9.0, 32.0)
    pa1 = polar(scx, scy, sr + 9.0, -32.0)
    bx_off = ix + 114.0

    fig.add(
        fig.line(ix + 14.0, scy, scx + sr + 28.0, scy, PX_SW["hair"], "centre"),
        fig.line(scx, iy + 26.0, scx, scy + 32.0, PX_SW["hair"], "centre"),
        fig.signal_arrow(scx, scy - sr - 3.0, scx, iy + 26.0, PX_SW["thin"], marker="OPEN_ARROW"),
        fig.text(scx + 8.0, iy + 36.0, "+Z", 10.0, 700, "start"),
        # Rear SRV keep-out block
        fig.rect(ix + 14.0, scy - 24.0, 34.0, 48.0, PX_SW["med"], PAPER, dash="hidden"),
        fig.text(ix + 31.0, scy + 4.0, "SRV", 10.0, 700, "middle"),
        # Eyeball + iris + central pivot
        fig.circle(scx, scy, sr, PX_SW["outline"], PAPER),
        fig.path(f"M{s_i0[0]:.1f},{s_i0[1]:.1f} A{sr:.1f},{sr:.1f} 0 0 1 {s_i1[0]:.1f},{s_i1[1]:.1f}", 3.8, "none"),
        fig.circle(scx, scy, 4.0, PX_SW["med"], PAPER),
        fig.circle(scx, scy, 1.4, 0, INK, "none"),
        # Horizontal pitch pushrod from SRV to +Z 45 deg lug
        fig.line(sp_srv[0], sp_srv[1], sp_lug[0], sp_lug[1], 4.2, stroke=INK, cap="round"),
        fig.line(sp_srv[0], sp_srv[1], sp_lug[0], sp_lug[1], 1.6, stroke=PAPER, cap="round"),
        fig.circle(sp_srv[0], sp_srv[1], 3.0, PX_SW["thin"], PAPER),
        fig.circle(sp_lug[0], sp_lug[1], 3.2, PX_SW["med"], PAPER),
        fig.circle(sp_lug[0], sp_lug[1], 1.1, 0, INK, "none"),
        # +Z offset dimension tick
        fig.line(bx_off, scy, bx_off, sp_lug[1], PX_SW["thin"], marker_start="TICK", marker_end="TICK"),
        fig.text(bx_off + 6.0, (scy + sp_lug[1]) / 2.0 + 3.5, "+Z", 10.0, 700, "start"),
        # Pitch sweep arc
        fig.path(
            f"M{pa0[0]:.1f},{pa0[1]:.1f} A{sr + 9.0:.1f},{sr + 9.0:.1f} 0 0 1 {pa1[0]:.1f},{pa1[1]:.1f}",
            PX_SW["thin"],
            "none",
            marker_start="OPEN_ARROW",
            marker_end="OPEN_ARROW",
        ),
        fig.text(280.0, scy - 6.0, "45\u00b0 LUG DRIVES", 10.0, 700, "start"),
        fig.text(280.0, scy + 10.0, "PITCH TORQUE", 10.0, 400, "start"),
        # Panel B verdict
        fig.text(W / 2.0, 728.0, "~36 MM FRONT WIDTH \u00b7 LIDS CLEAR CLEANLY", 10.0, 700, "middle"),
    )

    return fig.render()


# =============================================================================
# 9. bench-wiring-mobile.svg (420 x 856)
# =============================================================================
def build_bench_wiring_mobile() -> str:
    h = 856
    fig = BlueprintFigure(
        sid="bwm",
        width=W,
        height=h,
        fig_code="FIG 03",
        title="BENCH WIRING \u00b7 4-SERVO SINGLE EYE",
        right_tag="",
        desc=(
            "Mobile portrait electrical schematic showing Host PC (MicroPython REPL 2.1 / 2.2) connected over USB to a Pico/RP2040 (GP4 SDA, GP5 SCL, 3V3, GND), "
            "driving a PCA9685 breakout (SDA, SCL, VCC, GND, OE onboard pull-down, V+) over bidirectional I2C with onboard 10 kOhm pull-ups to 3.3 V, "
            "while a dedicated 5.0 V regulated >= 4 A bench PSU feeds V+ through a series 5 A fuse, SPST kill switch, and 1000 uF 16 V bulk capacitor "
            "at the PCA9685 V+ terminal over a solid common ground to four MG90S servos (+/-35 deg yaw, +/-20 deg pitch, lids) on a 3-wire bus (PWM / V+ / GND: ORG / RED / BRN), "
            "with a warning not to wire logic-header V+ to Pico 3V3."
        ),
        spec_lines=[
            ("5.0 V REG \u2265 4 A \u00b7 1000 \u00b5F AT PCA9685 V+ \u00b7 COMMON GND", 10.0, 700),
            ("NO SERVO PWR OFF USB \u00b7 5 A FUSE + SPST KILL IN SERIES", 10.0, 400),
        ],
    )

    # -------------------------------------------------------------------------
    # TIER 1 (TOP): HOST PC --USB--> PICO / RP2040
    # -------------------------------------------------------------------------
    fig.add(
        fig.ic_block(
            28.0,
            60.0,
            118.0,
            74.0,
            "HOST PC",
            [
                ("MicroPython REPL", 10.0, 400),
                ("2.1 / 2.2", 10.0, 700),
            ],
            hdr_h=21.0,
            line_step=18.0,
        ),
        fig.signal_arrow(146.0, 97.0, 190.0, 97.0, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(168.0, 88.0, "USB", 10.0, 700, "middle"),
        fig.ic_block(
            192.0,
            60.0,
            200.0,
            74.0,
            "PICO / RP2040",
            [
                ("3.3 V MCU \u00b7 400 kHz I2C", 10.0, 700),
                ("USB Logic Only", 10.0, 400),
            ],
            hdr_h=21.0,
            line_step=18.0,
        ),
    )

    # -------------------------------------------------------------------------
    # TIER 2 (MIDDLE): BENCH PSU + SAFETY RAIL (LEFT) & I2C + COMMON GND (RIGHT)
    # -------------------------------------------------------------------------
    # Left: Dedicated 5.0 V REG >= 4 A Bench PSU (double-border block)
    psu_x, psu_y, psu_w, psu_h = 28.0, 152.0, 174.0, 96.0
    fig.add(
        fig.ic_block(
            psu_x,
            psu_y,
            psu_w,
            psu_h,
            "BENCH PSU \u00b7 5.0 V REG",
            [
                ("5.0 V REG \u00b7 \u2265 4 A", 10.0, 700),
                ("5.0 V REG \u00b7 COOLER STALL", 10.0, 400),
                ("NO SERVO PWR OFF USB", 10.0, 700),
            ],
            double_border=True,
            hdr_h=21.0,
            line_step=19.0,
        )
    )

    # PCA9685 top y-anchor
    pca_top = 406.0

    # Right vertical logic/I2C/GND bus from Pico (y=134) down to PCA9685 (y=406)
    x_sda = 224.0
    x_scl = 266.0
    x_3v3 = 308.0
    x_oe = 342.0
    x_lgnd = 376.0

    # Run vertical bus wires from Pico (y=134) down to PCA9685 (y=406)
    fig.add(
        fig.signal_arrow(x_sda, 138.0, x_sda, pca_top - 4.0, PX_SW["med"], both=True, marker="OPEN_ARROW"),
        fig.signal_arrow(x_scl, 138.0, x_scl, pca_top - 4.0, PX_SW["med"], both=True, marker="OPEN_ARROW"),
        fig.signal_arrow(x_3v3, 134.0, x_3v3, pca_top - 4.0, PX_SW["med"], both=False, marker="OPEN_ARROW"),
        fig.line(x_lgnd, 134.0, x_lgnd, pca_top, PX_SW["outline"]),
        # Top pin knockout tags cleanly staggered near y=158
        fig.knockout_label(x_sda, 158.0, "GP4", 10.0, 700, pad_x=4.0),
        fig.knockout_label(x_scl, 158.0, "GP5", 10.0, 700, pad_x=4.0),
        fig.knockout_label(x_3v3, 158.0, "3V3", 10.0, 700, pad_x=4.0),
        fig.knockout_label(x_lgnd, 158.0, "GND", 10.0, 700, pad_x=4.0),
    )

    # Onboard 10 kOhm Pull-ups to 3.3 V (horizontal IEC resistors from x_3v3 left to x_scl and x_sda)
    pu_scl_y = 224.0
    pu_sda_y = 248.0
    fig.add(
        # Label above pull-ups (clear of lines via paper knockout)
        fig.knockout_label(300.0, 192.0, "ONBOARD 10 k\u03a9 PULL-UPS", 10.0, 700, pad_x=6.0),
        fig.knockout_label(300.0, 208.0, "(ADAFRUIT 815 \u00b7 TO 3V3)", 10.0, 400, pad_x=6.0),
        # SCL pull-up (3V3 -> IEC resistor -> SCL)
        fig.circle(x_3v3, pu_scl_y, 2.5, 0, INK, "none"),
        fig.circle(x_scl, pu_scl_y, 2.5, 0, INK, "none"),
        fig.line(x_3v3, pu_scl_y, x_scl, pu_scl_y, PX_SW["thin"]),
        fig.rect((x_scl + x_3v3) / 2.0 - 7.0, pu_scl_y - 3.2, 14.0, 6.4, PX_SW["thin"], PAPER),
        # SDA pull-up (3V3 -> hop over SCL -> IEC resistor -> SDA)
        fig.circle(x_3v3, pu_sda_y, 2.5, 0, INK, "none"),
        fig.circle(x_sda, pu_sda_y, 2.5, 0, INK, "none"),
        fig.line(x_3v3, pu_sda_y, x_scl + 4.5, pu_sda_y, PX_SW["thin"]),
        fig.path(f"M{x_scl + 4.5:.1f},{pu_sda_y:.1f} A4.5,4.5 0 0 0 {x_scl - 4.5:.1f},{pu_sda_y:.1f}", PX_SW["thin"], "none"),
        fig.line(x_scl - 4.5, pu_sda_y, x_sda, pu_sda_y, PX_SW["thin"]),
        fig.rect((x_sda + x_scl) / 2.0 - 7.0, pu_sda_y - 3.2, 14.0, 6.4, PX_SW["thin"], PAPER),
    )

    # Power Rail V+ (5.0 V REG) descending from PSU (x=54) through 5 A FUSE + SPST KILL + 1000 uF CAP -> PCA9685 V+
    x_vplus = 54.0
    x_pgnd = 178.0
    y_cgnd = 354.0

    # V+ heavy rail: PSU bottom (248) -> 5 A FUSE (260..286) -> SPST KILL (302..330) -> PCA9685 V+ (406)
    fig.add(
        fig.line(x_vplus, psu_y + psu_h, x_vplus, 260.0, PX_SW["heavy"]),
        # Vertical 5 A IEC Fuse
        fig.rect(x_vplus - 6.0, 260.0, 12.0, 26.0, PX_SW["outline"], PAPER),
        fig.line(x_vplus, 260.0, x_vplus, 286.0, PX_SW["med"]),
        fig.text(x_vplus + 14.0, 277.0, "5 A FUSE", 10.0, 700, "start"),
        # Wire to SPST Kill Switch
        fig.line(x_vplus, 286.0, x_vplus, 302.0, PX_SW["heavy"]),
        # Vertical SPST Kill Switch (terminals + angled knife blade)
        fig.circle(x_vplus, 302.0, 3.0, PX_SW["outline"], PAPER),
        fig.circle(x_vplus, 330.0, 3.0, PX_SW["outline"], PAPER),
        fig.line(x_vplus + 1.5, 304.5, x_vplus + 14.0, 327.0, PX_SW["heavy"]),
        fig.text(x_vplus + 18.0, 320.0, "SPST KILL", 10.0, 700, "start"),
        # Heavy V+ rail into PCA9685 V+ with solid arrowhead
        fig.line(x_vplus, 333.0, x_vplus, pca_top - 8.0, PX_SW["heavy"]),
        f'<polygon points="{x_vplus:.1f},{pca_top:.1f} {x_vplus - 4.2:.1f},{pca_top - 10.0:.1f} {x_vplus + 4.2:.1f},{pca_top - 10.0:.1f}" fill="{INK}"/>',
        fig.text(x_vplus - 10.0, 348.0, "V+", 10.0, 700, "end"),
    )

    # Solid Common GND bus: PSU GND (x_pgnd=178) down to PCA9685 GND, tied horizontally at y_cgnd=354 to Pico GND (x_lgnd=374)!
    # Note: y_cgnd = 354 crosses SDA(234), SCL(278), 3V3(324) -> draw crisp horizontal bridge hops!
    fig.add(
        fig.line(x_pgnd, psu_y + psu_h, x_pgnd, pca_top, PX_SW["outline"]),
        fig.circle(x_pgnd, y_cgnd, 3.2, 0, INK, "none"),
        fig.circle(x_lgnd, y_cgnd, 3.2, 0, INK, "none"),
        # Horizontal COMMON GND wire hopping cleanly over SDA, SCL, 3V3
        fig.line(x_pgnd, y_cgnd, x_sda - 5.0, y_cgnd, PX_SW["outline"]),
        fig.path(f"M{x_sda - 5.0:.1f},{y_cgnd:.1f} A5.0,5.0 0 0 1 {x_sda + 5.0:.1f},{y_cgnd:.1f}", PX_SW["outline"], "none"),
        fig.line(x_sda + 5.0, y_cgnd, x_scl - 5.0, y_cgnd, PX_SW["outline"]),
        fig.path(f"M{x_scl - 5.0:.1f},{y_cgnd:.1f} A5.0,5.0 0 0 1 {x_scl + 5.0:.1f},{y_cgnd:.1f}", PX_SW["outline"], "none"),
        fig.line(x_scl + 5.0, y_cgnd, x_3v3 - 5.0, y_cgnd, PX_SW["outline"]),
        fig.path(f"M{x_3v3 - 5.0:.1f},{y_cgnd:.1f} A5.0,5.0 0 0 1 {x_3v3 + 5.0:.1f},{y_cgnd:.1f}", PX_SW["outline"], "none"),
        fig.line(x_3v3 + 5.0, y_cgnd, x_lgnd, y_cgnd, PX_SW["outline"]),
        # 3-bar Earth symbol descending from COMMON GND at x=198
        fig.earth(198.0, y_cgnd, dot=True),
        fig.knockout_label(292.0, y_cgnd - 18.0, "COMMON GND (SOLID)", 10.0, 700, pad_x=6.0),
    )

    # Polarized 1000 uF / 16 V Bulk Capacitor bridged horizontally between V+ (x=54) and GND (x=178) at y=364!
    cap_y = 368.0
    cap_mx = (x_vplus + x_pgnd) / 2.0  # 116.0
    fig.add(
        fig.circle(x_vplus, cap_y, 3.0, 0, INK, "none"),
        fig.circle(x_pgnd, cap_y, 3.0, 0, INK, "none"),
        fig.line(x_vplus, cap_y, cap_mx - 5.0, cap_y, PX_SW["outline"]),
        fig.line(cap_mx - 5.0, cap_y - 10.0, cap_mx - 5.0, cap_y + 10.0, PX_SW["heavy"]),
        fig.text(cap_mx - 14.0, cap_y - 6.0, "+", 10.5, 700, "middle"),
        fig.path(
            f"M{cap_mx + 6.0:.1f},{cap_y - 10.0:.1f} Q{cap_mx - 1.0:.1f},{cap_y:.1f} {cap_mx + 6.0:.1f},{cap_y + 10.0:.1f}",
            PX_SW["outline"],
            "none",
        ),
        fig.line(cap_mx + 3.0, cap_y, x_pgnd, cap_y, PX_SW["outline"]),
        fig.text(cap_mx, cap_y + 24.0, "1000 \u00b5F / 16 V", 10.0, 700, "middle"),
    )

    # -------------------------------------------------------------------------
    # TIER 3: PCA9685 BREAKOUT + 4x CHANNELS -> 3-WIRE BUS -> 4x MG90S SERVOS
    # -------------------------------------------------------------------------
    # Top full-width PCA9685 terminal header block (y = 406..470)
    pca_hdr_h = 64.0
    fig.add(
        fig.rect(28.0, pca_top, 364.0, pca_hdr_h, PX_SW["outline"], PAPER),
        f'<rect x="28.0" y="{pca_top + 24.0:.1f}" width="364.0" height="22.0" fill="{INK}"/>',
        fig.text(W / 2.0, pca_top + 39.0, "PCA9685 BREAKOUT \u00b7 16-CH 12-BIT \u00b7 50 Hz \u00b7 0x40", 10.0, 700, "middle", fill=PAPER),
        # Top-edge terminal labels aligned right below incoming wires
        fig.text(x_vplus, pca_top + 16.0, "V+", 10.0, 700, "middle"),
        fig.text(x_pgnd, pca_top + 16.0, "GND", 10.0, 700, "middle"),
        fig.text(x_sda, pca_top + 16.0, "SDA", 10.0, 700, "middle"),
        fig.text(x_scl, pca_top + 16.0, "SCL", 10.0, 700, "middle"),
        fig.text(x_3v3, pca_top + 16.0, "VCC", 10.0, 700, "middle"),
        fig.text(x_oe, pca_top + 16.0, "OE", 10.0, 700, "middle"),
        fig.text(x_lgnd, pca_top + 16.0, "GND", 10.0, 700, "middle"),
        fig.text(W / 2.0, pca_top + 59.0, "OE (ONBOARD PULL-DOWN) \u00b7 SERVO RAIL ON V+", 10.0, 400, "middle"),
    )

    # Lower PCA9685 channel bank (left x=28..146) -> 3-wire servo bus -> 4x MG90S Servos (right x=204..392)
    ch_box_top = pca_top + pca_hdr_h  # 470.0
    ch_box_h = 152.0
    fig.add(
        fig.rect(28.0, ch_box_top, 118.0, ch_box_h, PX_SW["outline"], PAPER),
        fig.text(175.0, ch_box_top + 13.0, "3-WIRE", 10.0, 700, "middle"),
    )

    channels = [
        ("CH0 \u00b7 YAW", "MG90S \u00b7 Yaw (\u00b135\u00b0)"),
        ("CH1 \u00b7 PITCH", "MG90S \u00b7 Pitch (\u00b120\u00b0)"),
        ("CH2 \u00b7 UP LID", "MG90S \u00b7 Upper Lid"),
        ("CH3 \u00b7 LO LID", "MG90S \u00b7 Lower Lid"),
    ]
    row_y0 = ch_box_top + 23.0
    row_step = 31.0
    row_h = 24.0
    for i, (ch_lbl, servo_lbl) in enumerate(channels):
        ry = row_y0 + i * row_step
        rmid = ry + row_h / 2.0
        fig.add(
            fig.rect(36.0, ry, 102.0, row_h, PX_SW["thin"], PAPER),
            fig.text(87.0, rmid + 3.5, ch_lbl, 10.0, 700, "middle"),
            _servo_bus_lead(fig, 146.0, 202.0, rmid),
            fig.rect(204.0, ry - 1.0, 188.0, row_h + 2.0, PX_SW["outline"], PAPER),
            fig.text(298.0, rmid + 3.5, servo_lbl, 10.0, 700, "middle"),
        )

    # Logic-header V+ safety warning & physical 3-pin servo header order
    fig.add(
        fig.text(
            W / 2.0,
            ch_box_top + ch_box_h + 17.0,
            "DO NOT WIRE LOGIC-HEADER V+ TO PICO 3V3",
            10.0,
            700,
            "middle",
        ),
        fig.text(
            W / 2.0,
            ch_box_top + ch_box_h + 35.0,
            "SERVO HEADER: PWM \u00b7 V+ \u00b7 GND (ORG / RED / BRN)",
            10.0,
            700,
            "middle",
        ),
    )

    # -------------------------------------------------------------------------
    # TIER 4: COMPACT 2x2 LINE KEY BOX (y = 674..770)
    # -------------------------------------------------------------------------
    kx, ky, kw, kh = 28.0, 674.0, 364.0, 96.0
    fig.add(
        fig.rect(kx, ky, kw, kh, PX_SW["thin"], PAPER),
        fig.text(kx + 10.0, ky + 16.0, "LINE KEY", 10.0, 700, "start"),
        fig.line(kx, ky + 23.0, kx + kw, ky + 23.0, PX_SW["hair"]),
        # Col 1 Row 1: 5.0 V power rail
        fig.line(kx + 10.0, ky + 43.0, kx + 38.0, ky + 43.0, PX_SW["heavy"]),
        fig.text(kx + 46.0, ky + 47.0, "5.0 V POWER RAIL", 10.0, 400, "start"),
        # Col 1 Row 2: Solid common GND
        fig.line(kx + 10.0, ky + 74.0, kx + 38.0, ky + 74.0, PX_SW["outline"]),
        fig.text(kx + 46.0, ky + 78.0, "COMMON GND", 10.0, 400, "start"),
        # Col 2 Row 1: 3.3 V I2C bidirectional
        fig.signal_arrow(kx + 194.0, ky + 43.0, kx + 220.0, ky + 43.0, PX_SW["med"], both=True, marker="OPEN_ARROW"),
        fig.text(kx + 228.0, ky + 47.0, "3.3 V I2C (BIDIR)", 10.0, 400, "start"),
        # Col 2 Row 2: 3-wire servo bus
        fig.line(kx + 192.0, ky + 74.0, kx + 222.0, ky + 74.0, PX_SW["outline"]),
        fig.line(kx + 200.0, ky + 78.5, kx + 204.0, ky + 69.5, PX_SW["thin"]),
        fig.line(kx + 205.0, ky + 78.5, kx + 209.0, ky + 69.5, PX_SW["thin"]),
        fig.line(kx + 210.0, ky + 78.5, kx + 214.0, ky + 69.5, PX_SW["thin"]),
        fig.text(kx + 228.0, ky + 78.0, "3-WIRE SERVO BUS", 10.0, 400, "start"),
    )

    return fig.render()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    builders = [
        ("class-1-overview-mobile.svg", build_class_1_overview_mobile),
        ("glossary-brownout-mobile.svg", build_glossary_brownout_mobile),
        ("glossary-concentric-pivot-mobile.svg", build_glossary_concentric_pivot_mobile),
        ("glossary-eyelid-pitch-coupling-mobile.svg", build_glossary_eyelid_pitch_coupling_mobile),
        ("glossary-grashof-condition-mobile.svg", build_glossary_grashof_condition_mobile),
        ("glossary-saccade-mobile.svg", build_glossary_saccade_mobile),
        ("glossary-transmission-angle-mobile.svg", build_glossary_transmission_angle_mobile),
        ("gimbal-vs-pushrod-mobile.svg", build_gimbal_vs_pushrod_mobile),
        ("bench-wiring-mobile.svg", build_bench_wiring_mobile),
    ]
    for name, fn in builders:
        path = OUT_DIR / name
        path.write_text(fn(), encoding="utf-8")
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
