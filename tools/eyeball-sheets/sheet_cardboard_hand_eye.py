"""Monochrome blueprint build sheet 2/4: Hand-driven cardboard eye (one axis).

True 1:1 scale on US Letter landscape (279.4 x 215.9 mm, default) and
A4 landscape (297 x 210 mm, companion), black ink on white paper only.
Run directly to write both SVGs in apps/web/public/eyeball/.
"""
import math
from pathlib import Path

from style import *


def _iris_top_view(cx, cy, r_ball=20.0, r_iris=7.0, r_pupil=2.6):
    """Orthographic top view of painted iris and pupil on the front pole of a sphere."""
    y_iris = cy - math.sqrt(r_ball * r_ball - r_iris * r_iris)
    y_pupil = cy - math.sqrt(r_ball * r_ball - r_pupil * r_pupil)
    iris_d = (
        f"M{cx - r_iris:.2f},{y_iris:.2f} "
        f"A{r_ball:.2f},{r_ball:.2f} 0 0 1 {cx + r_iris:.2f},{y_iris:.2f} "
        f"Q{cx:.2f},{y_iris + 2.2:.2f} {cx - r_iris:.2f},{y_iris:.2f} Z"
    )
    pupil_d = (
        f"M{cx - r_pupil:.2f},{y_pupil:.2f} "
        f"A{r_ball:.2f},{r_ball:.2f} 0 0 1 {cx + r_pupil:.2f},{y_pupil:.2f} "
        f"Q{cx:.2f},{y_pupil + 1.4:.2f} {cx - r_pupil:.2f},{y_pupil:.2f} Z"
    )
    return path(iris_d, 0.4, PAPER) + "\n" + path(pupil_d, 0.3, INK)


def _tiller_top_view(cx, cy, r_ball=20.0, r_eye=30.0, width=16.0, end_margin=8.0):
    """1:1 top view of 16 mm wide card tiller D hugging the rear of the Ø40 ball + glue fillets."""
    hw = width / 2.0
    y_contact = cy + math.sqrt(r_ball * r_ball - hw * hw)
    y_end = cy + r_eye + end_margin
    fillet_l = (
        f"M{cx - hw - 3.2:.2f},{y_contact - 1.4:.2f} "
        f"L{cx - hw:.2f},{y_contact:.2f} "
        f"V{y_contact + 4.0:.2f} "
        f"L{cx - hw - 2.6:.2f},{y_contact + 1.4:.2f} Z"
    )
    fillet_r = (
        f"M{cx + hw + 3.2:.2f},{y_contact - 1.4:.2f} "
        f"L{cx + hw:.2f},{y_contact:.2f} "
        f"V{y_contact + 4.0:.2f} "
        f"L{cx + hw + 2.6:.2f},{y_contact + 1.4:.2f} Z"
    )
    tiller_d = (
        f"M{cx - hw:.2f},{y_contact:.2f} "
        f"A{r_ball:.2f},{r_ball:.2f} 0 0 0 {cx + hw:.2f},{y_contact:.2f} "
        f"V{y_end:.2f} H{cx - hw:.2f} Z"
    )
    return "\n".join([
        path(fillet_l, 0.35, "XHATCH"),
        path(fillet_r, 0.35, "XHATCH"),
        path(tiller_d, 0.45, PAPER),
    ])


def _pivot_mount(x, y, pad_y):
    """Fixed pivot bracket connecting a ground pin at (x, y) up to the hatched base pad at pad_y."""
    d = f"M{x - 3.2:.2f},{pad_y:.2f} L{x - 1.7:.2f},{y - 1.0:.2f} H{x + 1.7:.2f} L{x + 3.2:.2f},{pad_y:.2f} Z"
    return path(d, 0.35, PAPER)


