"""Blueprint build sheet 1/4: Cardboard four-bar linkage (Lesson 0).

Monochrome 1:1 technical drawing on US Letter landscape (279.4 x 215.9 mm, default)
and A4 landscape (297 x 210 mm, companion). Run directly to generate both SVGs in
../../apps/web/public/eyeball/.
"""
import math
from pathlib import Path
from style import *


def strip(x, y, length, width=16.0, extra=()):
    """True-scale 1:1 square-cut card strip with Ø4 end brad holes `length` mm apart.

    Overhangs `width / 2` (8.0 mm) straight past each end hole center, giving
    `length + width` total length and 6.0 mm flat margin on all sides of each Ø4 hole.
    """
    r = width / 2.0
    out = [
        rect(x - r, y - r, length + 2.0 * r, width, OUTLINE, PAPER),
        hole(x, y, 4),
        hole(x + length, y, 4),
    ]
    for e in extra:
        out.append(hole(x + e, y, 3))
    return "\n".join(out)


def square_link(p, q, width=4.2, moving=False):
    """Square-ended card strip between two pivots; moving=True fills it solid black."""
    x1, y1 = p
    x2, y2 = q
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    nx, ny = -uy, ux
    hw = width / 2.0
    ov = hw  # matches 1:1 square strip proportion (8 mm overhang on 16 mm width)
    sx, sy = x1 - ux * ov, y1 - uy * ov
    ex, ey = x2 + ux * ov, y2 + uy * ov
    pts = [
        (sx + nx * hw, sy + ny * hw),
        (ex + nx * hw, ey + ny * hw),
        (ex - nx * hw, ey - ny * hw),
        (sx - nx * hw, sy - ny * hw),
    ]
    d = "M" + " L".join(f"{px:.2f},{py:.2f}" for px, py in pts) + " Z"
    fill = INK if moving else PAPER
    return path(d, 0.45, fill, extra='stroke-linejoin="miter"')


def ground_mount(x, y, base_y):
    """Fixed pivot bracket connecting a ground pin at (x, y) to the hatched base."""
    d = f"M{x - 3.0:.2f},{base_y:.2f} L{x - 1.6:.2f},{y + 1.0:.2f} H{x + 1.6:.2f} L{x + 3.0:.2f},{base_y:.2f} Z"
    return path(d, 0.35, PAPER)


