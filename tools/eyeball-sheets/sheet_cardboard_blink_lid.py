"""Blueprint build sheet 3/4: Cardboard blinking lid (1:1 on US Letter & A4 landscape)."""
import math
from pathlib import Path
from style import *

OUT_DIR = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"

# True-scale 1:1 dimensions (mm)
BALL_R = 20.0
LID_R0, LID_R1 = 23.0, 25.0       # 3 mm air gap to ball, 2 mm drawn wall
LID_GLUE_R = 23.5                 # dashed glue-alignment arc inside R25 rim for 38 mm band F
LID_OPEN_A0, LID_OPEN_A1 = 25.0, 115.0   # 90 deg span, open above front
BLINK_SWEEP = 65.0                        # 65 deg clockwise to close
LID_CLOSED_A0 = LID_OPEN_A0 - BLINK_SWEEP # -40 deg
LID_CLOSED_A1 = LID_OPEN_A1 - BLINK_SWEEP # +50 deg

# Ear lever arm: tail hole at (-32, +24) in open state -> exact 40.0 mm hole-to-hole
TAIL_DX, TAIL_DY = -32.0, 24.0
TAIL_L = math.hypot(TAIL_DX, TAIL_DY)     # 40.0 mm
TAIL_A_OPEN = math.degrees(math.atan2(-TAIL_DY, TAIL_DX))  # -143.1301 deg (math CCW)
ARM_HW = 7.0
TAIL_END = 6.0
PIVOT_FRONT_U = -12.0
EAR_PIVOT_D = 3.5

# Lid band flat pattern: 44 mm clear span (40 mm ball + 2 mm per side) + 2 x 6 mm snipped glue tabs = 56 mm
# Arc length: 90 deg at R24 mid-radius = 37.7 mm -> 38 mm
BAND_W, BAND_H, BAND_TAB = 56.0, 38.0, 6.0

# Interlocking 90-degree slot-joint X-stand (G1 fore-aft spine + G2 lateral cross-rib):
# Holds Ø40 ball centered 38.0 mm above base (18.0 mm nadir), rear tongue extends aft to X = -32 mm
STAND_CRADLE_W = 20.0
STAND_BALL_H = 38.0
STAND_NADIR_H = STAND_BALL_H - BALL_R     # 18.0 mm
STAND_SLOT_W = 1.0
STAND_SLOT_D = STAND_NADIR_H / 2.0        # 9.0 mm half-lap interlocking slot
STAND_REAR_HOOK_X = 32.0                  # rear anchor hook at X = -32 mm (directly under open tail)
STAND_REAR_END_X = 35.0                   # 3 mm past hook


def pt(cx, cy, r, deg):
    rad = math.radians(deg)
    return (cx + r * math.cos(rad), cy - r * math.sin(rad))


def arc_band(cx, cy, a0, a1, r0, r1, w=OUTLINE, fill=PAPER, dash=None):
    """Concentric annular sector from angle a0 to a1 (deg, math CCW positive, a1 > a0)."""
    x0, y0 = pt(cx, cy, r1, a0)
    x1, y1 = pt(cx, cy, r1, a1)
    x2, y2 = pt(cx, cy, r0, a1)
    x3, y3 = pt(cx, cy, r0, a0)
    large = 1 if abs(a1 - a0) > 180 else 0
    d = (f"M{x0:.2f},{y0:.2f} A{r1:.2f},{r1:.2f} 0 {large} 0 {x1:.2f},{y1:.2f} "
         f"L{x2:.2f},{y2:.2f} A{r0:.2f},{r0:.2f} 0 {large} 1 {x3:.2f},{y3:.2f} Z")
    return path(d, w=w, fill=fill, dash=dash)