def _compact_legend_2col(x, y, w, h, left_rows, right_rows):
    """Compact 2-column monochrome line key."""
    out = [rect(x, y, w, h, 0.35, PAPER), label(x + 2.2, y + 3.6, "Key", 2.3)]
    col_w = (w - 4.0) / 2.0
    row_step = 4.05
    for ci, rows in enumerate((left_rows, right_rows)):
        cx0 = x + 2.0 + ci * col_w
        for ri, (k, s) in enumerate(rows):
            yy = y + 7.5 + ri * row_step
            a, b_x = cx0, cx0 + 7.2
            if k == "cut":
                out.append(line(a, yy - 0.8, b_x, yy - 0.8, OUTLINE))
            elif k in ("fold", "centre", "hidden", "trace"):
                out.append(line(a, yy - 0.8, b_x, yy - 0.8, 0.42 if k != "centre" else THIN, k))
            elif k == "input":
                out.append(line(a, yy - 0.8, b_x, yy - 0.8, 2.4, cap="round"))
            elif k == "ground":
                out.append(ground(a, yy - 2.1, b_x - a, 2.6))
            elif k == "glue":
                out.append(glue(a, yy - 2.1, b_x - a, 2.6))
            elif k == "move":
                out.append(arrow(a, yy - 0.8, b_x, yy - 0.8, w=0.4))
            out.append(text(b_x + 1.6, yy, s, 2.2))
    return "\n".join(out)


