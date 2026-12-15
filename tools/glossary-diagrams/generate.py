#!/usr/bin/env python3
"""Generate 7 Mode B monochrome technical blueprint SVGs for Class 1 & Glossary.

Outputs to glossary-diagrams/out/*.svg using the canonical blueprint-diagrams kit.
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


# =============================================================================
# 1. class-1-overview.svg (880 x 360)
# =============================================================================
def build_class_1_overview() -> str:
    fig = BlueprintFigure(
        sid="c1ov",
        width=880,
        height=360,
        fig_code="FIG C1",
        title="CLASS 1 DESTINATION: 2D LOOP \u2192 2.5D STEERED BALL \u2192 3D CONCENTRIC BLINK",
        right_tag="NOT TO PRINT SCALE",
        desc=(
            "Three-panel architectural progression of the three Class 1 physical cardboard rigs: "
            "1.1 2D four-bar crank-rocker loop (100/30/90/70 mm, measured rocker swing), "
            "1.2 2.5D steered ping-pong ball eye (40 mm ball behind 34 mm window with 30-54-30 parallelogram, +/-35 deg yaw), "
            "and 1.3 3D concentric blink lid (40 mm ball on X-stand with R23..R25 lid, 65 deg blink, +3.0 mm gap), "
            "mapped to the real 4-servo eye."
        ),
        spec_lines=[
            (
                "THREE CARD RIGS IN ONE AFTERNOON \u00b7 1:1 LETTER / A4 SHEETS \u00b7 THEN CLASS 2 ADDS SERVOS & PRINTED TOLERANCES",
                9.0,
                700,
            )
        ],
    )

    pw = 254.0
    gap = 31.0
    x0s = [28.0, 28.0 + pw + gap, 28.0 + 2.0 * (pw + gap)]  # 28, 313, 598 -> right edge 852
    py0, py1 = 58.0, 300.0
    map_y = 272.0

    for px in x0s:
        fig.add(
            fig.rect(px, py0, pw, py1 - py0, PX_SW["med"], PAPER),
            fig.line(px, py0 + 26.0, px + pw, py0 + 26.0, PX_SW["hair"]),
            fig.line(px, map_y, px + pw, map_y, PX_SW["thin"]),
        )

    for gx in (x0s[0] + pw, x0s[1] + pw):
        fig.add(fig.signal_arrow(gx + 5.0, 174.0, gx + gap - 5.0, 174.0, PX_SW["outline"], marker="OPEN_ARROW"))

    # -------------------------------------------------------------------------
    # PANEL 1.1: 2D PLANAR LOOP (Four-bar crank-rocker 100/30/90/70 mm)
    # -------------------------------------------------------------------------
    p1x = x0s[0]
    fig.add(
        fig.badge(p1x + 6.0, py0 + 4.0, "1.1", 30.0, 18.0, 10.0),
        fig.text(p1x + 44.0, py0 + 16.5, "2D PLANAR LOOP", 10.0, 700, "start"),
    )

    # Kinematics: d=100, a=30, b=90, c=70 at scale 1.05 px/mm
    s1 = 1.05
    d_mm, a_mm, b_mm, c_mm = 100.0, 30.0, 90.0, 70.0
    o2 = (p1x + 76.0, 184.0)
    o4 = (o2[0] + d_mm * s1, o2[1])
    a_r, b_r, c_r = a_mm * s1, b_mm * s1, c_mm * s1

    # Dotted coupler midpoint trace over full 360 deg crank rotation (UPPER branch!)
    trace_pts = []
    for deg in range(0, 360, 4):
        pa = polar(o2[0], o2[1], a_r, float(deg))
        pb = _circle_intersect_top(pa, b_r, o4, c_r)
        trace_pts.append(((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0))
    trace_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in trace_pts) + " Z"

    # Rocker sweep limits (exact: 92.05 deg to 143.82 deg from +X)
    beta_min = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm + a_mm) ** 2) / (2 * d_mm * c_mm)))
    beta_max = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm - a_mm) ** 2) / (2 * d_mm * c_mm)))
    ang_r1 = 180.0 - beta_min  # 92.05 deg
    ang_r2 = 180.0 - beta_max  # 143.82 deg
    r_b1 = polar(o4[0], o4[1], c_r, ang_r1)
    r_b2 = polar(o4[0], o4[1], c_r, ang_r2)

    # Active pose at theta = 62 deg (UPPER branch!)
    pa_cur = polar(o2[0], o2[1], a_r, 62.0)
    pb_cur = _circle_intersect_top(pa_cur, b_r, o4, c_r)

    fig.add(
        fig.line(o2[0] - 42.0, o2[1], o4[0] + 20.0, o4[1], PX_SW["hair"], "centre"),
        fig.circle(o2[0], o2[1], a_r, PX_SW["thin"], "none", dash="fine"),
        # Rocker extreme ghost lines + sweep arc
        fig.line(o4[0], o4[1], r_b1[0], r_b1[1], PX_SW["hair"], "fine"),
        fig.line(o4[0], o4[1], r_b2[0], r_b2[1], PX_SW["hair"], "fine"),
        fig.rotary_arc(o4[0], o4[1], c_r + 10.0, ang_r1, ang_r2, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        # Dotted coupler loop
        fig.path(trace_d, PX_SW["med"], "none", dash="trace"),
        # Links
        fig.line(o2[0], o2[1], pa_cur[0], pa_cur[1], PX_SW["heavy"]),
        fig.line(pa_cur[0], pa_cur[1], pb_cur[0], pb_cur[1], PX_SW["outline"]),
        fig.line(o4[0], o4[1], pb_cur[0], pb_cur[1], PX_SW["outline"]),
        # Grounded pivots + moving pins
        _ground_triangle(fig, o2[0], o2[1], 14.0, 10.0),
        _ground_triangle(fig, o4[0], o4[1], 14.0, 10.0),
        _pin(fig, pa_cur[0], pa_cur[1], 3.0),
        _pin(fig, pb_cur[0], pb_cur[1], 3.0),
        # Labels
        fig.text(o4[0] - 30.0, 96.0, "?\u00b0", 9.5, 700, "middle"),
        fig.text(p1x + 48.0, 144.0, "360\u00b0", 9.0, 700, "middle"),
        fig.text(p1x + pw / 2.0, 232.0, "100 / 30 / 90 / 70 mm", 9.0, 700, "middle"),
        fig.text(p1x + pw / 2.0, 248.0, "CRANK-ROCKER + COUPLER LOOP", 9.0, 400, "middle"),
        fig.text(p1x + pw / 2.0, 262.0, "4 STRIPS \u00b7 4 BRADS \u00b7 SHEET 0", 9.0, 400, "middle"),
        fig.text(p1x + pw / 2.0, map_y + 17.5, "MAPS TO: SERVO HORN + PUSHROD", 9.0, 700, "middle"),
    )

    # -------------------------------------------------------------------------
    # PANEL 1.2: 2.5D STEERED EYE (Top-Down Ø40 ball + Ø34 window + 30-54-30)
    # -------------------------------------------------------------------------
    p2x = x0s[1]
    fig.add(
        fig.badge(p2x + 6.0, py0 + 4.0, "1.2", 30.0, 18.0, 10.0),
        fig.text(p2x + 44.0, py0 + 16.5, "2.5D STEERED EYE", 10.0, 700, "start"),
    )

    s2 = 1.45  # px/mm -> R20 = 29 px, 30mm arm = 43.5 px, 54mm straw = 78.3 px, Ø34 = 49.3 px
    yaw_deg = 22.0
    o_hand = (p2x + 56.0, 162.0)
    o_ball = (o_hand[0] + 54.0 * s2, o_hand[1])
    r_ball = 20.0 * s2
    arm_len = 30.0 * s2
    win_half = 17.0 * s2
    fp_x = o_ball[0] + r_ball + 6.0

    arm_ang = -90.0 + yaw_deg
    p_hand_tip = polar(o_hand[0], o_hand[1], arm_len, arm_ang)
    p_ball_tip = polar(o_ball[0], o_ball[1], arm_len, arm_ang)
    p_handle = polar(o_hand[0], o_hand[1], 30.0, 90.0 + yaw_deg)
    p_pupil = polar(o_ball[0], o_ball[1], r_ball, yaw_deg)
    p_gaze_end = polar(o_ball[0], o_ball[1], r_ball + 19.0, yaw_deg)

    fig.add(
        fig.line(p2x + 16.0, o_ball[1], fp_x + 38.0, o_ball[1], PX_SW["hair"], "centre"),
        fig.rect(fp_x, o_ball[1] - 46.0, 6.0, 46.0 - win_half, PX_SW["outline"], PAPER),
        fig.rect(fp_x, o_ball[1] + win_half, 6.0, 46.0 - win_half, PX_SW["outline"], PAPER),
        fig.circle(o_ball[0], o_ball[1], r_ball, PX_SW["outline"], PAPER),
        fig.circle(p_pupil[0], p_pupil[1], 4.0, 0, INK, "none"),
        fig.signal_arrow(p_pupil[0], p_pupil[1], p_gaze_end[0], p_gaze_end[1], PX_SW["med"], marker="OPEN_ARROW"),
        fig.rotary_arc(o_ball[0], o_ball[1], r_ball + 26.0, -35.0, 35.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.line(o_hand[0], o_hand[1], p_handle[0], p_handle[1], PX_SW["heavy"]),
        fig.line(o_hand[0], o_hand[1], p_hand_tip[0], p_hand_tip[1], PX_SW["outline"]),
        fig.line(o_ball[0], o_ball[1], p_ball_tip[0], p_ball_tip[1], PX_SW["outline"]),
        fig.line(p_hand_tip[0], p_hand_tip[1], p_ball_tip[0], p_ball_tip[1], PX_SW["heavy"]),
        fig.line(p_hand_tip[0], p_hand_tip[1], p_ball_tip[0], p_ball_tip[1], PX_SW["thin"], stroke=PAPER),
        _pin(fig, o_hand[0], o_hand[1], 3.4),
        _pin(fig, o_ball[0], o_ball[1], 3.4),
        _pin(fig, p_hand_tip[0], p_hand_tip[1], 2.8),
        _pin(fig, p_ball_tip[0], p_ball_tip[1], 2.8),
        fig.text(p2x + 34.0, 118.0, "LEVER", 9.0, 700, "middle"),
        fig.text(o_ball[0], 118.0, "\u00d840 BALL", 9.0, 700, "middle"),
        fig.text(fp_x + 4.0, 108.0, "\u00d834", 9.0, 700, "middle"),
        fig.text(fp_x + 34.0, 198.0, "\u00b135\u00b0", 9.0, 700, "middle"),
        fig.text((p_hand_tip[0] + p_ball_tip[0]) / 2.0, 224.0, "30\u201354\u201330 STRAW", 9.0, 700, "middle"),
        fig.text(p2x + pw / 2.0, 248.0, "1:1 PARALLELOGRAM YAW (TOP)", 9.0, 400, "middle"),
        fig.text(p2x + pw / 2.0, 262.0, "WINDOW MASK \u00b7 SHEET 1", 9.0, 400, "middle"),
        fig.text(p2x + pw / 2.0, map_y + 17.5, "MAPS TO: REAR-DRIVEN YAW", 9.0, 700, "middle"),
    )

    # -------------------------------------------------------------------------
    # PANEL 1.3: 3D CONCENTRIC LID (Side view Ø40 ball on X-stand + R23..R25 lid)
    # -------------------------------------------------------------------------
    p3x = x0s[2]
    fig.add(
        fig.badge(p3x + 6.0, py0 + 4.0, "1.3", 30.0, 18.0, 10.0),
        fig.text(p3x + 44.0, py0 + 16.5, "3D CONCENTRIC LID", 10.0, 700, "start"),
    )

    s3 = 1.95
    c3x, c3y = p3x + 110.0, 168.0
    r3_ball = 20.0 * s3
    r3_in = 23.0 * s3
    r3_out = 25.0 * s3
    base_y = 224.0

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
        fig.line(c3x - 58.0, c3y, c3x + 68.0, c3y, PX_SW["hair"], "centre"),
        fig.line(c3x, c3y - 60.0, c3x, base_y + 2.0, PX_SW["hair"], "centre"),
        fig.path(
            f"M{stand_left[0]:.1f},{stand_left[1]:.1f} L{cradle_l[0]:.1f},{cradle_l[1]:.1f} "
            f"A{r3_ball:.1f},{r3_ball:.1f} 0 0 0 {cradle_r[0]:.1f},{cradle_r[1]:.1f} "
            f"L{stand_right[0]:.1f},{stand_right[1]:.1f} Z",
            PX_SW["med"],
            PAPER,
        ),
        fig.line(c3x, c3y + r3_ball, c3x, base_y, PX_SW["thin"], "fine"),
        fig.line(p3x + 38.0, base_y, p3x + pw - 30.0, base_y, PX_SW["outline"]),
        fig.circle(c3x, c3y, r3_ball, PX_SW["outline"], PAPER),
        fig.path(_arc_path(c3x, c3y, r3_ball, -16.0, 16.0), PX_SW["heavy"], "none"),
        fig.path(closed_lid_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_lid_d, PX_SW["outline"], PAPER),
        fig.line(tail_p[0], tail_p[1], tail_end[0], tail_end[1], PX_SW["med"]),
        fig.pivot(c3x, c3y, r_outer=6.0, cross_half=9.5),
        fig.rotary_arc(c3x, c3y, r3_out + 11.0, -37.0, 28.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(c3x + r3_out + 18.0, 172.0, "65\u00b0", 9.5, 700, "start"),
        fig.text(c3x + r3_out + 18.0, 185.0, "BLINK", 9.0, 400, "start"),
        fig.text(c3x - 52.0, 114.0, "R23..25", 9.0, 700, "middle"),
        fig.leader(gap3_pt[0], gap3_pt[1], c3x + 48.0, 106.0, 8.0, [("+3.0 mm", 9.0, 700)], line_step=12.0),
        fig.text(p3x + pw / 2.0, 248.0, "\u00d840 ON X-STAND \u00b7 UNIFORM GAP", 9.0, 400, "middle"),
        fig.text(p3x + pw / 2.0, 262.0, "COAXIAL SKEWER \u00b7 SHEET 2", 9.0, 400, "middle"),
        fig.text(p3x + pw / 2.0, map_y + 17.5, "MAPS TO: SHARED-ORIGIN EYELID", 9.0, 700, "middle"),
    )

    return fig.render()


# =============================================================================
# 2. glossary-eyelid-pitch-coupling.svg (880 x 320)
# =============================================================================
def build_glossary_eyelid_pitch_coupling() -> str:
    fig = BlueprintFigure(
        sid="gepc",
        width=880,
        height=320,
        fig_code="GLOS 01",
        title="GLOSSARY \u00b7 EYELID-PITCH COUPLING (0\u00d7 STATIC VS +0.75\u00d7 TRACKING)",
        right_tag="3.4 PX/MM \u00b7 NOT TO PRINT SCALE",
        desc=(
            "Side cross-section comparison of a 30 mm eyeball pitched +20 deg upward: "
            "Panel A shows an uncoupled static eyelid (0x) where the iris collides behind the static upper lid, "
            "and Panel B shows +0.75x coupled lid tracking (+15 deg upper lid rotation) preserving a clean 0.8 mm radial gap."
        ),
        spec_lines=[
            (
                "FORMULA: LID_PITCH = BASE_OPEN + 0.75 \u00d7 GAZE_PITCH \u00b7 LOWER LID TRACKS ~0.25\u00d7 \u00b7 KEEPS IRIS UNOCCLUDED ACROSS \u00b120\u00b0",
                9.0,
                700,
            )
        ],
    )

    mid_x = 440.0
    spec_top = 268.0
    fig.add(fig.line(mid_x, 50.0, mid_x, spec_top, PX_SW["med"]))

    sc = 3.4
    r_eye = 15.0 * sc
    r_in = 15.8 * sc
    r_out = 18.0 * sc
    cy = 176.0
    gaze = 20.0
    iris_half = 18.0
    base_up = 26.0
    base_lo = -26.0

    def draw_common_eye(cx: float, coupled: bool) -> None:
        p_dn = polar(cx, cy, r_out + 18.0, -20.0)
        p_up = polar(cx, cy, r_out + 34.0, gaze)
        fig.add(
            fig.line(cx - r_out - 12.0, cy, cx + r_out + 38.0, cy, PX_SW["hair"], "centre"),
            fig.line(cx, cy - r_out - 12.0, cx, cy + r_out + 12.0, PX_SW["hair"], "centre"),
            fig.line(cx, cy, p_dn[0], p_dn[1], PX_SW["thin"], "hidden"),
            fig.text(p_dn[0] + 4.0, p_dn[1] + 3.5, "-20\u00b0 REF", 9.0, 400, "start"),
            fig.circle(cx, cy, r_eye, PX_SW["outline"], PAPER),
            fig.circle(cx, cy, r_eye - 6.0, PX_SW["hair"], "none", dash="fine"),
        )

        i0, i1 = gaze - iris_half, gaze + iris_half
        if not coupled:
            fig.add(
                fig.path(_arc_path(cx, cy, r_eye, i0, base_up), PX_SW["heavy"], "none"),
                fig.path(_arc_path(cx, cy, r_eye, base_up, i1), PX_SW["outline"], "none", dash="fine"),
                fig.path(annular_arc_path(cx, cy, r_eye - 9.0, r_eye, base_up, i1), PX_SW["thin"], "HATCH45"),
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
            fig.rotary_arc(cx, cy, r_out + 17.0, 0.0, gaze, tick_len=3.5, both=False, marker="OPEN_ARROW"),
        )

    # --- PANEL A: UNCOUPLED (0x STATIC LID) ---
    cax = 144.0
    fig.add(
        fig.badge(28.0, 58.0, "A", 22.0, 18.0, 10.0),
        fig.text(58.0, 70.5, "UNCOUPLED (0\u00d7 \u00b7 STATIC LID)", 10.5, 700, "start"),
    )
    draw_common_eye(cax, coupled=False)

    occ_pt = polar(cax, cy, r_eye - 1.0, 32.0)
    gaze_lbl_a = polar(cax, cy, r_out + 28.0, 10.0)
    fig.add(
        fig.text(gaze_lbl_a[0] + 2.0, gaze_lbl_a[1] + 3.0, "+20\u00b0 GAZE", 9.0, 700, "start"),
        fig.leader(
            occ_pt[0],
            occ_pt[1],
            252.0,
            102.0,
            12.0,
            [("IRIS OCCLUDED", 9.5, 700), ("LID STAYS AT 0\u00b0", 9.0, 400)],
            line_step=13.5,
        ),
        fig.fault_badge(246.0, 218.0, "COLLISION / OCCLUDED", w=182.0, h=23.0, size=9.0, band_w=26.0),
        fig.text(337.0, 256.0, "MANNEQUIN STARE", 9.0, 700, "middle"),
        fig.text(cax, 256.0, "\u00d830 mm EYE", 9.0, 400, "middle"),
    )

    # --- PANEL B: COUPLED (+0.75x TRACKS GAZE) ---
    cbx = 568.0
    fig.add(
        fig.badge(452.0, 58.0, "B", 22.0, 18.0, 10.0),
        fig.text(482.0, 70.5, "COUPLED (+0.75\u00d7 \u00b7 TRACKS GAZE)", 10.5, 700, "start"),
    )
    draw_common_eye(cbx, coupled=True)

    lid_arc_r = r_out + 14.0
    lid_lbl_pt = polar(cbx, cy, lid_arc_r + 14.0, 36.0)
    gap_pt = polar(cbx, cy, (r_eye + r_in) / 2.0, 54.0)
    gaze_lbl_b = polar(cbx, cy, r_out + 28.0, 10.0)
    fig.add(
        fig.rotary_arc(cbx, cy, lid_arc_r, base_up, base_up + 15.0, tick_len=3.5, both=False, marker="OPEN_ARROW"),
        fig.text(lid_lbl_pt[0] + 10.0, lid_lbl_pt[1] - 5.0, "+15\u00b0 UPPER LID", 9.5, 700, "start"),
        fig.text(lid_lbl_pt[0] + 10.0, lid_lbl_pt[1] + 8.0, "(0.75 \u00d7 20\u00b0)", 9.0, 400, "start"),
        fig.text(gaze_lbl_b[0] + 2.0, gaze_lbl_b[1] + 3.0, "+20\u00b0 GAZE", 9.0, 700, "start"),
        fig.leader(
            gap_pt[0],
            gap_pt[1],
            658.0,
            88.0,
            12.0,
            [("0.8 mm RADIAL GAP", 9.5, 700), ("IRIS UNOBSTRUCTED", 9.0, 400)],
            line_step=13.5,
        ),
        fig.text(cbx, 256.0, "SHARED (0,0,0) PIVOT", 9.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 3. glossary-transmission-angle.svg (880 x 320)
# =============================================================================
def build_glossary_transmission_angle() -> str:
    fig = BlueprintFigure(
        sid="gtrn",
        width=880,
        height=320,
        fig_code="GLOS 02",
        title="GLOSSARY \u00b7 TRANSMISSION ANGLE (\u03bc) \u2014 TORQUE TRANSFER VS TOGGLE JAM",
        right_tag="KINEMATIC \u00b7 NOT TO SCALE",
        desc=(
            "Three-panel kinematic comparison of linkage transmission angle mu between coupler force F and rocker arm R: "
            "Panel A optimal mu=90 deg (100% tangential torque), Panel B safe limit mu=35-45 deg (force decomposition into F_t and F_r), "
            "and Panel C toggle/jam mu approaching 0 deg (force pushes into pivot pin, lockup)."
        ),
        spec_lines=[
            (
                "EFFECTIVE TORQUE = F \u00b7 R \u00b7 SIN(\u03bc) \u00b7 SHEET 0 FOUR-BAR: \u03bc_MIN = 49.99\u00b0 \u00b7 SHEET 1 HAND-EYE: \u03bc_MIN = 55.00\u00b0",
                9.0,
                700,
            )
        ],
    )

    spec_top = 268.0
    div1 = 16.0 + 848.0 / 3.0
    div2 = 16.0 + 1696.0 / 3.0
    fig.add(
        fig.line(div1, 50.0, div1, spec_top, PX_SW["med"]),
        fig.line(div2, 50.0, div2, spec_top, PX_SW["med"]),
    )

    y_o4 = 224.0
    r_len = 86.0
    y_b = y_o4 - r_len  # 138.0

    # --- PANEL A: OPTIMAL (mu = 90 deg) ---
    ax_o4 = 152.0
    fig.add(
        fig.badge(28.0, 58.0, "A", 22.0, 18.0, 10.0),
        fig.text(58.0, 70.5, "OPTIMAL (\u03bc = 90\u00b0)", 10.0, 700, "start"),
        fig.line(54.0, y_b, ax_o4, y_b, PX_SW["outline"]),
        fig.signal_arrow(72.0, y_b - 12.0, ax_o4 - 16.0, y_b - 12.0, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(104.0, y_b - 18.0, "F (COUPLER)", 9.0, 700, "middle"),
        fig.line(ax_o4, y_o4, ax_o4, y_b, PX_SW["heavy"]),
        fig.text(ax_o4 - 14.0, (y_o4 + y_b) / 2.0 + 4.0, "R", 10.0, 700, "middle"),
        fig.path(f"M{ax_o4 - 11.0:.1f},{y_b:.1f} V{y_b + 11.0:.1f} H{ax_o4:.1f}", PX_SW["thin"], "none"),
        fig.text(ax_o4 - 28.0, y_b + 20.0, "\u03bc=90\u00b0", 9.0, 700, "middle"),
        fig.signal_arrow(ax_o4 + 4.0, y_b, ax_o4 + 78.0, y_b, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(ax_o4 + 44.0, y_b - 10.0, "F_t = 100% F", 9.0, 700, "middle"),
        fig.text(ax_o4 + 44.0, y_b + 18.0, "F_r = 0%", 9.0, 400, "middle"),
        # Clockwise torque sweep arc (84 deg -> 50 deg) matching rightward force F!
        fig.rotary_arc(ax_o4, y_o4, 34.0, 84.0, 50.0, tick_len=3.0, both=False, marker="OPEN_ARROW"),
        fig.text(ax_o4 + 42.0, y_o4 - 22.0, "MAX TORQUE", 9.0, 700, "start"),
        _ground_triangle(fig, ax_o4, y_o4, 16.0, 11.0),
        _pin(fig, ax_o4, y_b, 3.5),
        fig.text(157.0, 256.0, "ALL FORCE TURNS THE ROCKER", 9.0, 400, "middle"),
    )

    # --- PANEL B: SAFE LIMIT (mu = 35-45 deg, drawn at exact 40 deg) ---
    bx_o4 = 434.0
    mu_b = 40.0
    rad_b = math.radians(mu_b)
    c_len_b = 58.0
    b_start = (bx_o4 - c_len_b * math.sin(rad_b), y_b - c_len_b * math.cos(rad_b))
    f_len = 66.0
    ft_len = f_len * math.sin(rad_b)  # 42.4 px
    fr_len = f_len * math.cos(rad_b)  # 50.6 px
    f_tip = (bx_o4 + ft_len, y_b + fr_len)

    fig.add(
        fig.badge(div1 + 12.0, 58.0, "B", 22.0, 18.0, 10.0),
        fig.text(div1 + 42.0, 70.5, "SAFE LIMIT (\u03bc = 35\u00b0\u201345\u00b0)", 10.0, 700, "start"),
        fig.line(bx_o4, y_o4, bx_o4, y_b, PX_SW["heavy"]),
        fig.text(bx_o4 - 14.0, y_o4 - 14.0, "R", 10.0, 700, "middle"),
        fig.line(b_start[0], b_start[1], bx_o4, y_b, PX_SW["outline"]),
        fig.text(b_start[0] - 8.0, b_start[1] + 10.0, "F", 10.0, 700, "end"),
        fig.signal_arrow(bx_o4, y_b, f_tip[0], f_tip[1], PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(bx_o4, y_b, bx_o4 + ft_len, y_b, PX_SW["med"], dash="fine", marker="OPEN_ARROW"),
        fig.signal_arrow(bx_o4, y_b, bx_o4, y_b + fr_len, PX_SW["med"], dash="fine", marker="OPEN_ARROW"),
        fig.line(bx_o4 + ft_len, y_b, f_tip[0], f_tip[1], PX_SW["hair"], "fine"),
        fig.line(bx_o4, y_b + fr_len, f_tip[0], f_tip[1], PX_SW["hair"], "fine"),
        fig.path(_arc_path(bx_o4, y_b, 26.0, -90.0, -90.0 + mu_b), PX_SW["thin"], "none"),
        fig.text(bx_o4 + 14.0, y_b + 36.0, "\u03bc", 9.5, 700, "middle"),
        fig.text(bx_o4 + ft_len + 8.0, y_b + 2.0, "F_t = F\u00b7sin\u03bc", 9.0, 700, "start"),
        fig.text(bx_o4 + ft_len + 8.0, y_b + 15.0, "(TORQUE)", 9.0, 400, "start"),
        fig.text(bx_o4 - 10.0, y_b + fr_len * 0.56, "F_r = F\u00b7cos\u03bc", 9.0, 400, "end"),
        fig.text(bx_o4 - 10.0, y_b + fr_len * 0.56 + 13.0, "(PIN LOAD)", 9.0, 400, "end"),
        fig.text(f_tip[0] + 6.0, f_tip[1] + 4.0, "F", 9.5, 700, "start"),
        _ground_triangle(fig, bx_o4, y_o4, 16.0, 11.0),
        _pin(fig, bx_o4, y_b, 3.5),
        fig.text(440.0, 256.0, "BENCH FLOOR: \u03bc \u2265 30\u00b0\u201345\u00b0", 9.0, 700, "middle"),
    )

    # --- PANEL C: TOGGLE / JAM (mu -> 0 deg, drawn at 8 deg) ---
    cx_o4 = 668.0
    mu_c = 8.0
    rad_c = math.radians(mu_c)
    c_len_c = 44.0
    c_start = (cx_o4 - c_len_c * math.sin(rad_c), y_b - c_len_c * math.cos(rad_c))
    f_len_c = 70.0

    fig.add(
        fig.badge(div2 + 12.0, 58.0, "C", 22.0, 18.0, 10.0),
        fig.text(div2 + 42.0, 70.5, "TOGGLE / JAM (\u03bc \u2192 0\u00b0)", 10.0, 700, "start"),
        fig.line(cx_o4, y_o4, cx_o4, y_b, PX_SW["heavy"]),
        fig.line(c_start[0], c_start[1], cx_o4, y_b, PX_SW["outline"]),
        fig.text(c_start[0] - 10.0, c_start[1] + 10.0, "F", 10.0, 700, "end"),
        fig.signal_arrow(cx_o4 + 12.0, y_b + 2.0, cx_o4 + 12.0, y_b + f_len_c, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(cx_o4 + 24.0, y_b + 30.0, "F_r \u2248 100% F", 9.0, 700, "start"),
        fig.text(cx_o4 + 24.0, y_b + 44.0, "INTO PIVOT PIN", 9.0, 400, "start"),
        fig.line(cx_o4, y_b, cx_o4 + 10.0, y_b, PX_SW["thin"], "fine"),
        fig.text(cx_o4 + 24.0, y_b + 3.0, "F_t \u2192 0", 9.0, 700, "start"),
        _ground_triangle(fig, cx_o4, y_o4, 16.0, 11.0),
        _pin(fig, cx_o4, y_b, 3.5),
        fig.line(cx_o4 - 16.0, y_o4 - 6.0, cx_o4 - 10.0, y_o4, PX_SW["outline"]),
        fig.line(cx_o4 - 16.0, y_o4 + 6.0, cx_o4 - 10.0, y_o4, PX_SW["outline"]),
        fig.line(cx_o4 + 16.0, y_o4 - 6.0, cx_o4 + 10.0, y_o4, PX_SW["outline"]),
        fig.line(cx_o4 + 16.0, y_o4 + 6.0, cx_o4 + 10.0, y_o4, PX_SW["outline"]),
        fig.fault_badge(702.0, 206.0, "BIND / LOCKUP", w=148.0, h=23.0, size=9.0, band_w=26.0),
        fig.text(722.0, 256.0, "COLLINEAR LINKS CANNOT DRIVE", 9.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 4. glossary-grashof-condition.svg (880 x 320)
# =============================================================================
def build_glossary_grashof_condition() -> str:
    fig = BlueprintFigure(
        sid="ggrs",
        width=880,
        height=320,
        fig_code="GLOS 03",
        title="GLOSSARY \u00b7 GRASHOF CONDITION (s + l \u2264 p + q)",
        right_tag="1.10 PX/MM \u00b7 NOT TO PRINT SCALE",
        desc=(
            "Two-panel comparison of Grashof condition using Lesson 0 links (ground 100 mm, coupler 90 mm, rocker 70 mm): "
            "Panel A shows crank s=30 mm (30+100=130 <= 160, +30 mm margin, full 360 deg crank rotation and 51.77 deg rocker swing), "
            "Panel B shows crank s=65 mm (65+100=165 > 160, -5 mm deficit, stalling at +/-151 deg with a 58 deg hatched dead/lockup zone)."
        ),
        spec_lines=[
            (
                "s = SHORTEST \u00b7 l = LONGEST \u00b7 p, q = REMAINING TWO LINKS \u00b7 BOUNDARY AT CRANK = 60.0 MM",
                9.0,
                700,
            )
        ],
    )

    mid_x = 440.0
    spec_top = 268.0
    fig.add(fig.line(mid_x, 50.0, mid_x, spec_top, PX_SW["med"]))

    sc = 1.10
    d_mm, b_mm, c_mm = 100.0, 90.0, 70.0
    d_px, b_px, c_px = d_mm * sc, b_mm * sc, c_mm * sc

    # --- PANEL A: GRASHOF CRANK-ROCKER (s = 30 mm) ---
    a1_mm = 30.0
    a1_px = a1_mm * sc  # 33.0 px
    o2_a = (132.0, 198.0)
    o4_a = (o2_a[0] + d_px, o2_a[1])

    beta_min = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm + a1_mm) ** 2) / (2 * d_mm * c_mm)))
    beta_max = math.degrees(math.acos((d_mm**2 + c_mm**2 - (b_mm - a1_mm) ** 2) / (2 * d_mm * c_mm)))
    ang_r1 = 180.0 - beta_min  # 92.05 deg
    ang_r2 = 180.0 - beta_max  # 143.82 deg
    r1_pt = polar(o4_a[0], o4_a[1], c_px, ang_r1)
    r2_pt = polar(o4_a[0], o4_a[1], c_px, ang_r2)

    # Closed coupler midpoint loop (UPPER branch!)
    loop_pts = []
    for deg in range(0, 360, 4):
        pa = polar(o2_a[0], o2_a[1], a1_px, float(deg))
        pb = _circle_intersect_top(pa, b_px, o4_a, c_px)
        loop_pts.append(((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0))
    loop_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in loop_pts) + " Z"

    # Active pose at theta = 115 deg (crank pointing up-left -> super clean open triangle!)
    pa_a = polar(o2_a[0], o2_a[1], a1_px, 115.0)
    pb_a = _circle_intersect_top(pa_a, b_px, o4_a, c_px)

    fig.add(
        fig.badge(28.0, 58.0, "A", 22.0, 18.0, 10.0),
        fig.text(58.0, 70.5, "GRASHOF CRANK-ROCKER (s = 30 mm)", 10.0, 700, "start"),
        fig.line(o2_a[0] - 46.0, o2_a[1], o4_a[0] + 24.0, o4_a[1], PX_SW["hair"], "centre"),
        fig.circle(o2_a[0], o2_a[1], a1_px, PX_SW["med"], "none", dash="fine"),
        fig.rotary_arc(o2_a[0], o2_a[1], a1_px + 10.0, 140.0, 220.0, tick_len=0.0, both=False, marker="OPEN_ARROW"),
        fig.text(o2_a[0] - a1_px - 18.0, o2_a[1] + 3.0, "360\u00b0", 9.0, 700, "end"),
        fig.line(o4_a[0], o4_a[1], r1_pt[0], r1_pt[1], PX_SW["hair"], "fine"),
        fig.line(o4_a[0], o4_a[1], r2_pt[0], r2_pt[1], PX_SW["hair"], "fine"),
        fig.rotary_arc(o4_a[0], o4_a[1], c_px + 11.0, ang_r1, ang_r2, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(o4_a[0] - 34.0, 99.0, "51.77\u00b0 SWEEP", 9.0, 700, "middle"),
        fig.path(loop_d, PX_SW["med"], "none", dash="trace"),
        fig.line(o2_a[0], o2_a[1], pa_a[0], pa_a[1], PX_SW["heavy"]),
        fig.line(pa_a[0], pa_a[1], pb_a[0], pb_a[1], PX_SW["outline"]),
        fig.line(o4_a[0], o4_a[1], pb_a[0], pb_a[1], PX_SW["outline"]),
        _ground_triangle(fig, o2_a[0], o2_a[1], 14.0, 10.0),
        _ground_triangle(fig, o4_a[0], o4_a[1], 14.0, 10.0),
        _pin(fig, pa_a[0], pa_a[1], 3.0),
        _pin(fig, pb_a[0], pb_a[1], 3.0),
        fig.text(o2_a[0] - 28.0, 152.0, "s=30", 9.0, 700, "middle"),
        fig.text((pa_a[0] + pb_a[0]) / 2.0 - 12.0, (pa_a[1] + pb_a[1]) / 2.0 - 16.0, "q=90", 9.0, 400, "middle"),
        fig.text(o4_a[0] + 10.0, (o4_a[1] + pb_a[1]) / 2.0 + 4.0, "p=70", 9.0, 400, "start"),
        fig.text(o4_a[0] - 26.0, o2_a[1] + 28.0, "l = 100 (GROUND)", 9.0, 400, "middle"),
        fig.rect(288.0, 114.0, 138.0, 62.0, PX_SW["thin"], PAPER),
        fig.text(357.0, 132.0, "30 + 100 = 130", 9.5, 700, "middle"),
        fig.text(357.0, 148.0, "\u2264 70 + 90 = 160", 9.5, 700, "middle"),
        fig.text(357.0, 166.0, "+30 mm MARGIN", 9.0, 700, "middle"),
        fig.text(228.0, 256.0, "FULL 360\u00b0 CRANK \u00b7 CLOSED COUPLER LOOP", 9.0, 400, "middle"),
    )

    # --- PANEL B: NON-GRASHOF LOCKUP (s = 65 mm) ---
    a2_mm = 65.0
    a2_px = a2_mm * sc  # 71.5 px
    o2_b = (566.0, 164.0)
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
        fig.badge(452.0, 58.0, "B", 22.0, 18.0, 10.0),
        fig.text(482.0, 70.5, "NON-GRASHOF LOCKUP (s = 65 mm)", 10.0, 700, "start"),
        fig.line(o2_b[0] - a2_px - 16.0, o2_b[1], o4_b[0] + 24.0, o4_b[1], PX_SW["hair"], "centre"),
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
        fig.text(476.0, 118.0, "+151\u00b0", 9.0, 700, "middle"),
        fig.text(476.0, 214.0, "-151\u00b0", 9.0, 700, "middle"),
        fig.knockout_label(o2_b[0] - 44.0, o2_b[1], "58\u00b0 DEAD", 9.0, 700, pad_x=6.0, border=True),
        fig.knockout_label(pb_stall[0] + 24.0, pb_stall[1] - 18.0, "b+c = 160 STRETCHED", 9.0, 400, pad_x=6.0),
        fig.rect(714.0, 96.0, 138.0, 62.0, PX_SW["thin"], PAPER),
        fig.text(783.0, 114.0, "65 + 100 = 165", 9.5, 700, "middle"),
        fig.text(783.0, 130.0, "> 70 + 90 = 160", 9.5, 700, "middle"),
        fig.text(783.0, 148.0, "-5 mm DEFICIT", 9.0, 700, "middle"),
        fig.fault_badge(702.0, 206.0, "LOCKUP \u00b7 STALLS", w=150.0, h=23.0, size=9.0, band_w=26.0),
        fig.text(652.0, 256.0, "STALLS AT \u00b1151\u00b0 \u00b7 58\u00b0 UNREACHABLE ZONE", 9.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 5. glossary-concentric-pivot.svg (880 x 320)
# =============================================================================
def build_glossary_concentric_pivot() -> str:
    fig = BlueprintFigure(
        sid="gcon",
        width=880,
        height=320,
        fig_code="GLOS 04",
        title="GLOSSARY \u00b7 CONCENTRIC PIVOT \u2014 SHARED ORIGIN VS OFFSET ERROR",
        right_tag="2.5 PX/MM \u00b7 NOT TO PRINT SCALE",
        desc=(
            "Two-panel side elevation of the 40 mm eyeball (R20) and R23..R25 eyelid shell: "
            "Panel A shows coaxial shared origin (0,0) maintaining a constant +3.0 mm radial gap across the full 65 deg blink sweep; "
            "Panel B shows a -5.0 mm aft pivot offset causing the clearance to balloon to +8.0 mm while the front rim dives -2.0 mm into the ball."
        ),
        spec_lines=[
            (
                "CONCENTRIC RADII KEEP GAP CONSTANT AT EVERY ANGLE \u00b7 EVEN 5 MM OFFSET RUINS A 3 MM CLEARANCE",
                9.0,
                700,
            )
        ],
    )

    mid_x = 440.0
    spec_top = 268.0
    fig.add(fig.line(mid_x, 50.0, mid_x, spec_top, PX_SW["med"]))

    sc = 2.5
    r_ball = 20.0 * sc   # 50.0 px
    r_in = 23.0 * sc     # 57.5 px
    r_out = 25.0 * sc    # 62.5 px
    off_px = 5.0 * sc    # 12.5 px
    cy = 172.0

    # --- PANEL A: SHARED ORIGIN (0, 0) ---
    cax = 162.0
    open_a = annular_arc_path(cax, cy, r_in, r_out, 28.0, 155.0)
    closed_a = annular_arc_path(cax, cy, r_in, r_out, -37.0, 90.0)
    gap_top_pt = polar(cax, cy, (r_ball + r_in) / 2.0, 90.0)
    gap_front_pt = polar(cax, cy, (r_ball + r_in) / 2.0, -24.0)

    fig.add(
        fig.badge(28.0, 58.0, "A", 22.0, 18.0, 10.0),
        fig.text(58.0, 70.5, "SHARED ORIGIN (0, 0)", 10.5, 700, "start"),
        fig.line(cax - r_out - 14.0, cy, cax + r_out + 24.0, cy, PX_SW["hair"], "centre"),
        fig.line(cax, cy - r_out - 14.0, cax, cy + r_out + 10.0, PX_SW["hair"], "centre"),
        fig.circle(cax, cy, r_ball, PX_SW["outline"], PAPER),
        fig.path(_arc_path(cax, cy, r_ball, -15.0, 15.0), PX_SW["heavy"], "none"),
        fig.path(closed_a, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_a, PX_SW["outline"], PAPER),
        fig.pivot(cax, cy, r_outer=6.5, cross_half=10.0),
        fig.rotary_arc(cax, cy, r_out + 12.0, -37.0, 28.0, tick_len=3.5, both=True, marker="OPEN_ARROW"),
        fig.text(cax + r_out + 20.0, cy + 6.0, "65\u00b0", 9.5, 700, "start"),
        fig.text(cax + r_out + 20.0, cy + 19.0, "BLINK", 9.0, 400, "start"),
        fig.leader(
            gap_top_pt[0],
            gap_top_pt[1],
            258.0,
            98.0,
            12.0,
            [("+3.0 mm GAP", 9.5, 700), ("CONSTANT EVERYWHERE", 9.0, 400)],
            line_step=13.5,
        ),
        fig.leader(
            gap_front_pt[0],
            gap_front_pt[1],
            258.0,
            222.0,
            12.0,
            [("+3.0 mm FRONT GAP", 9.0, 700), ("CLEARS FULL SWEEP", 9.0, 400)],
            line_step=13.5,
        ),
        fig.text(cax - 44.0, 102.0, "R23..R25", 9.0, 700, "end"),
        fig.text(cax - 38.0, 238.0, "\u00d840 (R20)", 9.0, 400, "end"),
        fig.text(228.0, 256.0, "BALL CENTER & LID SKEWER COAXIAL", 9.0, 400, "middle"),
    )

    # --- PANEL B: OFFSET PIVOT (-5.0 mm AFT) ---
    cbx = 612.0
    pbx = cbx - off_px  # 599.5

    open_b = annular_arc_path(pbx, cy, r_in, r_out, 18.0, 185.0)
    closed_b = annular_arc_path(pbx, cy, r_in, r_out, -47.0, 120.0)
    p_int_hi = _circle_intersect_top((cbx, cy), r_ball, (pbx, cy), r_in)
    c_both = (
        circle_intersect((cbx, cy), r_ball, (pbx, cy), r_in, upper=True),
        circle_intersect((cbx, cy), r_ball, (pbx, cy), r_in, upper=False),
    )
    p_int_lo = c_both[0] if c_both[0][1] > c_both[1][1] else c_both[1]
    lens_d = (
        f"M{p_int_hi[0]:.1f},{p_int_hi[1]:.1f} "
        f"A{r_ball:.1f},{r_ball:.1f} 0 0 1 {p_int_lo[0]:.1f},{p_int_lo[1]:.1f} "
        f"A{r_in:.1f},{r_in:.1f} 0 0 0 {p_int_hi[0]:.1f},{p_int_hi[1]:.1f} Z"
    )
    impact_pt = (pbx + r_in, cy)  # exact -2.0 mm deepest penetration point
    # Midpoint of wide +8.0 mm gap on aft/left side
    wide_gap_x = (pbx - r_in + cbx - r_ball) / 2.0

    fig.add(
        fig.badge(452.0, 58.0, "B", 22.0, 18.0, 10.0),
        fig.text(482.0, 70.5, "OFFSET PIVOT (-5.0 mm AFT)", 10.5, 700, "start"),
        fig.line(pbx - r_out - 14.0, cy, cbx + r_ball + 26.0, cy, PX_SW["hair"], "centre"),
        fig.line(cbx, cy - r_out - 12.0, cbx, cy + r_out + 10.0, PX_SW["hair"], "centre"),
        fig.line(pbx, cy - 22.0, pbx, cy + 28.0, PX_SW["thin"], "fine"),
        fig.circle(cbx, cy, r_ball, PX_SW["outline"], PAPER),
        fig.path(lens_d, PX_SW["thin"], "HATCH45", INK),
        fig.path(closed_b, PX_SW["med"], "none", dash="hidden"),
        fig.path(open_b, PX_SW["outline"], PAPER),
        # Both pivots
        fig.circle(cbx, cy, 4.5, PX_SW["outline"], PAPER),
        fig.circle(cbx, cy, 1.8, 0, INK, "none"),
        fig.circle(pbx, cy, 4.5, PX_SW["outline"], INK),
        fig.circle(pbx, cy, 1.6, 0, PAPER, "none"),
        # Clean outside-ticked dimension for -5.0 mm pivot offset below center
        fig.line(pbx, cy + 8.0, pbx, cy + 31.0, PX_SW["hair"]),
        fig.line(cbx, cy + 8.0, cbx, cy + 31.0, PX_SW["hair"]),
        fig.line(pbx - 10.0, cy + 26.0, pbx, cy + 26.0, PX_SW["thin"], marker_end="TICK"),
        fig.line(cbx + 10.0, cy + 26.0, cbx, cy + 26.0, PX_SW["thin"], marker_end="TICK"),
        fig.line(pbx, cy + 26.0, cbx, cy + 26.0, PX_SW["thin"]),
        fig.text((pbx + cbx) / 2.0, cy + 40.0, "-5.0 mm", 9.0, 700, "middle"),
        # Clean span ticks for blown-out +8.0 mm gap on left
        fig.line(pbx - r_in, cy + 4.0, pbx - r_in, cy + 24.0, PX_SW["hair"]),
        fig.line(cbx - r_ball, cy + 4.0, cbx - r_ball, cy + 24.0, PX_SW["hair"]),
        fig.line(pbx - r_in, cy + 19.0, cbx - r_ball, cy + 19.0, PX_SW["thin"], marker_start="TICK", marker_end="TICK"),
        fig.leader(
            wide_gap_x,
            cy - 4.0,
            528.0,
            106.0,
            -8.0,
            [("+8.0 mm GAP", 9.0, 700), ("BALLOONS", 9.0, 400)],
            line_step=13.0,
        ),
        # Vector cross-mark (×) at deepest -2.0 mm front impact
        fig.line(impact_pt[0] - 4.0, impact_pt[1] - 4.0, impact_pt[0] + 4.0, impact_pt[1] + 4.0, PX_SW["heavy"]),
        fig.line(impact_pt[0] - 4.0, impact_pt[1] + 4.0, impact_pt[0] + 4.0, impact_pt[1] - 4.0, PX_SW["heavy"]),
        fig.leader(
            impact_pt[0] + 2.0,
            impact_pt[1] - 4.0,
            702.0,
            102.0,
            10.0,
            [("-2.0 mm COLLISION", 9.5, 700), ("RIM DIVES INTO BALL", 9.0, 400)],
            line_step=13.5,
        ),
        fig.fault_badge(698.0, 212.0, "SCRAPE \u00b7 FAULT", w=152.0, h=23.0, size=9.0, band_w=26.0),
        fig.text(652.0, 256.0, "PIVOT SHIFTED 5 mm BACK \u2192 FRONT SCRAPES", 9.0, 400, "middle"),
    )

    return fig.render()


# =============================================================================
# 6. glossary-saccade.svg (880 x 320)
# =============================================================================
def build_glossary_saccade() -> str:
    fig = BlueprintFigure(
        sid="gsac",
        width=880,
        height=320,
        fig_code="GLOS 05",
        title="GLOSSARY \u00b7 SACCADE VS LINEAR SWEEP (GAZE ANGLE VS TIME)",
        right_tag="WAVEFORM \u00b7 NOT TO SCALE",
        desc=(
            "Two-panel oscilloscope plot comparing gaze angle vs time (0 to 1000 ms): "
            "Panel A shows a slow 400 ms robotic constant-velocity linear sweep and sine reference, "
            "Panel B shows a human 50 ms ballistic saccade (~400 deg/s), dead-flat 800 ms fixation hold (PWM detach/silent), "
            "and a ~120 ms coupled blink pulse overlay."
        ),
        spec_lines=[
            (
                "SACCADE: 30\u201380 MS AT 300\u2013500\u00b0/S \u00b7 FIXATION: DEAD STILL \u00b7 BLINK: ~100\u2013150 MS",
                9.0,
                700,
            )
        ],
    )

    mid_x = 440.0
    spec_top = 268.0
    fig.add(fig.line(mid_x, 50.0, mid_x, spec_top, PX_SW["med"]))

    pw_plot = 340.0
    y_top, y_bot = 98.0, 228.0
    y_0 = 186.0     # 0 deg (leaves 42 px below for clean blink pulse + label)
    y_20 = 118.0    # +20 deg (68 px jump)

    def draw_axes(x0: float, panel_badge: str, panel_title: str) -> None:
        fig.add(
            fig.badge(x0 - 44.0, 58.0, panel_badge, 22.0, 18.0, 10.0),
            fig.text(x0 - 14.0, 70.5, panel_title, 10.0, 700, "start"),
            fig.line(x0, y_20, x0 + pw_plot, y_20, PX_SW["hair"], "fine"),
            fig.line(x0, y_0, x0 + pw_plot, y_0, PX_SW["hair"], "fine"),
            fig.signal_arrow(x0, y_bot, x0, y_top - 8.0, PX_SW["med"], marker="OPEN_ARROW"),
            fig.signal_arrow(x0, y_bot, x0 + pw_plot + 10.0, y_bot, PX_SW["med"], marker="OPEN_ARROW"),
            fig.line(x0 - 4.0, y_20, x0, y_20, PX_SW["thin"]),
            fig.text(x0 - 7.0, y_20 + 3.5, "+20\u00b0", 9.0, 700, "end"),
            fig.line(x0 - 4.0, y_0, x0, y_0, PX_SW["thin"]),
            fig.text(x0 - 7.0, y_0 + 3.5, "0\u00b0", 9.0, 700, "end"),
            fig.text(x0 - 4.0, y_top - 12.0, "GAZE (\u00b0)", 9.0, 700, "start"),
        )
        for ms in (0, 200, 400, 600, 800, 1000):
            tx = x0 + ms * (pw_plot / 1000.0)
            fig.add(
                fig.line(tx, y_bot, tx, y_bot + 4.0, PX_SW["thin"]),
                fig.text(tx, y_bot + 16.0, str(ms), 9.0, 400, "middle"),
            )
        fig.add(fig.text(x0 + pw_plot, y_bot + 30.0, "TIME (ms)", 9.0, 700, "end"))

    # --- PANEL A: ROBOTIC LINEAR / SINE SWEEP ---
    ax0 = 72.0
    draw_axes(ax0, "A", "ROBOTIC LINEAR / SINE SWEEP")

    def ax_t(ms: float) -> float:
        return ax0 + ms * (pw_plot / 1000.0)

    # Slow 400 ms linear ramp from 0 deg (t=100) to +20 deg (t=500), then held at +20 deg for direct comparison
    lin_d = (
        f"M{ax_t(0):.1f},{y_0:.1f} L{ax_t(100):.1f},{y_0:.1f} "
        f"L{ax_t(500):.1f},{y_20:.1f} L{ax_t(1000):.1f},{y_20:.1f}"
    )
    sine_pts = []
    for k in range(41):
        u = k / 40.0
        t_ms = 100.0 + u * 400.0
        yv = y_0 + (y_20 - y_0) * (0.5 - 0.5 * math.cos(math.pi * u))
        sine_pts.append((ax_t(t_ms), yv))
    sine_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sine_pts)

    fig.add(
        fig.path(sine_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(lin_d, PX_SW["heavy"], "none"),
        # 400 ms ramp duration dimension bar cleanly in open space below 0 deg line
        fig.hdim(ax_t(100), ax_t(500), y_bot - 16.0, ext_from_y=y_0 + 4.0, label_txt="400 ms RAMP", size=9.0, above=True, marker="TICK"),
        # Clean non-crossing ramp labels
        fig.leader(
            ax_t(250),
            y_0 + (y_20 - y_0) * 0.375,
            ax_t(220),
            102.0,
            10.0,
            [("50\u00b0/s LINEAR", 9.0, 700)],
            line_step=12.0,
        ),
        fig.text(ax_t(295), 174.0, "SINE REF", 9.0, 400, "start"),
        # Callout box cleanly placed in open right quadrant below +20 deg line
        fig.rect(ax_t(535), 144.0, 152.0, 36.0, PX_SW["thin"], PAPER),
        fig.text(ax_t(535) + 76.0, 159.0, "CONSTANT VELOCITY", 9.0, 700, "middle"),
        fig.text(ax_t(535) + 76.0, 173.0, 'READS AS "ROBOT"', 9.0, 400, "middle"),
    )

    # --- PANEL B: HUMAN BALLISTIC SACCADE + FIXATION + BLINK ---
    bx0 = 496.0
    draw_axes(bx0, "B", "HUMAN BALLISTIC SACCADE + FIXATION + BLINK")

    def bx_t(ms: float) -> float:
        return bx0 + ms * (pw_plot / 1000.0)

    sac_pts = [(bx_t(0), y_0), (bx_t(100), y_0)]
    for k in range(1, 20):
        u = k / 20.0
        s_u = u * u * (3.0 - 2.0 * u)
        sac_pts.append((bx_t(100.0 + u * 50.0), y_0 + (y_20 - y_0) * s_u))
    sac_pts.extend([(bx_t(150), y_20), (bx_t(950), y_20), (bx_t(1000), y_20)])
    sac_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sac_pts)

    # Coupled ~120 ms blink pulse overlay spanning t=90..210 ms below 0 deg line (depth 22 px -> y=208, clear of y_bot=228!)
    blink_pts = []
    for k in range(25):
        u = k / 24.0
        t_ms = 90.0 + u * 120.0
        if u < 0.35:
            amp = math.sin((u / 0.35) * math.pi / 2.0)
        else:
            amp = math.cos(((u - 0.35) / 0.65) * math.pi / 2.0)
        blink_pts.append((bx_t(t_ms), y_0 + amp * 22.0))
    blink_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in blink_pts)
    blink_fill_d = blink_d + f" L{bx_t(90):.1f},{y_0:.1f} Z"

    fig.add(
        fig.path(blink_fill_d, PX_SW["thin"], "STIPPLE", "none"),
        fig.path(blink_d, PX_SW["med"], "none", dash="hidden"),
        fig.path(sac_d, PX_SW["heavy"], "none"),
        fig.line(bx_t(100), y_20 - 10.0, bx_t(100), y_0, PX_SW["hair"], "fine"),
        fig.leader(
            bx_t(125),
            (y_0 + y_20) / 2.0,
            bx_t(235),
            152.0,
            10.0,
            [("50 ms SACCADE", 9.5, 700), ("~400\u00b0/s BALLISTIC", 9.0, 400)],
            line_step=13.5,
        ),
        fig.hdim(bx_t(150), bx_t(950), y_20 - 15.0, ext_from_y=y_20 - 2.0, label_txt="800 ms FIXATION", size=9.0, above=False, marker="TICK"),
        fig.text(bx_t(620), y_20 + 18.0, "PWM DETACH / SILENT", 9.0, 700, "middle"),
        fig.leader(
            bx_t(155),
            y_0 + 14.0,
            bx_t(315),
            198.0,
            10.0,
            [("~120 ms COUPLED BLINK", 9.0, 700), ("MASKS LARGE JUMP", 9.0, 400)],
            line_step=13.0,
        ),
    )

    return fig.render()


# =============================================================================
# 7. glossary-brownout.svg (880 x 320)
# =============================================================================
def build_glossary_brownout() -> str:
    fig = BlueprintFigure(
        sid="gbrn",
        width=880,
        height=320,
        fig_code="GLOS 06",
        title="GLOSSARY \u00b7 SERVO BROWNOUT \u2014 RAIL SAG VS ISOLATED POWER",
        right_tag="WAVEFORM + SCHEMATIC \u00b7 NOT TO SCALE",
        desc=(
            "Two-panel electrical schematic and voltage waveform comparison: "
            "Panel A shows a shared USB 5 V rail sagging below the ~3.0-4.3 V MCU brownout threshold during a 2-4 A 4-servo blink burst, causing an MCU reset; "
            "Panel B shows an isolated 5.0 V >= 4 A servo supply with a 1000 uF bulk capacitor holding ripple under 0.2 V while MCU 3.3 V logic stays flat over common GND."
        ),
        spec_lines=[
            (
                "4 \u00d7 MG90S BLINK BURST = 2\u20134 A \u00b7 KEEP SERVO V+ OFF USB \u00b7 PLACE 1000 \u00b5F CAP AT PCA9685 V+",
                9.0,
                700,
            )
        ],
    )

    mid_x = 440.0
    spec_top = 268.0
    fig.add(fig.line(mid_x, 50.0, mid_x, spec_top, PX_SW["med"]))

    def v_to_y(volts: float) -> float:
        return 232.0 - (volts - 2.0) * 26.0

    y_5v = v_to_y(5.0)    # 154.0
    y_bo = v_to_y(3.8)    # 185.2
    y_3v3 = v_to_y(3.3)   # 198.2
    y_bot = 236.0
    y_top = 138.0
    pw_w = 344.0

    # --- PANEL A: SHARED USB 5 V (RESETS MCU) ---
    fig.add(
        fig.badge(28.0, 56.0, "A", 22.0, 18.0, 10.0),
        fig.text(58.0, 68.5, "SHARED USB 5 V (RESETS MCU)", 10.0, 700, "start"),
    )

    sy = 96.0
    fig.add(
        fig.rect(34.0, 82.0, 74.0, 26.0, PX_SW["outline"], PAPER),
        fig.text(71.0, 98.5, "USB 5 V", 9.0, 700, "middle"),
        fig.line(108.0, sy, 314.0, sy, PX_SW["heavy"]),
        fig.circle(204.0, sy, 3.0, 0, INK, "none"),
        fig.line(204.0, sy, 204.0, 108.0, PX_SW["med"]),
        fig.rect(166.0, 108.0, 76.0, 20.0, PX_SW["med"], PAPER),
        fig.text(204.0, 121.5, "MCU 3.3 V", 9.0, 700, "middle"),
        fig.rect(314.0, 82.0, 108.0, 26.0, PX_SW["outline"], PAPER),
        fig.text(368.0, 98.5, "4\u00d7 SERVOS", 9.0, 700, "middle"),
        fig.text(262.0, 90.0, "2\u20134 A SPIKE", 9.0, 700, "middle"),
    )

    ax0 = 70.0

    def ax_t(u: float) -> float:
        return ax0 + u * pw_w

    sag_pts = [
        (ax_t(0.00), y_5v),
        (ax_t(0.20), y_5v),
        (ax_t(0.24), v_to_y(2.65)),
        (ax_t(0.30), v_to_y(2.55)),
        (ax_t(0.40), v_to_y(2.90)),
        (ax_t(0.48), v_to_y(3.80)),
        (ax_t(0.56), y_5v),
        (ax_t(1.00), y_5v),
    ]
    sag_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in sag_pts)
    u_dn = 0.20 + 0.04 * (5.0 - 3.8) / (5.0 - 2.65)
    dip_pts = [
        (ax_t(u_dn), y_bo),
        (ax_t(0.24), v_to_y(2.65)),
        (ax_t(0.30), v_to_y(2.55)),
        (ax_t(0.40), v_to_y(2.90)),
        (ax_t(0.48), y_bo),
    ]
    dip_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in dip_pts) + " Z"

    fig.add(
        fig.signal_arrow(ax0, y_bot, ax0, y_top, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(ax0, y_bot, ax0 + pw_w + 10.0, y_bot, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(ax0 - 4.0, y_5v, ax0, y_5v, PX_SW["thin"]),
        fig.text(ax0 - 6.0, y_5v + 3.0, "5.0 V", 9.0, 700, "end"),
        fig.line(ax0 - 4.0, y_bo, ax0, y_bo, PX_SW["thin"]),
        fig.text(ax0 - 6.0, y_bo + 3.0, "3.8 V", 9.0, 400, "end"),
        fig.line(ax0 - 4.0, v_to_y(2.5), ax0, v_to_y(2.5), PX_SW["thin"]),
        fig.text(ax0 - 6.0, v_to_y(2.5) + 3.0, "2.5 V", 9.0, 400, "end"),
        fig.line(ax0, y_bo, ax0 + pw_w, y_bo, PX_SW["med"], "hidden"),
        fig.text(ax_t(0.58), y_bo - 6.0, "BROWNOUT (~3.0\u20134.3 V)", 9.0, 700, "start"),
        fig.path(dip_d, PX_SW["thin"], "HATCH45", "none"),
        fig.path(sag_d, PX_SW["heavy"], "none"),
        fig.fault_badge(262.0, 202.0, "MCU RESET \u00b7 FAULT", w=162.0, h=23.0, size=9.0, band_w=26.0),
        fig.text(ax_t(0.32), 255.0, "BLINK BURST SAGS SHARED RAIL", 9.0, 400, "middle"),
        fig.text(ax0 + pw_w, 255.0, "TIME (ms)", 9.0, 700, "end"),
    )

    # --- PANEL B: ISOLATED 5.0 V >= 4 A + 1000 uF CAP ---
    fig.add(
        fig.badge(452.0, 56.0, "B", 22.0, 18.0, 10.0),
        fig.text(482.0, 68.5, "ISOLATED 5.0 V \u2265 4 A + 1000 \u00b5F CAP", 10.0, 700, "start"),
    )

    cap_x = 716.0
    fig.add(
        fig.rect(456.0, 82.0, 52.0, 24.0, PX_SW["med"], PAPER),
        fig.text(482.0, 97.5, "USB", 9.0, 700, "middle"),
        fig.line(508.0, 94.0, 524.0, 94.0, PX_SW["med"]),
        fig.rect(524.0, 82.0, 54.0, 24.0, PX_SW["med"], PAPER),
        fig.text(551.0, 97.5, "MCU", 9.0, 700, "middle"),
        fig.rect(600.0, 82.0, 78.0, 24.0, PX_SW["outline"], PAPER),
        fig.text(639.0, 97.5, "5V \u2265 4A", 9.0, 700, "middle"),
        fig.line(678.0, 94.0, 786.0, 94.0, PX_SW["heavy"]),
        fig.rect(786.0, 82.0, 68.0, 24.0, PX_SW["outline"], PAPER),
        fig.text(820.0, 97.5, "PCA9685", 9.0, 700, "middle"),
        # Common GND bus
        fig.line(551.0, 106.0, 551.0, 122.0, PX_SW["thin"], "fine"),
        fig.line(551.0, 122.0, 820.0, 122.0, PX_SW["med"], "fine"),
        fig.line(820.0, 106.0, 820.0, 122.0, PX_SW["thin"], "fine"),
        fig.circle(551.0, 122.0, 2.5, 0, INK, "none"),
        fig.circle(820.0, 122.0, 2.5, 0, INK, "none"),
        # Bulk 1000 uF capacitor cleanly spaced between 5V>=4A and PCA9685
        fig.circle(cap_x, 94.0, 2.6, 0, INK, "none"),
        fig.circle(cap_x, 122.0, 2.6, 0, INK, "none"),
        fig.line(cap_x, 94.0, cap_x, 104.0, PX_SW["outline"]),
        fig.line(cap_x - 8.0, 104.0, cap_x + 8.0, 104.0, PX_SW["heavy"]),
        fig.path(f"M{cap_x - 8.0:.1f},113.0 Q{cap_x:.1f},108.0 {cap_x + 8.0:.1f},113.0", PX_SW["outline"], "none"),
        fig.line(cap_x, 111.0, cap_x, 122.0, PX_SW["outline"]),
        fig.text(cap_x - 12.0, 103.0, "+", 9.0, 700, "end"),
        fig.text(cap_x + 12.0, 112.0, "1000\u00b5F", 9.0, 700, "start"),
        fig.text(644.0, 134.0, "COMMON GND ONLY", 9.0, 700, "middle"),
    )

    bx0 = 494.0

    def bx_t(u: float) -> float:
        return bx0 + u * pw_w

    ok_pts = [
        (bx_t(0.00), y_5v),
        (bx_t(0.20), y_5v),
        (bx_t(0.25), v_to_y(4.82)),
        (bx_t(0.35), v_to_y(4.86)),
        (bx_t(0.46), y_5v),
        (bx_t(1.00), y_5v),
    ]
    ok_d = "M" + " L".join(f"{pt[0]:.1f},{pt[1]:.1f}" for pt in ok_pts)

    fig.add(
        fig.signal_arrow(bx0, y_bot, bx0, y_top, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(bx0, y_bot, bx0 + pw_w + 10.0, y_bot, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(bx0 - 4.0, y_5v, bx0, y_5v, PX_SW["thin"]),
        fig.text(bx0 - 6.0, y_5v + 3.0, "5.0 V", 9.0, 700, "end"),
        fig.line(bx0 - 4.0, y_bo, bx0, y_bo, PX_SW["thin"]),
        fig.text(bx0 - 6.0, y_bo + 3.0, "3.8 V", 9.0, 400, "end"),
        fig.line(bx0 - 4.0, y_3v3, bx0, y_3v3, PX_SW["thin"]),
        fig.text(bx0 - 6.0, y_3v3 + 3.0, "3.3 V", 9.0, 700, "end"),
        fig.line(bx0, y_bo, bx0 + pw_w, y_bo, PX_SW["hair"], "hidden"),
        fig.path(ok_d, PX_SW["heavy"], "none"),
        fig.text(bx_t(0.32), y_5v + 18.0, "< 0.2 V RIPPLE (4 A BURST)", 9.0, 700, "start"),
        fig.text(bx_t(0.76), y_5v - 7.0, "SERVO 5.0 V", 9.0, 700, "middle"),
        fig.line(bx0, y_3v3, bx0 + pw_w, y_3v3, PX_SW["outline"]),
        fig.text(bx_t(0.56), y_3v3 + 16.0, "MCU 3.3 V LOGIC \u00b7 ROCK FLAT", 9.0, 700, "middle"),
        fig.text(bx_t(0.32), 255.0, "BULK CAP ABSORBS TRANSIENT", 9.0, 400, "middle"),
        fig.text(bx0 + pw_w, 255.0, "TIME (ms)", 9.0, 700, "end"),
    )

    return fig.render()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    builders = [
        ("class-1-overview.svg", build_class_1_overview),
        ("glossary-eyelid-pitch-coupling.svg", build_glossary_eyelid_pitch_coupling),
        ("glossary-transmission-angle.svg", build_glossary_transmission_angle),
        ("glossary-grashof-condition.svg", build_glossary_grashof_condition),
        ("glossary-concentric-pivot.svg", build_glossary_concentric_pivot),
        ("glossary-saccade.svg", build_glossary_saccade),
        ("glossary-brownout.svg", build_glossary_brownout),
    ]
    for name, fn in builders:
        path = OUT_DIR / name
        path.write_text(fn(), encoding="utf-8")
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