def ear_outline_d(ex, ey, rot_cw=0.0):
    """Straight-ruler-cut ear silhouette: single R25 90° lid arc + 14 mm rectangular tail arm."""
    a0 = LID_OPEN_A0 - rot_cw
    a1 = LID_OPEN_A1 - rot_cw
    at = TAIL_A_OPEN - rot_cw

    p_top = pt(ex, ey, LID_R1, a1)
    p_front = pt(ex, ey, LID_R1, a0)

    rad = math.radians(at)
    ux, uy = math.cos(rad), -math.sin(rad)
    vx, vy = -math.sin(rad), -math.cos(rad)

    def uv(u, v):
        return (ex + u * ux + v * vx, ey + u * uy + v * vy)

    u_top = (p_top[0] - ex) * ux + (p_top[1] - ey) * uy

    q_piv_front = uv(PIVOT_FRONT_U, ARM_HW)
    q_tail_bot = uv(TAIL_L + TAIL_END, ARM_HW)
    q_tail_top = uv(TAIL_L + TAIL_END, -ARM_HW)
    q_elbow = uv(u_top, -ARM_HW)

    return (
        f"M{p_top[0]:.2f},{p_top[1]:.2f} "
        f"A{LID_R1:.2f},{LID_R1:.2f} 0 0 1 {p_front[0]:.2f},{p_front[1]:.2f} "
        f"L{q_piv_front[0]:.2f},{q_piv_front[1]:.2f} "
        f"L{q_tail_bot[0]:.2f},{q_tail_bot[1]:.2f} "
        f"L{q_tail_top[0]:.2f},{q_tail_top[1]:.2f} "
        f"L{q_elbow[0]:.2f},{q_elbow[1]:.2f} Z"
    )


def ear_glue_arc(ex, ey, r=LID_GLUE_R):
    """Dashed R23.5 mm glue-alignment arc inside the R25 ear rim for 38 mm Band F."""
    p_top = pt(ex, ey, r, LID_OPEN_A1)
    p_front = pt(ex, ey, r, LID_OPEN_A0)
    d = f"M{p_top[0]:.2f},{p_top[1]:.2f} A{r:.2f},{r:.2f} 0 0 1 {p_front[0]:.2f},{p_front[1]:.2f}"
    return path(d, w=0.3, fill="none", dash="hidden")


def zigzag_band(x, y1, y2, coil_y1=None, coil_y2=None, amp=2.0, coils=3, w=0.45):
    """Pure B/W spring/rubber-band zig-zag vertically between (x, y1) and (x, y2)."""
    sy = coil_y1 if coil_y1 is not None else y1 + 2.0
    ey = coil_y2 if coil_y2 is not None else y2 - 2.0
    step = (ey - sy) / (coils * 2)
    pts = [(x, y1), (x, sy)]
    for i in range(coils * 2):
        ym = sy + (i + 0.5) * step
        xm = x + (amp if i % 2 == 0 else -amp)
        pts.append((xm, ym))
    pts += [(x, ey), (x, y2)]
    d = "M" + " L".join(f"{px:.2f},{py:.2f}" for px, py in pts)
    return path(d, w=w, fill="none")


def iris_side(cx, cy, r=BALL_R):
    """Monochrome technical side-view iris/pupil on the front (+X) rim of the ball."""
    x1, y1 = pt(cx, cy, r, -18)
    x2, y2 = pt(cx, cy, r, 18)
    ix = cx + r * math.cos(math.radians(18)) - 1.4
    d_iris = f"M{ix:.2f},{y1:.2f} L{x1:.2f},{y1:.2f} A{r:.2f},{r:.2f} 0 0 0 {x2:.2f},{y2:.2f} L{ix:.2f},{y2:.2f} Z"
    px1, py1 = pt(cx, cy, r, -8)
    px2, py2 = pt(cx, cy, r, 8)
    d_pupil = f"M{ix:.2f},{py1:.2f} L{px1:.2f},{py1:.2f} A{r:.2f},{r:.2f} 0 0 0 {px2:.2f},{py2:.2f} L{ix:.2f},{py2:.2f} Z"
    return path(d_iris, w=0.35, fill=PAPER) + path(d_pupil, w=0.3, fill=INK)