def build(paper=DEFAULT_PAPER) -> str:
    p = paper_cfg(paper)
    x0, x1 = p["x0"], p["x1"]
    dy = p["hdr_y"] - 28.0
    extra_w = (x1 - x0) - 246.4

    ground_len, crank_len, coupler_len, rocker_len = 100, 30, 90, 70
    strip_w = 16.0
    sr = strip_w / 2.0
    b = []

    div_x = x0 + 137.5 + extra_w * 0.30
    div_y = 131.5 + dy

    # ── Section dividers ────────────────────────────────────────────────────
    b.append(line(div_x, p["hdr_y"] + 2.0, div_x, div_y - 5.5, HAIR))
    b.append(line(x0, div_y, x1, div_y, THIN))

    # ── [1] CUT · 1:1 TRUE SCALE ────────────────────────────────────────────
    b.append(heading(x0, 34.5 + dy, "1", "CUT · 1:1 TRUE SCALE"))

    sx = x0 + sr  # strip left edge aligns flush with x0
    # Part 1: GROUND 100 (Ø4 ends, Ø3 at 50)
    gy = 45.0 + dy
    b.append(strip(sx, gy, ground_len, width=strip_w, extra=(50,)))
    b.append(label(x0 + 118.5, gy - 2.0, "GROUND", 2.6))
    b.append(text(x0 + 118.5, gy + 1.5, "100 mm", 2.35))
    b.append(text(x0 + 118.5, gy + 4.8, "Ø3 ctr mark", 2.25))
    b.append(dim(sx, gy + sr, sx + 50, gy + sr, "50", off=3.2, size=2.3))
    b.append(dim(sx + 50, gy + sr, sx + 100, gy + sr, "50", off=3.2, size=2.3))
    b.append(dim(sx, gy + sr, sx + ground_len, gy + sr, "100", off=7.2, size=2.3))

    # Part 2: COUPLER 90 (Ø4 ends, Ø3 trace holes at 30 & 60)
    cy = 72.0 + dy
    b.append(strip(sx, cy, coupler_len, width=strip_w, extra=(30, 60)))
    b.append(label(x0 + 108.5, cy - 2.0, "COUPLER", 2.6))
    b.append(text(x0 + 108.5, cy + 1.5, "90 mm", 2.35))
    b.append(text(x0 + 108.5, cy + 4.8, "Ø3 trace holes", 2.25))
    b.append(dim(sx, cy + sr, sx + 30, cy + sr, "30", off=3.2, size=2.3))
    b.append(dim(sx + 30, cy + sr, sx + 60, cy + sr, "30", off=3.2, size=2.3))
    b.append(dim(sx + 60, cy + sr, sx + 90, cy + sr, "30", off=3.2, size=2.3))
    b.append(dim(sx, cy + sr, sx + coupler_len, cy + sr, "90", off=7.2, size=2.3))

    # Part 3 & 4: ROCKER 70 and CRANK 30 side by side
    ry = 102.5 + dy
    b.append(label(x0, ry - 9.8, "ROCKER", 2.6))
    b.append(text(x0 + 12.2, ry - 9.8, "· 70 mm", 2.35))
    b.append(strip(sx, ry, rocker_len, width=strip_w))
    b.append(dim(sx, ry + sr, sx + rocker_len, ry + sr, "70", off=3.4, size=2.3))

    cx = x0 + 89.5 + sr
    b.append(label(x0 + 89.5, ry - 9.8, "CRANK", 2.6))
    b.append(text(x0 + 100.0, ry - 9.8, "· 30 mm (input)", 2.35))
    b.append(strip(cx, ry, crank_len, width=strip_w))
    b.append(dim(cx, ry + sr, cx + crank_len, ry + sr, "30", off=3.4, size=2.3))

    # Notes for section 1
    b.append(text(x0, 119.5 + dy, "Label each strip before cutting. Punch the two ends only.", 2.4))
    b.append(text(x0, 123.2 + dy, "Optional trace: use the small hole 60 mm from the crank end.", 2.4))

    # Full-width Z-stack & brad orientation build note (bridges Cut & Assemble)
    b.append(text(
        x0, 129.2 + dy,
        "Stack: GROUND on base → CRANK & ROCKER → COUPLER on top. Invert left brad (head under base) so COUPLER clears it past half-turn.",
        2.3, 700,
    ))

    # ── [2] ASSEMBLE (SHOWN AT 65%) ─────────────────────────────────────────
    s = 0.65
    b.append(heading(div_x + 3.5, 34.5 + dy, "2", "ASSEMBLE · SHOWN AT 65%"))

    ox = div_x + 26.5 + extra_w * 0.35
    oy = 95.0 + dy
    A = (ox, oy)
    D = (ox + ground_len * s, oy)

    # Leave the two reversals for the builder to predict.
    trace_pts = []
    for k in range(360):
        tk = math.radians(k)
        Bk = (A[0] + crank_len * s * math.cos(tk), A[1] - crank_len * s * math.sin(tk))
        Ck = circle_intersect(Bk, coupler_len * s, D, rocker_len * s, upper=False)
        Pk = (Bk[0] + (Ck[0] - Bk[0]) * 60.0 / 90.0, Bk[1] + (Ck[1] - Bk[1]) * 60.0 / 90.0)
        if k % 4 == 0:
            trace_pts.append(Pk)

    # 30-degree radial stop-motion witness ticks + faint dashed crank orbit circle around Pivot A
    link_w = 4.2
    r_tick_in = crank_len * s + link_w / 2.0 + 1.1
    r_tick_out = r_tick_in + 1.8
    b.append(circle(A[0], A[1], r_tick_in, HAIR, "none", "hidden"))
    for deg in range(0, 360, 30):
        rad = math.radians(deg)
        ca, sa = math.cos(rad), math.sin(rad)
        t_out = r_tick_out + (0.5 if deg % 90 == 0 else 0.0)
        t_w = THIN if deg % 90 == 0 else HAIR
        b.append(line(A[0] + r_tick_in * ca, A[1] - r_tick_in * sa,
                      A[0] + t_out * ca, A[1] - t_out * sa, t_w))
    b.append(line(A[0] + r_tick_in, A[1] - 0.8, A[0] + r_tick_in, A[1] + 0.8, HAIR))

    # Ground centreline, pivot brackets, and opaque-backed hatched fixed base
    base_y = oy + 3.0
    b.append(line(A[0] - 5, oy, D[0] + 5, oy, THIN, "centre"))
    b.append(rect(A[0] - 7, base_y, ground_len * s + 14, 4.0, 0, PAPER))
    b.append(ground(A[0] - 7, base_y, ground_len * s + 14, 4.0))
    b.append(ground_mount(A[0], A[1], base_y))
    b.append(ground_mount(D[0], D[1], base_y))
    b.append(text(ox + 26.0, base_y + 9.2, "Pin GROUND to the box base.", 2.3))
    b.append(text(ox + 26.0, base_y + 12.4, "It never moves.", 2.3))

    # Coupler trace curve (dotted TRACE)
    trace_d = "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in trace_pts) + " Z"
    b.append(path(trace_d, 0.55, "none", "trace"))

    # Current linkage pose at crank angle t = 90 deg
    t = math.radians(90)
    B = (A[0] + crank_len * s * math.cos(t), A[1] - crank_len * s * math.sin(t))
    C = circle_intersect(B, coupler_len * s, D, rocker_len * s, upper=False)
    P60 = (B[0] + (C[0] - B[0]) * 60.0 / 90.0, B[1] + (C[1] - B[1]) * 60.0 / 90.0)
    P30 = (B[0] + (C[0] - B[0]) * 30.0 / 90.0, B[1] + (C[1] - B[1]) * 30.0 / 90.0)

    # Square-ended links: rocker & coupler (white outlined), crank (solid black INPUT)
    b.append(square_link(C, D, width=link_w, moving=False))
    b.append(square_link(B, C, width=link_w, moving=False))
    b.append(square_link(A, B, width=link_w, moving=True))

    # Pencil trace leader drawn before P60 so the 60 mm hole stays open white
    b.append(leader(P60[0], P60[1], ox + 22.0, 41.0 + dy,
                    "pencil trace (60 mm hole)", 2.35, 400, "end"))

    # Open trace holes on coupler
    b.append(circle(P30[0], P30[1], 0.9, 0.35, PAPER))
    b.append(circle(P60[0], P60[1], 1.15, 0.45, PAPER))

    # Pin joints
    for pt_p in (A, B, C, D):
        b.append(pin(pt_p[0], pt_p[1], r=1.35))

    # Input rotation arrow around crank pivot A
    b.append(arc_arrow(A[0], A[1], 10.2, 115, 184, 0.45))
    b.append(text(A[0] - 11.8, oy - 5.2, "turn", 2.35, 700, "end"))
    b.append(text(A[0] - 11.8, oy - 2.2, "this", 2.35, 700, "end"))

    # Leaders & callouts anchored geometrically to current links
    cp_t = 0.18
    cp_x = B[0] + (C[0] - B[0]) * cp_t
    cp_y = B[1] + (C[1] - B[1]) * cp_t - 2.0
    b.append(leader(cp_x, cp_y, ox + 1.5, 53.5 + dy, "COUPLER 90", 2.35, 700, "end"))
    b.append(leader(A[0] - 2.1, A[1] - 11.0, ox - 5.5, 63.0 + dy, "CRANK 30", 2.35, 700, "end"))

    rk_x = D[0] + (C[0] - D[0]) * 0.78 + 2.0
    rk_y = D[1] + (C[1] - D[1]) * 0.78 - 0.5
    b.append(leader(rk_x, rk_y, D[0] - 4.0, 43.0 + dy, "ROCKER 70", 2.35, 700, "start"))

    b.append(label(ox + 41.0, oy - 2.6, "GROUND 100", 2.3, 700, "middle"))

    t300_x = A[0] + r_tick_out * math.cos(math.radians(300))
    t300_y = A[1] - r_tick_out * math.sin(math.radians(300))
    b.append(leader(t300_x, t300_y, ox + 21.0, oy + 26.8, "30° ticks on drawing only", 2.3, 400, "start"))

    # ── [3] GUESS BEFORE YOU CUT ───────────────────────────────────────────────
    b.append(heading(x0, div_y + 7.2, "3", "GUESS BEFORE YOU CUT"))
    b.append(strip(sx, div_y + 20, 65, width=strip_w))
    b.append(label(x0 + 40.5, div_y + 21, "SWAP 65 mm", 3, 700, "middle"))
    b.append(text(x0, div_y + 34, "Five strips. Start with CRANK 30.", 2.7))
    b.append(text(x0, div_y + 39, "Save SWAP 65 for the second run.", 2.7))
    for i, q in enumerate([
        "Mark two guesses on the mat.",
        "How far will ROCKER swing?",
        "Draw both ends of its swing.",
        "With SWAP 65 instead of CRANK 30,",
        "can you turn a full circle?  Y / N",
    ]):
        b.append(text(x0 + 86, div_y + 12 + i * 6.5, q, 2.7))

    # ── KEY / LEGEND ────────────────────────────────────────────────────────
    b.append(legend(x1 - 68.0, div_y + 2.5, [
        ("cut", "cut edge (1:1)"),
        ("hole", "brad Ø4 / trace Ø3"),
        ("input", "input link (crank)"),
        ("ground", "fixed ground base"),
        ("hidden", "crank orbit"),
        ("trace", "coupler pencil trace"),
        ("move", "turn the crank"),
    ], w=68.0, row_step=5.2))

    return sheet(
        sid="fb",
        title="Cardboard four-bar linkage",
        subtitle="Session 1.1 · the servo-pushrod-arm loop every eye mechanism uses",
        body="\n".join(b),
        desc=(f"Print-scale {p['desc_size']} monochrome blueprint cut sheet for a 100/30/90/70 mm "
              "crank-rocker four-bar linkage in card with brass paper fasteners, an assembled view "
              "with the coupler curve, and a spare 65 mm crank."),
        sheet_label="SHEET 0A · CUT",
        scale="1:1",
        check_bar=True,
        paper=paper,
    )