def build(paper=DEFAULT_PAPER) -> str:
    p = paper_cfg(paper)
    x0, x1 = p["x0"], p["x1"]
    dy = p["hdr_y"] - 28.0
    extra_w = (x1 - x0) - 246.4

    b = []

    # ------------------------------------------------- layout guide rules
    div_x = x0 + 116.5
    div_y = 117.0 + dy
    b.append(line(div_x, p["hdr_y"] + 1.8, div_x, p["y1"] - 1.0, THIN))
    b.append(line(div_x, div_y, x1, div_y, THIN))

    # ================================================= [1] CUT PARTS (1:1)
    b.append(heading(x0, 32.8 + dy, 1, "CUT · CEREAL-BOX CARD (1:1)"))

    # Part A · Face Plate (100 x 80 mm flat: 70 mm upright face + 10 mm bottom base glue flap)
    ax, ay, aw = x0, 39.2 + dy, 100.0
    face_h = 70.0
    base_flap_h = 10.0
    ah = face_h + base_flap_h      # 80.0 mm total cut height
    wcx, wcy, wr = ax + aw / 2.0, ay + face_h / 2.0, 17.0
    shelf_top_y = ay + 14.0        # 14 mm from top edge
    shelf_bot_y = ay + face_h - 14.0  # 14 mm above base fold line (42 mm clear shelf spacing)
    base_fold_y = ay + face_h      # Z = 0 base fold line

    b.append(rect(ax, ay, aw, ah, OUTLINE, PAPER))
    b.append(glue(ax, base_fold_y, aw, base_flap_h))
    b.append(rect(ax, ay, aw, ah, OUTLINE, "none"))
    b.append(line(ax, base_fold_y, ax + aw, base_fold_y, 0.45, "fold"))

    # Back-face 42 mm shelf glue-line marks
    b.append(line(ax, shelf_top_y, ax + aw, shelf_top_y, 0.35, "hidden"))
    b.append(line(ax, shelf_bot_y, ax + aw, shelf_bot_y, 0.35, "hidden"))
    b.append(circle(wcx, wcy, wr, OUTLINE, PAPER))
    b.append(line(wcx - wr - 4.0, wcy, wcx + wr + 4.0, wcy, THIN, "centre"))
    b.append(line(wcx, wcy - wr - 2.6, wcx, wcy + wr + 2.6, THIN, "centre"))

    # Part A dimensions (1:1): 100 top, 14 / 42 / 14 / 10 + 80 overall right
    b.append(dim(ax + aw, ay, ax, ay, "100", off=2.4, size=2.25))
    b.append(dim(ax + aw, shelf_top_y, ax + aw, ay, "14", off=4.4, size=2.2))
    b.append(dim(ax + aw, shelf_bot_y, ax + aw, shelf_top_y, "42", off=4.4, size=2.2))
    b.append(dim(ax + aw, base_fold_y, ax + aw, shelf_bot_y, "14", off=4.4, size=2.2))
    b.append(dim(ax + aw, ay + ah, ax + aw, base_fold_y, "10", off=4.4, size=2.2))
    b.append(dim(ax + aw, ay + ah, ax + aw, ay, "80", off=10.6, size=2.2))

    # Shelf & base-flap labels on Part A
    b.append(text(ax + 3.0, shelf_top_y - 2.0, "BACK: TOP SHELF LINE (FLAP UP)", 2.2, 700))
    b.append(text(ax + 3.0, shelf_bot_y + 3.6, "BACK: BOT SHELF LINE (FLAP DOWN)", 2.2, 700))
    b.append(label(wcx, base_fold_y - 2.2, "A · FACE PLATE (100 × 70 + 10 BASE FLAP)", 2.3, 700, "middle"))
    b.append(rect(ax + 12.0, base_fold_y + 2.2, aw - 24.0, 5.6, 0, PAPER))
    b.append(label(wcx, base_fold_y + 5.9, "BASE GLUE FLAP (10) · FOLD 90° TO BASE", 2.2, 700, "middle"))

    # Ø34 window leader into upper-right corner of Part A
    ang = math.radians(32)
    tx_w = wcx + wr * math.cos(ang)
    ty_w = wcy - wr * math.sin(ang)
    b.append(leader(tx_w, ty_w, ax + 71.0, ay + 19.5, "Ø34 WINDOW", size=2.25, weight=700, anchor="start"))
    b.append(text(ax + 74.8, ay + 23.0, "(< Ø40 ball)", 2.2, 400, "start", italic=True))

    # Parts B & C · L-shaped horizontal fold-tab cheek shelves (100 x 36 mm, CUT 2x)
    bx, by, bw, bh = x0, 125.4 + dy, 100.0, 36.0
    flap_h = 10.0
    setback = 16.0
    fold_y = by + flap_h
    hx, hy = bx + bw / 2.0, fold_y + setback

    b.append(dim(hx, by, bx, by, "50", off=2.0, size=2.2))
    b.append(dim(bx + bw, by, hx, by, "50", off=2.0, size=2.2))

    b.append(rect(bx, by, bw, bh, OUTLINE, PAPER))
    b.append(glue(bx, by, bw, flap_h))
    b.append(rect(bx, by, bw, bh, OUTLINE, "none"))
    b.append(line(bx, fold_y, bx + bw, fold_y, 0.45, "fold"))

    b.append(line(hx, fold_y + 1.2, hx, by + bh - 1.2, THIN, "centre"))
    b.append(line(hx + 3.0, hy, bx + bw, hy, THIN, "centre"))
    b.append(hole(hx, hy, 3.0))

    b.append(dim(bx + bw, fold_y, bx + bw, by, "10", off=4.4, size=2.2))
    b.append(dim(bx + bw, hy, bx + bw, fold_y, "16", off=4.4, size=2.2))
    b.append(dim(bx + bw, by + bh, bx + bw, hy, "10", off=4.4, size=2.2))
    b.append(dim(bx + bw, by + bh, bx + bw, by, "36", off=10.6, size=2.2))

    b.append(label(bx + 3.0, fold_y + 5.6, "B & C · SHELVES (CUT 2×)", 2.25, 700, "start"))
    b.append(text(bx + 3.0, fold_y + 9.8, "TOP (B): fold flap UP 90°", 2.2, 700, "start"))
    b.append(text(bx + 3.0, fold_y + 13.8, "BOT (C): fold flap DOWN 90°", 2.2, 700, "start"))
    b.append(text(bx + 3.0, fold_y + 18.0, "Glue on A's 42 mm marks", 2.2, 400, "start", italic=True))
    b.append(text(bx + 3.0, fold_y + 21.8, "(flaps stay clear of ball)", 2.2, 400, "start", italic=True))

    b.append(leader(bx + 72.0, by + 5.0, bx + 72.0, fold_y + 4.8, "GLUE FLAP (10)", size=2.2, weight=400, anchor="start"))
    b.append(leader(bx + 62.0, fold_y, bx + 68.5, fold_y + 10.0, "FOLD 90°", size=2.2, weight=700, anchor="start"))
    b.append(leader(hx + 1.3, hy + 0.9, hx + 10.0, hy + 4.8, "Ø3 SKEWER HOLE", size=2.2, weight=400, anchor="start"))

    # Part D · Concave R20 Ball-Hugging Card Tiller (1:1)
    r_ball = 20.0
    dh = 16.0
    sag = r_ball - math.sqrt(r_ball * r_ball - (dh / 2.0) ** 2)  # 1.67 mm
    d_x0 = x0
    d_pole_x = d_x0 + sag
    dhx_alt = d_pole_x + 5.0         # Optional 25 mm alt Ø4 brad hole mark (5.0 mm aft of rear pole)
    dhx = d_pole_x + 10.0            # Nominal Ø4 brad hole center (30.0 mm from ball center)
    d_x1 = dhx + 8.0                 # right cut edge (8.0 mm margin past nominal hole)
    d_y = 167.2 + dy
    dhy = d_y + dh / 2.0

    d_outline = (
        f"M{d_x0:.2f},{d_y:.2f} "
        f"H{d_x1:.2f} V{d_y + dh:.2f} H{d_x0:.2f} "
        f"A{r_ball:.2f},{r_ball:.2f} 0 0 0 {d_x0:.2f},{d_y:.2f} Z"
    )
    b.append(path(d_outline, OUTLINE, PAPER))
    # Alternate 25 mm closer brad hole (dashed mark — punch only for TRY test)
    b.append(circle(dhx_alt, dhy, 2.0, 0.35, "none", "hidden"))
    b.append(path(
        f"M{dhx_alt - 2.6:.2f},{dhy:.2f} H{dhx_alt + 2.6:.2f} "
        f"M{dhx_alt:.2f},{dhy - 2.6:.2f} V{dhy + 2.6:.2f}",
        HAIR,
    ))
    # Nominal 30.0 mm brad hole (solid Ø4)
    b.append(hole(dhx, dhy, 4.0))
    b.append(line(d_pole_x, d_y - 2.2, d_pole_x, dhy - 1.5, HAIR))
    b.append(dim(dhx, d_y, d_pole_x, d_y, "10", off=2.0, size=2.2))
    b.append(dim(d_x1, d_y, dhx, d_y, "8", off=2.0, size=2.2))
    b.append(dim(d_x1, d_y + dh, d_x1, d_y, "16", off=3.2, size=2.2))
    b.append(label(d_pole_x + 9.2, d_y + 3.2, "D · R20", 2.2, 700, "middle"))
    b.append(text(dhx_alt, d_y + 14.8, "25", 2.2, 400, "middle"))
    b.append(text(dhx + 1.0, d_y + 14.8, "30", 2.2, 700, "middle"))

    # Printed 1:1 30.0 mm SKEWER-TO-PIN CHECK GAUGE directly beside Part D (with 25 mm alt tick)
    gx0 = x0 + 28.5
    gx_ball = gx0 + 20.0
    gx_alt = gx0 + 25.0
    gx_pin = gx0 + 30.0
    gy_c = d_y + 9.2
    b.append(label(gx0 + 15.0, d_y - 1.4, "30.0 mm CHECK GAUGE", 2.2, 700, "middle"))
    b.append(text(gx0 + 15.0, d_y + 1.8, "skewer → ball → Ø4 pin", 2.2, 400, "middle", italic=True))
    b.append(line(gx0, gy_c, gx_pin, gy_c, THIN))
    b.append(line(gx0, gy_c - 3.2, gx0, gy_c + 3.2, 0.4))
    b.append(circle(gx0, gy_c, 1.5, HAIR, "none"))
    b.append(text(gx0, gy_c + 6.2, "0", 2.2, 700, "middle"))
    arc_y_off = 3.8
    arc_x_off = math.sqrt(r_ball * r_ball - arc_y_off * arc_y_off)
    b.append(path(
        f"M{gx0 + arc_x_off:.2f},{gy_c - arc_y_off:.2f} "
        f"A{r_ball:.2f},{r_ball:.2f} 0 0 1 {gx0 + arc_x_off:.2f},{gy_c + arc_y_off:.2f}",
        0.45, "none",
    ))
    b.append(text(gx_ball, gy_c + 6.2, "20", 2.2, 400, "middle"))
    b.append(line(gx_alt, gy_c - 2.4, gx_alt, gy_c + 2.4, 0.35, "hidden"))
    b.append(text(gx_alt, d_y + 5.7, "25 ALT", 2.2, 700, "middle"))
    b.append(line(gx_pin, gy_c - 3.2, gx_pin, gy_c + 3.2, 0.4))
    b.append(circle(gx_pin, gy_c, 2.0, HAIR, "none"))
    b.append(text(gx_pin, gy_c + 6.2, "30.0", 2.2, 700, "middle"))

    # Part E · Hand Lever (1:1 cut pattern: 46 x 16 mm, two Ø4 brad holes 30.0 mm apart)
    ex, ey, ew, eh = x0 + 67.5, d_y, 46.0, 16.0
    eh1_x, eh2_x, ehy = ex + 8.0, ex + 38.0, ey + eh / 2.0
    b.append(rect(ex, ey, ew, eh, OUTLINE, PAPER))
    b.append(hole(eh1_x, ehy, 4.0))
    b.append(hole(eh2_x, ehy, 4.0))
    b.append(dim(eh2_x, ey, eh1_x, ey, "30", off=2.0, size=2.2))
    b.append(label(ex + ew / 2.0, ehy - 1.2, "E · LEVER", 2.25, 700, "middle"))
    b.append(text(ex + ew / 2.0, ehy + 2.6, "46×16 · Ø4", 2.2, 400, "middle"))
    b.append(text(eh1_x, ey + eh - 1.4, "O2", 2.2, 700, "middle"))
    b.append(text(eh2_x, ey + eh - 1.4, "P2", 2.2, 700, "middle"))

    # ================================================= [2] TOP VIEW (1:1)
    b.append(heading(div_x + 3.5, 32.8 + dy, 2, "ASSEMBLE · TOP VIEW (1:1)"))

    # Exact 1:1 mechanism parameters
    cx = div_x + 53.5 + extra_w * 0.45
    cy = 66.5 + dy
    fp_h = 2.5
    fp_back_y = cy - setback          # 16.0 mm exact setback behind faceplate back
    fp_y = fp_back_y - fp_h           # faceplate front edge

    r_eye = 30.0
    r_lever = 30.0
    l_rod = 54.0
    yaw_max_deg = 35.0

    tx, ty = cx, cy + r_eye                 # P1: tiller brad pin
    ox2, oy2 = cx + l_rod, cy               # O2: hand-lever ground pivot
    lx, ly = ox2, oy2 + r_lever             # P2: hand-lever brad pin

    yaw_rad = math.radians(yaw_max_deg)
    lx_left = ox2 - r_lever * math.sin(yaw_rad)
    ly_left = oy2 + r_lever * math.cos(yaw_rad)
    lx_right = ox2 + r_lever * math.sin(yaw_rad)
    ly_right = oy2 + r_lever * math.cos(yaw_rad)

    # Gaze swing arc arrow & label in front of face plate
    b.append(arc_arrow(cx, cy, 24.5, 67, 113, w=0.45, both=True))
    b.append(label(cx, 39.8 + dy, "GAZE SWINGS ±35°", 2.3, 700, "middle"))

    # Face plate (100 mm wide, fixed ground hatch) with 34 mm window gap
    b.append(ground(cx - 50.0, fp_y, 33.0, fp_h))
    b.append(ground(cx + 17.0, fp_y, 33.0, fp_h))
    b.append(line(cx - 17.0, fp_y, cx - 17.0, fp_y + fp_h, OUTLINE))
    b.append(line(cx + 17.0, fp_y, cx + 17.0, fp_y + fp_h, OUTLINE))

    # Setback dimension (16.0 mm)
    b.append(dim(cx - 40.0, cy, cx - 40.0, fp_back_y, "16", off=-5.0, size=2.25))

    # 16 mm wide card tiller D with concave R20 ball-hugging seam + hot-glue fillets
    b.append(_tiller_top_view(cx, cy, r_ball=r_ball, r_eye=r_eye, width=16.0, end_margin=8.0))

    # Ping-pong ball (Ø40 mm true scale) + iris/pupil + shared pivot axis
    b.append(circle(cx, cy, r_ball, OUTLINE, PAPER))
    b.append(_iris_top_view(cx, cy, r_ball))
    b.append(line(cx - 41.5, cy, ox2 + 9.0, cy, THIN, "centre"))
    b.append(line(cx, fp_y - 2.0, cx, ty + 10.0, THIN, "centre"))

    # Vertical skewer pivot (ball centre O1)
    b.append(pin(cx, cy, r=1.8))

    # Fixed ground pad & bracket at hand-lever pivot O2
    pad_y = oy2 - 6.2
    pad_h = 3.5
    b.append(ground(ox2 - 7.5, pad_y, 15.0, pad_h))
    b.append(_pivot_mount(ox2, oy2, pad_y + pad_h))

    # Ghost ±35° sweep limits of hand lever
    b.append(line(ox2, oy2, lx_left, ly_left, 0.35, "hidden"))
    b.append(line(ox2, oy2, lx_right, ly_right, 0.35, "hidden"))
    b.append(circle(lx_left, ly_left, 1.1, HAIR, PAPER))
    b.append(circle(lx_right, ly_right, 1.1, HAIR, PAPER))

    # Straw pushrod (54 mm hollow tube connecting P1 to P2)
    b.append(line(tx, ty, lx, ly, 2.2, cap="butt"))
    b.append(line(tx, ty, lx, ly, 1.1, cap="butt", stroke=PAPER))

    # Hand lever E (INPUT = solid black 30 mm link) + ±35° swing arc
    b.append(link((ox2, oy2), (lx, ly), width=4.2, moving=True))
    b.append(arc_arrow(ox2, oy2, 37.5, -125, -55, w=0.45, both=True))

    # 3 brad pins (P1, P2, O2) on top of links
    b.append(pin(tx, ty, r=1.4))
    b.append(pin(lx, ly, r=1.4))
    b.append(pin(ox2, oy2, r=1.5))

    # ----------------- Top View leader callouts (zero overlaps)
    b.append(leader(cx + 38.0, fp_y + 1.2, cx + 44.0, 39.5 + dy, "FACE PLATE (A)", size=2.25, weight=700, anchor="start"))
    b.append(leader(cx - 4.5, cy - 19.3, cx - 18.0, 44.0 + dy, "IRIS (FRONT)", size=2.2, weight=400, anchor="end"))
    ba = math.radians(204)
    b.append(leader(cx + r_ball * math.cos(ba), cy - r_ball * math.sin(ba), cx - 25.0, 74.5 + dy,
                    "Ø40 BALL", size=2.25, weight=700, anchor="end"))
    b.append(leader(cx + 1.5, cy - 1.0, cx + 18.5, 56.5 + dy, "SKEWER (VERT.)", size=2.2, weight=700, anchor="start"))
    b.append(leader(cx - 9.4, cy + 19.5, cx - 18.0, 84.5 + dy, "HOT GLUE", size=2.2, weight=400, anchor="end"))
    b.append(leader(cx - 8.0, cy + 28.5, cx - 15.0, 94.0 + dy, "TILLER D (16w · R30)", size=2.2, weight=700, anchor="end"))
    b.append(leader(tx - 1.2, ty + 1.2, cx - 9.5, 106.2 + dy, "BRAD PINS (3×: O2,P1,P2)", size=2.2, weight=400, anchor="end"))

    # Straw pushrod callout in open pocket between ball and left ghost lever
    rod_cx = cx + 25.0
    b.append(circle(rod_cx, ty - 1.1, 0.45, 0, INK))
    b.append(line(rod_cx, ty - 1.1, rod_cx, 87.8 + dy, HAIR))
    b.append(label(rod_cx, 83.2 + dy, "STRAW PUSHROD", 2.2, 700, "middle"))
    b.append(text(rod_cx, 86.6 + dy, "(54 mm)", 2.2, 400, "middle"))

    # Fixed O2 post F callout cleanly in open pocket right of face plate & above O2 pad
    b.append(circle(ox2 + 6.0, pad_y, 0.45, 0, INK))
    b.append(line(ox2 + 6.0, pad_y, ox2 + 9.5, 56.8 + dy, HAIR))
    b.append(label(ox2 + 11.8, 52.2 + dy, "O2 POST (F)", 2.25, 700, "middle"))
    b.append(text(ox2 + 11.8, 55.6 + dy, "X=+54 · Z=35", 2.2, 400, "middle", italic=True))

    # Hand lever E & ±35° 1:1 callout centred below swing arc
    b.append(label(ox2, 108.5 + dy, "HAND LEVER E (INPUT · 30)", 2.25, 700, "middle"))
    b.append(text(ox2, 112.0 + dy, "swings ±35° · 1:1 with eye", 2.2, 400, "middle"))
    b.append(text(ox2, 115.2 + dy, "(later: servo horn)", 2.2, 400, "middle", italic=True))

    # ================================================= [3] NOTES & TRY (bottom-center)
    nx = div_x + 3.5
    b.append(heading(nx, div_y + 5.8, 3, "NOTES & TRY"))

    notes = [
        ("ALSO: Ø40 ball, skewer, Ø6 straw,", 400, False),
        ("3 brads (O2,P1,P2), glue, marker.", 400, False),
        ("ORDER: Skewer→B→ball→collar→C", 700, False),
        ("FIRST, spin-check, THEN glue!", 700, False),
        ("TILLER D: Glue R20 edge to ball back;", 400, False),
        ("check 30.0 mm on gauge before glue sets.", 400, False),
        ("STRAW: Pinch ends flat; Ø4 holes 54 apart.", 400, False),
        ("POST F: Fold L-walls 90° upright; fold flat", 400, False),
        ("top DECK (O2) horiz.; glue tab under deck.", 400, False),
        ("TRY: Punch 25 mm alt hole BEFORE gluing", 700, False),
        ("(or swap spare D). More or less swing?", 700, False),
    ]
    for i, (line_s, wt, ital) in enumerate(notes):
        b.append(text(nx, div_y + 11.4 + i * 4.45, line_s, 2.2, wt, "start", italic=ital))

    # Mini 3D folded Post F callout in the open pocket left of Part F (eliminates "deck" ambiguity)
    iso_x = x1 - 78.5
    iso_y = div_y + 4.0
    b.append(rect(iso_x, iso_y, 15.5, 22.0, HAIR, PAPER))
    b.append(label(iso_x + 7.75, iso_y + 3.2, "FOLDED F", 2.2, 700, "middle"))
    # Upright L-walls (front + right side) & horizontal top DECK square with O2 hole
    ux0, uy_top, uy_bot = iso_x + 2.4, iso_y + 9.2, iso_y + 17.6
    # Base glue feet
    b.append(path(
        f"M{ux0 - 1.4:.2f},{uy_bot + 1.0:.2f} L{ux0:.2f},{uy_bot:.2f} "
        f"L{ux0 + 4.8:.2f},{uy_bot + 1.8:.2f} L{ux0 + 10.0:.2f},{uy_bot - 0.6:.2f} "
        f"L{ux0 + 11.4:.2f},{uy_bot + 0.2:.2f}",
        0.3, "none",
    ))
    # Front-left wall & front-right wall
    b.append(path(
        f"M{ux0:.2f},{uy_top:.2f} L{ux0 + 4.8:.2f},{uy_top + 1.8:.2f} "
        f"V{uy_bot + 1.8:.2f} L{ux0:.2f},{uy_bot:.2f} Z",
        0.38, PAPER,
    ))
    b.append(path(
        f"M{ux0 + 4.8:.2f},{uy_top + 1.8:.2f} L{ux0 + 10.0:.2f},{uy_top - 0.6:.2f} "
        f"V{uy_bot - 0.6:.2f} L{ux0 + 4.8:.2f},{uy_bot + 1.8:.2f} Z",
        0.38, "HATCH",
    ))
    # Horizontal top DECK (parallelogram) with O2 hole on top
    b.append(path(
        f"M{ux0:.2f},{uy_top:.2f} L{ux0 + 5.2:.2f},{uy_top - 2.4:.2f} "
        f"L{ux0 + 10.0:.2f},{uy_top - 0.6:.2f} L{ux0 + 4.8:.2f},{uy_top + 1.8:.2f} Z",
        0.45, PAPER,
    ))
    b.append(circle(ux0 + 5.0, uy_top - 0.3, 0.9, 0.35, PAPER))
    b.append(text(iso_x + 7.75, iso_y + 21.0, "FLAT DECK", 2.2, 700, "middle"))

    # ================================================= PART F · O2 POST (1:1 CUT)
    fx = x1 - 61.5
    fy = div_y + 2.5
    f_flap = 10.0
    f_h = 35.0
    f_deck = 16.0
    f_ov = 5.0
    f_w = 12.0
    f_tab = 6.0

    fx_wall = fx + f_flap
    fx_top = fx_wall + f_h
    fx_tab = fx_top + f_tab
    fx_end = fx_top + f_deck
    fy_ov = fy
    fy_w1 = fy + f_ov
    fy_mid = fy_w1 + f_w
    fy_bot = fy_mid + f_w

    f_outline = (
        f"M{fx:.2f},{fy_w1:.2f} H{fx_top:.2f} V{fy_ov:.2f} H{fx_end:.2f} "
        f"V{fy_mid:.2f} H{fx_tab:.2f} V{fy_bot:.2f} H{fx:.2f} Z"
    )
    b.append(path(f_outline, OUTLINE, PAPER))
    b.append(glue(fx, fy_w1, f_flap, 2.0 * f_w))
    b.append(glue(fx_top, fy_mid, f_tab, f_w))
    b.append(path(f_outline, OUTLINE, "none"))
    b.append(line(fx, fy_mid, fx_wall, fy_mid, OUTLINE))
    b.append(line(fx_top, fy_mid, fx_tab, fy_mid, OUTLINE))
    b.append(line(fx_wall, fy_w1, fx_wall, fy_bot, 0.45, "fold"))
    b.append(line(fx_top, fy_w1, fx_top, fy_bot, 0.45, "fold"))
    b.append(line(fx_wall, fy_mid, fx_top, fy_mid, 0.45, "fold"))

    f_hx, f_hy = fx_top + 8.0, fy_ov + 8.0
    b.append(hole(f_hx, f_hy, 4.0))
    b.append(label(fx_wall + f_h / 2.0, fy_w1 + 6.8, "F · O2 POST (1:1)", 2.2, 700, "middle"))
    b.append(text(fx_wall + f_h / 2.0, fy_mid + 6.8, "L-WALL · FOLD 90°", 2.2, 400, "middle"))
    b.append(text(f_hx, fy_mid - 1.5, "DECK · O2", 2.2, 700, "middle"))

    b.append(dim(fx, fy_bot, fx_wall, fy_bot, "10", off=3.2, size=2.2))
    b.append(dim(fx_wall, fy_bot, fx_top, fy_bot, "35 (Z)", off=3.2, size=2.2))
    b.append(dim(fx_top, fy_bot, fx_end, fy_bot, "16", off=3.2, size=2.2))

    # Compact 2-column Key Legend tucked cleanly beneath Part F
    b.append(_compact_legend_2col(
        x1 - 63.0, fy_bot + 8.2, 63.0, 21.2,
        [
            ("cut", "cut 1:1"),
            ("fold", "fold 90°"),
            ("centre", "axis"),
            ("hidden", "±35° / 25 alt"),
        ],
        [
            ("ground", "fixed"),
            ("glue", "glue flap"),
            ("input", "hand lever"),
            ("move", "motion"),
        ],
    ))

    return sheet(
        sid="he",
        title="Hand-driven cardboard eye (one axis)",
        subtitle="Session 1.2 · a fixed pivot plus a pushrod, before any electronics",
        body="\n".join(b),
        desc=(
            f"1:1 {p['desc_size']} monochrome blueprint for a hand-driven cardboard eye: cut patterns for the "
            "100x80 mm face plate (70 mm upright + 10 mm base glue flap, 34 mm window, 42 mm shelf lines), "
            "two folded 100x36 mm cheek shelves (16 mm setback), concave R20 ball-hugging card tiller D "
            "(10 mm aft of rear pole = exact 30.0 mm radius, plus dashed 25 mm alternate test hole) with 30.0 mm "
            "check gauge, 46x16 mm card hand lever E, and fold-up L-angle O2 post F (Z=35 mm, X=+54 mm), "
            "plus a 1:1 top view of the 30-54-30 parallelogram."
        ),
        sheet_label="SHEET 1 · SESSION 1.2",
        scale="1:1",
        check_bar=True,
        paper=paper,
    )


if __name__ == "__main__":
    out_dir = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"
    out_dir.mkdir(parents=True, exist_ok=True)
    for paper in ("letter", "a4"):
        suffix = paper_cfg(paper)["suffix"]
        out = out_dir / f"cardboard-hand-eye{suffix}.svg"
        out.write_text(build(paper=paper))
        print(f"wrote {out}")