def _compact_legend_2col(x, y, w, h, left_rows, right_rows):
    """Compact 2-column monochrome line key."""
    out = [rect(x, y, w, h, 0.35, PAPER), label(x + 2.0, y + 3.4, "Key", 2.25)]
    col_w = (w - 3.6) / 2.0
    row_step = 4.0
    for ci, rows in enumerate((left_rows, right_rows)):
        cx0 = x + 1.8 + ci * col_w
        for ri, (k, s) in enumerate(rows):
            yy = y + 7.2 + ri * row_step
            a, b_x = cx0, cx0 + 6.8
            if k == "cut":
                out.append(line(a, yy - 0.8, b_x, yy - 0.8, OUTLINE))
            elif k in ("fold", "centre", "hidden", "trace"):
                out.append(line(a, yy - 0.8, b_x, yy - 0.8, 0.42 if k != "centre" else THIN, k))
            elif k == "ground":
                out.append(ground(a, yy - 2.0, b_x - a, 2.5))
            elif k == "glue":
                out.append(glue(a, yy - 2.0, b_x - a, 2.5))
            elif k == "hole":
                out.append(hole((a + b_x) / 2.0, yy - 0.8, 2.4))
            elif k == "move":
                out.append(arrow(a, yy - 0.8, b_x, yy - 0.8, w=0.4))
            out.append(text(b_x + 1.4, yy, s, 2.2))
    return "\n".join(out)