def build_base(paper):
    # Upper assembly branch. Scale reads counterclockwise from horizontal.
    x, y = 67, 135
    pivot = x + 100
    parts = [rect(x - 8, y - 8, 116, 16, THIN, PAPER, "hidden"),
             hole(x, y, 4), hole(pivot, y, 4),
             label(x + 50, y + 1, "GROUND 100", 3, 700, "middle"),
             text(x, y + 15, "CRANK", 3, 700, "middle"),
             text(pivot, y + 15, "ROCKER", 3, 700, "middle")]
    for deg in range(70, 166, 5):
        a = math.radians(deg)
        def point(r):
            return pivot + r * math.cos(a), y - r * math.sin(a)
        major = deg % 10 == 0
        parts.append(line(*point(82 if major else 86), *point(90), OUTLINE if major else THIN))
        if major:
            parts.append(text(*point(96), f"{deg}°", 3, 700, "middle"))
    for i, note in enumerate([
        "1   Tape this page to a box base.",
        "    Leave room around both pins.",
        "2   Pin GROUND on the two marks.",
        "    Build above the dashed box.",
        "3   At each change of direction,",
        "    line up a ruler through both",
        "    rocker pins. Mark the tick.",
        "4   Subtract the smaller reading",
        "    from the larger one.",
    ]):
        parts.append(text(20, 39 + i * 6, note, 2.8))
    for i, note in enumerate([
        "My guess  ______ °", "First end ______ °", "Other end ______ °",
        "Swing     ______ °", "SWAP 65 guess   Y / N", "Result _______________",
        "Next try _____________",
    ]):
        parts.append(text(211, 78 + i * 11, note, 3))
    parts.append(text(20, 165, "Keep this page flat. Cut the five strips from the other page.", 3, 700))
    return sheet("dial", "Rocker measuring mat", "Read through the two pin centers. Each small tick is five degrees.",
                 "\n".join(parts), "Full size ground pivots and a rocker angle scale.", paper=paper,
                 sheet_label="SHEET 0B · MAT")


if __name__ == "__main__":
    out_dir = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"
    out_dir.mkdir(parents=True, exist_ok=True)
    for paper in ("letter", "a4"):
        suffix = paper_cfg(paper)["suffix"]
        out = out_dir / f"cardboard-four-bar{suffix}.svg"
        out.write_text(build(paper=paper))
        print(f"wrote {out}")
        (out_dir / f"rocker-mat{suffix}.svg").write_text(build_base(paper))