def build(paper=DEFAULT_PAPER) -> str:
    p = paper_cfg(paper)
    x0, x1 = p["x0"], p["x1"]
    dy = p["hdr_y"] - 28.0
    extra_w = (x1 - x0) - 246.4

    b = []

    div_x = x0 + 119.5 + extra_w * 0.30
    div_y = 136.0 + dy

    # Subtle architectural zone dividers
    b.append(line(div_x, p["hdr_y"] + 2.0, div_x, p["y1"] - 3.0, THIN))
    b.append(line(x0, div_y, div_x - 2.0, div_y, THIN))

    # ==========================================================
    # SECTION 1: SIDE VIEW · 1:1 (SEPARATE RIG, BALL FIXED)
    # ==========================================================
    b.append(heading(x0, 35.0 + dy, "1", "SIDE VIEW · 1:1 (BALL FIXED)"))

    cx = x0 + 62.5 + extra_w * 0.15
    cy = 84.5 + dy
    tx_open, ty_open = pt(cx, cy, TAIL_L, TAIL_A_OPEN)
    tx_closed, ty_closed = pt(cx, cy, TAIL_L, TAIL_A_OPEN - BLINK_SWEEP)

    # Centre axes
    b.append(line(cx - 42.0, cy, cx + 26.0, cy, THIN, "centre"))
    b.append(line(cx, cy - 29.0, cx, cy + 25.0, THIN, "centre"))

    # Fixed interlocking X-stand G1 profile
    base_y = cy + STAND_BALL_H
    half_c = STAND_CRADLE_W / 2.0
    sag = BALL_R - math.sqrt(BALL_R * BALL_R - half_c * half_c)
    cradle_edge_y = base_y - (STAND_NADIR_H + sag)
    stand_side_d = (
        f"M{cx - half_c:.2f},{cradle_edge_y:.2f} "
        f"A{BALL_R:.2f},{BALL_R:.2f} 0 0 0 {cx + half_c:.2f},{cradle_edge_y:.2f} "
        f"V{base_y:.2f} H{cx - STAND_REAR_END_X:.2f} "
        f"V{base_y - 6.0:.2f} H{tx_open - 1.5:.2f} L{tx_open:.2f},{base_y - 3.5:.2f} "
        f"L{tx_open + 1.5:.2f},{base_y - 6.0:.2f} H{cx - half_c:.2f} Z"
    )
    b.append(path(stand_side_d, 0.4, "HATCH"))
    b.append(ground(cx - 41.0, base_y, 56.0, 3.5))
    b.append(label(cx - 5.0, base_y + 7.0, "X-stand G1+G2 (tape to base) · X=-32 hook", 2.2, 400, "middle"))
    b.append(text(cx - 5.0, base_y + 10.4, "Tail rests on rear stop / base at 0° open", 2.2, 700, "middle"))

    # Closed lid ghost and closed tail ghost
    b.append(arc_band(cx, cy, LID_CLOSED_A0, LID_CLOSED_A1, LID_R0, LID_R1, w=0.35, fill="none", dash="hidden"))
    b.append(line(cx, cy, tx_closed, ty_closed, 0.35, "hidden"))
    b.append(circle(tx_closed, ty_closed, 1.3, HAIR, PAPER))

    # Fixed ping-pong ball (Ø40) + front iris
    b.append(circle(cx, cy, BALL_R, OUTLINE, PAPER))
    b.append(iris_side(cx, cy, BALL_R))

    # Open ear silhouette & open lid band
    b.append(path(ear_outline_d(cx, cy, 0.0), w=0.38, fill="none"))
    b.append(arc_band(cx, cy, LID_OPEN_A0, LID_OPEN_A1, LID_R0, LID_R1, w=0.6, fill=PAPER))

    # Pivot skewer pin and open tail hole pin
    b.append(pin(cx, cy, 1.6))
    b.append(pin(tx_open, ty_open, 1.2))

    # Rubber band (tail DOWN to rear base anchor hook -> holds lid OPEN)
    b.append(zigzag_band(tx_open, ty_open + 1.2, base_y - 3.5,
                         coil_y1=ty_open + 5.2, coil_y2=ty_open + 9.6, amp=1.9, coils=3, w=0.45))
    b.append(circle(tx_open, base_y - 3.5, 0.7, 0, INK))

    # Pull thread UP from open tail -> rotates ear CW -> closes lid (BLINK)
    b.append(line(tx_open, ty_open - 1.2, tx_open, 45.0 + dy, 0.4))
    b.append(arrow(tx_open, 53.0 + dy, tx_open, 43.5 + dy, w=0.55))

    # Blink sweep arc arrow outside front of lid (65 deg CW) + 15-deg ticks
    sweep_r = 28.5
    b.append(arc_arrow(cx, cy, sweep_r, LID_OPEN_A0, LID_CLOSED_A0, w=0.35))
    for step_deg in (0, 15, 30, 45, 60):
        ang = LID_OPEN_A0 - step_deg
        t0 = pt(cx, cy, sweep_r - 1.0, ang)
        t1 = pt(cx, cy, sweep_r + 1.0, ang)
        b.append(line(t0[0], t0[1], t1[0], t1[1], 0.22))
    b.append(text(cx + 30.8, cy - 1.8, "65°", 2.4, 700))
    b.append(text(cx + 30.8, cy + 1.4, "blink", 2.3, 400))
    b.append(text(cx + 30.8, cy + 4.5, "(15° ticks)", 2.2, 400, italic=True))

    # Clean non-crossing callouts for Section 1
    b.append(text(tx_open + 3.5, 45.8 + dy, "Pull thread UP = blink", 2.5, 700))
    b.append(text(tx_open + 3.5, 49.2 + dy, "(rotates lid clockwise)", 2.25, 400, italic=True))

    b.append(leader(tx_closed - 1.4, ty_closed, tx_closed - 5.2, ty_closed, "Closed tail", 2.25, 400, "end"))
    b.append(text(tx_closed - 9.0, ty_closed + 3.2, "(ghost)", 2.2, 400, "end", italic=True))

    b.append(leader(tx_open - 2.0, ty_open + 7.2, tx_open - 5.5, ty_open + 5.5, "Band to hook", 2.25, 700, "end"))
    b.append(text(tx_open - 9.3, ty_open + 8.7, "(or 2 quarters", 2.2, 400, "end", italic=True))
    b.append(text(tx_open - 9.3, ty_open + 11.7, "on tail)", 2.2, 400, "end", italic=True))

    gx, gy = pt(cx, cy, LID_R1, 56)
    b.append(leader(gx, gy, cx + 21.0, 57.0 + dy, "Lid band: ~3 mm", 2.3, 700, "start"))
    b.append(text(cx + 24.8, 60.4 + dy, "gap all round", 2.25, 400, "start"))

    cgx, cgy = pt(cx, cy, 24.5, -26)
    b.append(leader(cgx, cgy, cx + 27.5, 99.5 + dy, "Closed lid", 2.3, 400, "start"))
    b.append(text(cx + 31.3, 102.7 + dy, "(ghost)", 2.2, 400, "start", italic=True))

    bx_pt, by_pt = pt(cx, cy, BALL_R, -56)
    b.append(leader(bx_pt, by_pt, cx + 22.0, 110.0 + dy, "Ø40 ball (glued)", 2.3, 400, "start"))

    b.append(leader(cx + 0.6, cy + 1.5, cx + 16.5, 117.5 + dy, "Horizontal skewer", 2.25, 700, "start"))
    b.append(text(cx + 20.3, 120.7 + dy, "+ outer tape collars", 2.2, 400, "start"))

    # ==========================================================
    # SECTION 2: CUT · 1:1 (EARS D & E + LID BAND F + X-STAND G1 & G2 + KEY)
    # ==========================================================
    s2x = div_x + 3.0
    b.append(heading(s2x, 35.0 + dy, "2", "CUT · 1:1 (THIN CARD)"))

    # Two identical 1:1 ears: D (left) and E (right), each with scribed dashed R23.5 glue-alignment arc
    ey = 61.5 + dy
    d_ex = div_x + 44.0 + extra_w * 0.15
    e_ex = x1 - 24.5
    ear_specs = [(d_ex, "D · LEFT EAR"), (e_ex, "E · RIGHT EAR")]
    for ex, elabel in ear_specs:
        tx, ty = pt(ex, ey, TAIL_L, TAIL_A_OPEN)
        b.append(path(ear_outline_d(ex, ey, 0.0), w=OUTLINE, fill=PAPER))
        b.append(ear_glue_arc(ex, ey, LID_GLUE_R))
        b.append(hole(ex, ey, EAR_PIVOT_D))
        b.append(hole(tx, ty, 2.5))
        b.append(label(ex - 2.0, 95.5 + dy, elabel, 2.4, 700, "middle"))

    # Dimensions on Ear D: exact 40 mm hole-to-hole + R23.5 glue-alignment arc leader
    d_tx, d_ty = pt(d_ex, ey, TAIL_L, TAIL_A_OPEN)
    b.append(dim(d_tx, d_ty, d_ex, ey, "40", off=10.2, size=2.25))
    ga_x, ga_y = pt(d_ex, ey, LID_GLUE_R, 58)
    b.append(leader(ga_x, ga_y, d_ex + 16.5, 41.5 + dy, "R23.5 glue line", 2.2, 700, "start"))
    b.append(text(d_ex + 20.3, 44.9 + dy, "(sets 3 mm gap)", 2.2, 400, "start", italic=True))

    # Dimensions & hole callouts on Ear E: R25 cut rim + Ø3.5 slip-fit & Ø2.5 holes
    e_tx, e_ty = pt(e_ex, ey, TAIL_L, TAIL_A_OPEN)
    rx, ry = pt(e_ex, ey, LID_R1, 80)
    b.append(arrow(e_ex, ey, rx, ry, w=0.3))
    b.append(path(f"M{rx:.2f},{ry:.2f} L{rx - 2.2:.2f},{35.3 + dy:.2f} H{e_ex - 5.5:.2f}", HAIR))
    b.append(text(e_ex - 6.3, 36.1 + dy, "R25 cut · 90° arc", 2.25, 400, "end"))
    b.append(leader(e_ex + 1.6, ey + 0.8, e_ex + 5.5, 73.5 + dy, f"Ø{EAR_PIVOT_D}", 2.25, 700, "start"))
    b.append(text(e_ex + 9.3, 76.8 + dy, "(slip fit", 2.2, 400, "start", italic=True))
    b.append(text(e_ex + 9.3, 79.8 + dy, "Ø3 skewer)", 2.2, 400, "start", italic=True))
    b.append(leader(e_tx + 1.2, e_ty + 0.8, e_tx + 11.5, 89.8 + dy, "Ø2.5", 2.25, 400, "start"))

    # Assembly, tail crossbar, and ear-retainer tape collars instructions below ears
    b.append(text(s2x, 99.8 + dy, "Add tape collars outside ears D & E on the skewer so the U-frame stays centered.", 2.2, 700))
    b.append(text(s2x, 103.3 + dy, "Tail crossbar: push 55 mm toothpick through both Ø2.5 holes so ears move as one.", 2.2))
    b.append(text(s2x, 106.8 + dy, "Align band F tabs along dashed R23.5 arcs so 38 mm band hits the exact 3 mm gap.", 2.2, 400, italic=True))

    # Part F · LID BAND (1:1, 56 x 38 mm, with 6 mm cross-hatched snipped glue tabs)
    fx, fy = s2x, 115.2 + dy
    b.append(rect(fx, fy, BAND_W, BAND_H, OUTLINE, PAPER))
    b.append(glue(fx, fy, BAND_TAB, BAND_H))
    b.append(glue(fx + BAND_W - BAND_TAB, fy, BAND_TAB, BAND_H))
    for sy_off in (7.0, 13.0, 19.0, 25.0, 31.0):
        b.append(line(fx, fy + sy_off, fx + BAND_TAB, fy + sy_off, 0.55))
        b.append(line(fx + BAND_W - BAND_TAB, fy + sy_off, fx + BAND_W, fy + sy_off, 0.55))
    b.append(line(fx + BAND_TAB, fy, fx + BAND_TAB, fy + BAND_H, 0.45, "fold"))
    b.append(line(fx + BAND_W - BAND_TAB, fy, fx + BAND_W - BAND_TAB, fy + BAND_H, 0.45, "fold"))
    b.append(label(fx + BAND_W / 2, fy + 16.5, "F · LID BAND", 2.5, 700, "middle"))
    b.append(text(fx + BAND_W / 2, fy + 20.5, "56 × 38, thin card", 2.25, 400, "middle"))
    b.append(text(fx + BAND_W / 2, fy + 24.2, "6 mm tabs (snip 6 mm)", 2.2, 400, "middle", italic=True))

    b.append(dim(fx + BAND_W - BAND_TAB, fy, fx + BAND_TAB, fy, "44 (span)", off=3.2, size=2.2))
    b.append(dim(fx, fy + BAND_H, fx + BAND_W, fy + BAND_H, "56", off=3.2, size=2.2))
    b.append(dim(fx + BAND_W, fy + BAND_H, fx + BAND_W, fy, "38", off=3.2, size=2.2))

    # Compact 2-column Key Legend tucked cleanly beneath Part F
    b.append(_compact_legend_2col(
        fx, fy + BAND_H + 6.8, 60.5, 20.6,
        [
            ("cut", "cut (1:1)"),
            ("fold", "fold line"),
            ("centre", "axis"),
            ("hidden", "ghost/R23.5"),
        ],
        [
            ("ground", "X-stand"),
            ("glue", "glue tab"),
            ("hole", "punch Ø"),
            ("move", "motion"),
        ],
    ))

    # ==========================================================
    # PARTS G1 & G2 · INTERLOCKING 90° SLOT-JOINT X-STAND (1:1, CUT 1x EACH)
    # ==========================================================
    hs = STAND_SLOT_W / 2.0

    # G1 (fore-aft spine + rear anchor tongue, 45 x 20.68 mm)
    g1_base_y = 136.5 + dy
    g1_edge_y = g1_base_y - (STAND_NADIR_H + sag)
    g1_slot_y = g1_base_y - STAND_SLOT_D
    g1_slot_rim_y = (g1_base_y - STAND_BALL_H) + math.sqrt(BALL_R * BALL_R - hs * hs)

    g1_x0 = x1 - 47.0
    g1_cx = g1_x0 + STAND_REAR_END_X
    g1_x1 = g1_cx + half_c
    g1_cl = g1_cx - half_c
    g1_hk = g1_cx - STAND_REAR_HOOK_X

    g1_d = (
        f"M{g1_cl:.2f},{g1_edge_y:.2f} "
        f"A{BALL_R:.2f},{BALL_R:.2f} 0 0 0 {g1_cx - hs:.2f},{g1_slot_rim_y:.2f} "
        f"V{g1_slot_y:.2f} H{g1_cx + hs:.2f} V{g1_slot_rim_y:.2f} "
        f"A{BALL_R:.2f},{BALL_R:.2f} 0 0 0 {g1_x1:.2f},{g1_edge_y:.2f} "
        f"V{g1_base_y:.2f} H{g1_x0:.2f} "
        f"V{g1_base_y - 8.0:.2f} H{g1_hk - 1.2:.2f} L{g1_hk:.2f},{g1_base_y - 5.2:.2f} "
        f"L{g1_hk + 1.2:.2f},{g1_base_y - 8.0:.2f} H{g1_hk + 3.2:.2f} V{g1_base_y - 6.0:.2f} "
        f"H{g1_cl:.2f} Z"
    )
    b.append(path(g1_d, w=OUTLINE, fill=PAPER))
    b.append(dim(g1_x1, g1_edge_y, g1_cl, g1_edge_y, "20", off=2.4, size=2.2))
    b.append(label(g1_cx, g1_base_y - 2.4, "G1 · SPINE", 2.2, 700, "middle"))
    b.append(text(g1_x0 + 13.0, g1_base_y - 1.8, "X=-32 hook", 2.2, 400, "middle"))
    b.append(text(g1_x0 + 13.0, g1_edge_y + 4.0, "R20 · 18 high", 2.2, 400, "middle"))
    b.append(text(g1_x0 + 13.0, g1_edge_y + 7.4, "1×9 top slot", 2.2, 400, "middle", italic=True))

    # G2 (lateral cross-rib, 20 x 20.68 mm) stacked neatly beneath G1
    g2_base_y = 165.0 + dy
    g2_nadir_y = g2_base_y - STAND_NADIR_H
    g2_edge_y = g2_base_y - (STAND_NADIR_H + sag)
    g2_slot_y = g2_base_y - STAND_SLOT_D

    g2_x0 = fx + BAND_W + 9.0
    g2_cx = g2_x0 + half_c
    g2_x1 = g2_x0 + STAND_CRADLE_W

    g2_d = (
        f"M{g2_x0:.2f},{g2_edge_y:.2f} "
        f"A{BALL_R:.2f},{BALL_R:.2f} 0 0 0 {g2_x1:.2f},{g2_edge_y:.2f} "
        f"V{g2_base_y:.2f} H{g2_cx + hs:.2f} V{g2_slot_y:.2f} "
        f"H{g2_cx - hs:.2f} V{g2_base_y:.2f} H{g2_x0:.2f} Z"
    )
    b.append(path(g2_d, w=OUTLINE, fill=PAPER))
    b.append(dim(g2_x1, g2_edge_y, g2_x0, g2_edge_y, "20", off=2.4, size=2.2))
    b.append(label(g2_cx, g2_nadir_y + 4.8, "G2 · RIB", 2.2, 700, "middle"))
    b.append(text(g2_cx, g2_nadir_y + 8.0, "bot slot", 2.2, 400, "middle", italic=True))

    # X-stand & Band F assembly notes tucked beside & below G2
    gnx = g2_x1 + 3.0
    b.append(label(gnx, g2_edge_y + 3.0, "G1 + G2 · 90° X-STAND", 2.2, 700))
    b.append(text(gnx, g2_edge_y + 6.6, "Cut 1× each (38 ctr).", 2.2))
    b.append(text(gnx, g2_edge_y + 10.2, "Slot G1 top into G2 bot.", 2.2))
    b.append(text(gnx, g2_edge_y + 14.4, "Band F: 44 mm clear span", 2.2))
    b.append(text(gnx, g2_edge_y + 17.8, "= Ø40 ball + 2 mm/side.", 2.2))
    b.append(text(g2_x0, g2_base_y + 5.2, "38 mm arc ≈ 90° at R24; curl on Ø50 glass.", 2.2))
    b.append(text(g2_x0, g2_base_y + 8.8, "Snip 6 mm tabs, fold & glue along R23.5.", 2.2, 400, italic=True))

    # ==========================================================
    # SECTION 3: WHY CONCENTRIC & TRY + OFF-CENTRE INSET
    # ==========================================================
    b.append(heading(x0, div_y + 5.8, "3", "WHY CONCENTRIC & TRY"))

    b.append(text(x0, div_y + 11.4, "Why the skewer must pass through ball centre:", 2.3, 700))
    b.append(text(x0, div_y + 15.0, "Move the pivot 5 mm off centre in a scrap ear.", 2.25))
    b.append(text(x0, div_y + 18.4, "Test what happens when it closes!", 2.25, 700))

    b.append(text(x0, div_y + 23.2, "GRAVITY RETURN: Tape 2 quarters to the tail", 2.25, 700))
    b.append(text(x0, div_y + 26.6, "crossbar for dead-simple return (zero band!).", 2.25, 700))

    b.append(text(x0, div_y + 31.4, "Try: slow-mo 10 blinks (~0.1–0.15 s each).", 2.25, 700))
    b.append(text(x0, div_y + 35.8, "Also: Ø40 ball, skewer, tape, thread, band/coins.", 2.2, 400, italic=True))

    # Schematic inset: 5 mm off-centre test prompt (non-spoiling)
    bx, by, bw, bh = div_x - 37.0, div_y + 2.5, 35.0, 35.0
    b.append(rect(bx, by, bw, bh, THIN, PAPER))
    b.append(label(bx + bw / 2, by + 3.8, "5 mm OFF-CENTRE", 2.2, 700, "middle"))

    ocx, ocy = bx + 18.8, by + 19.6
    or_ball = 7.4
    off_dx = -2.2
    px_off, py_off = ocx + off_dx, ocy

    b.append(circle(ocx, ocy, or_ball, 0.45, PAPER))
    b.append(path(f"M{ocx-1.5:.2f},{ocy:.2f} H{ocx+1.5:.2f} M{ocx:.2f},{ocy-1.5:.2f} V{ocy+1.5:.2f}", HAIR))
    b.append(pin(px_off, py_off, 0.85))
    b.append(arc_band(px_off, py_off, 55, 120, 9.2, 10.1, w=0.45, fill=PAPER))
    b.append(arc_arrow(ocx, ocy, 9.4, 42, -12, w=0.35))

    b.append(text(bx + 1.8, by + 8.4, "? TOP GAP", 2.2, 700))
    gap_tx, gap_ty = ocx - 4.4, ocy - 7.4
    b.append(circle(gap_tx, gap_ty, 0.35, 0, INK))
    b.append(path(f"M{bx + 11.4:.2f},{by + 9.0:.2f} L{gap_tx:.2f},{gap_ty:.2f}", HAIR))

    b.append(text(bx + bw - 1.8, by + bh - 1.8, "? FRONT LIP", 2.2, 700, "end"))
    scr_tx, scr_ty = ocx + 7.4, ocy + 1.4
    b.append(circle(scr_tx, scr_ty, 0.35, 0, INK))
    b.append(path(f"M{bx + bw - 9.0:.2f},{by + bh - 4.2:.2f} L{scr_tx:.2f},{scr_ty:.2f}", HAIR))

    return sheet(
        "bl",
        "Cardboard blinking lid",
        "Session 1.3 · a lid that shares the eye's centre, with a spring or gravity return",
        "\n".join(b),
        (f"1:1 {p['desc_size']} monochrome blueprint: side view of a card lid band pivoting on a "
         "horizontal skewer through a fixed ping-pong ball on an interlocking 90-degree slot-joint "
         "X-stand (G1 + G2) with rear anchor hook at X=-32 mm and gravity-return counterweight option, "
         "with 1:1 cut patterns for two ears (Ø3.5 slip-fit bore + dashed R23.5 glue-alignment arc), "
         "56x38 mm lid band with 6 mm snipped tabs, and G1/G2 X-stand."),
        sheet_label="SHEET 2 · SESSION 1.3",
        scale="1:1",
        check_bar=True,
        paper=paper,
    )


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for paper in ("letter", "a4"):
        suffix = paper_cfg(paper)["suffix"]
        out = OUT_DIR / f"cardboard-blink-lid{suffix}.svg"
        out.write_text(build(paper=paper))
        print(f"wrote {out}")
