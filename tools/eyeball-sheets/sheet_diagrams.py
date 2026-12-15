#!/usr/bin/env python3
"""Monochrome blueprint generator for the 3 eyeball technical diagrams.

Generates:
  - ../../apps/web/public/eyeball/concentric-section.svg  (880 x 440)
  - ../../apps/web/public/eyeball/gimbal-vs-pushrod.svg   (880 x 340)
  - ../../apps/web/public/eyeball/bench-wiring.svg        (880 x 340)

Pure #000/#fff presentation attributes for print/plotters, plus adaptive
Catppuccin Mocha dark-mode CSS via style.adaptive_style() for screen viewing.
"""
from __future__ import annotations

import math
from pathlib import Path
from style import FONT, INK, PAPER, adaptive_style, esc

OUT_DIR = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"

# Pixel-space stroke weights calibrated to 880 px width (matching A4 mm weights)
SW_HEAVY = 2.6
SW_OUTLINE = 1.75
SW_MED = 1.25
SW_THIN = 0.85
SW_HAIR = 0.6

D_DASH = {
    "centre": "12 4 2.5 4",
    "hidden": "6 4",
    "fine": "4 3",
    "trace": "1 4",
}


# ---------------------------------------------------------------------------
# Primitives (pixel coordinates, strict #000 / #fff presentation attributes)
# ---------------------------------------------------------------------------
def d_text(
    x: float,
    y: float,
    s: str,
    size: float = 10.5,
    weight: int = 400,
    anchor: str = "start",
    italic: bool = False,
    fill: str = INK,
) -> str:
    st = ' font-style="italic"' if italic else ""
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size:.1f}" '
        f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{st}>{esc(s)}</text>'
    )


def d_line(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    sw: float = SW_OUTLINE,
    dash: str | None = None,
    stroke: str = INK,
    cap: str = "butt",
    marker_start: str | None = None,
    marker_end: str | None = None,
) -> str:
    da = f' stroke-dasharray="{D_DASH.get(dash, dash)}"' if dash else ""
    lc = f' stroke-linecap="{cap}"' if cap != "butt" else ""
    ms = f' marker-start="{marker_start}"' if marker_start else ""
    me = f' marker-end="{marker_end}"' if marker_end else ""
    return (
        f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
        f'stroke="{stroke}" stroke-width="{sw}"{da}{lc}{ms}{me}/>'
    )


def d_path(
    d: str,
    sw: float = SW_OUTLINE,
    fill: str = "none",
    stroke: str = INK,
    dash: str | None = None,
    marker_start: str | None = None,
    marker_end: str | None = None,
    extra: str = "",
) -> str:
    da = f' stroke-dasharray="{D_DASH.get(dash, dash)}"' if dash else ""
    ms = f' marker-start="{marker_start}"' if marker_start else ""
    me = f' marker-end="{marker_end}"' if marker_end else ""
    ex = f" {extra}" if extra else ""
    return (
        f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"'
        f"{da}{ms}{me}{ex}/>"
    )


def d_rect(
    x: float,
    y: float,
    w: float,
    h: float,
    sw: float = SW_OUTLINE,
    fill: str = PAPER,
    stroke: str = INK,
    dash: str | None = None,
) -> str:
    da = f' stroke-dasharray="{D_DASH.get(dash, dash)}"' if dash else ""
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" '
        f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{da}/>'
    )


def d_circle(
    cx: float,
    cy: float,
    r: float,
    sw: float = SW_OUTLINE,
    fill: str = PAPER,
    stroke: str = INK,
    dash: str | None = None,
) -> str:
    da = f' stroke-dasharray="{D_DASH.get(dash, dash)}"' if dash else ""
    return (
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" '
        f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{da}/>'
    )


def d_badge(x: float, y: float, label_txt: str, w: float = 52.0, h: float = 19.0, size: float = 10.5) -> str:
    """Solid-ink boxed badge with paper text (inverts cleanly in dark mode)."""
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{INK}"/>'
        + d_text(x + w / 2.0, y + h * 0.72, label_txt, size, 700, "middle", fill=PAPER)
    )


def d_leader(
    tx: float,
    ty: float,
    ex: float,
    ey: float,
    shelf: float,
    lines: list[tuple[str, float, int]],
    line_step: float = 15.0,
) -> str:
    """Drafting leader: target dot -> angled segment -> horizontal shelf -> stacked text."""
    anchor = "start" if shelf >= 0 else "end"
    sx = ex + shelf
    tx_off = 6.0 if shelf >= 0 else -6.0
    out = [
        d_circle(tx, ty, 2.3, 0, INK, "none"),
        d_path(f"M{tx:.1f},{ty:.1f} L{ex:.1f},{ey:.1f} H{sx:.1f}", SW_THIN, "none"),
    ]
    for i, (txt, sz, wt) in enumerate(lines):
        out.append(d_text(sx + tx_off, ey + 3.5 + i * line_step, txt, sz, wt, anchor))
    return "\n".join(out)


def d_hdim(
    x1: float,
    x2: float,
    y: float,
    ext_from_y: float,
    label_txt: str,
    size: float = 10.0,
    above: bool = False,
    marker_kind: str = "TICK",
) -> str:
    """Horizontal architectural dimension bar with extension lines and knockout label."""
    if x2 < x1:
        x1, x2 = x2, x1
    dir_y = -1.0 if y < ext_from_y else 1.0
    ext_start = ext_from_y + dir_y * 4.0
    ext_end = y + dir_y * 6.0
    mx = (x1 + x2) / 2.0
    tw = len(label_txt) * size * 0.62 + 10.0
    ty = y - 6.0 if above else y + 3.5
    out = [
        d_line(x1, ext_start, x1, ext_end, SW_HAIR),
        d_line(x2, ext_start, x2, ext_end, SW_HAIR),
        d_line(x1, y, x2, y, SW_THIN, marker_start=marker_kind, marker_end=marker_kind),
    ]
    if not above:
        out.append(
            f'<rect x="{mx - tw / 2.0:.1f}" y="{y - size * 0.65:.1f}" '
            f'width="{tw:.1f}" height="{size * 1.25:.1f}" fill="{PAPER}"/>'
        )
    out.append(d_text(mx, ty, label_txt, size, 700, "middle"))
    return "\n".join(out)


def d_vdim(
    x: float,
    y1: float,
    y2: float,
    ext_from_x: float,
    label_txt: str,
    size: float = 10.0,
    marker_kind: str = "TICK",
) -> str:
    """Vertical architectural dimension bar with horizontal knockout label."""
    if y2 < y1:
        y1, y2 = y2, y1
    dir_x = -1.0 if x < ext_from_x else 1.0
    ext_start = ext_from_x + dir_x * 4.0
    ext_end = x + dir_x * 6.0
    my = (y1 + y2) / 2.0
    tw = len(label_txt) * size * 0.62 + 8.0
    out = [
        d_line(ext_start, y1, ext_end, y1, SW_HAIR),
        d_line(ext_start, y2, ext_end, y2, SW_HAIR),
        d_line(x, y1, x, y2, SW_THIN, marker_start=marker_kind, marker_end=marker_kind),
        f'<rect x="{x - tw / 2.0:.1f}" y="{my - size * 0.65:.1f}" '
        f'width="{tw:.1f}" height="{size * 1.25:.1f}" fill="{PAPER}"/>',
        d_text(x, my + 3.5, label_txt, size, 700, "middle"),
    ]
    return "\n".join(out)


def d_defs(sid: str) -> str:
    return f"""<defs>
<pattern id="{sid}-hatch45" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="{INK}" stroke-width="0.75"/></pattern>
<pattern id="{sid}-hatch135" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="7" stroke="{INK}" stroke-width="0.75"/></pattern>
<pattern id="{sid}-xhatch" width="5.5" height="5.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 V5.5 M0,0 H5.5" fill="none" stroke="{INK}" stroke-width="0.65"/></pattern>
<pattern id="{sid}-stipple" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="0.65" fill="{INK}"/><circle cx="4.5" cy="4.5" r="0.65" fill="{INK}"/></pattern>
<marker id="{sid}-arrow" viewBox="0 0 8 6" refX="7.5" refY="3" markerWidth="7" markerHeight="5.2" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="{INK}"/></marker>
<marker id="{sid}-tick" viewBox="0 0 8 6" refX="7.5" refY="3" markerWidth="10" markerHeight="7.5" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0.8 L8,3 L0,5.2 Z" fill="{INK}"/></marker>
<marker id="{sid}-slash" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M1,7 L7,1" stroke="{INK}" stroke-width="1.35" fill="none"/></marker>
</defs>"""


def d_frame(w: int, h: int, fig_code: str, title_line: str, right_tag: str) -> str:
    """Double drafting border, corner registration ticks, and top technical title strip."""
    out = [
        f'<rect width="{w}" height="{h}" fill="{PAPER}"/>',
        d_rect(8, 8, w - 16, h - 16, SW_THIN, "none"),
        d_rect(16, 16, w - 32, h - 32, 2.1, "none"),
    ]
    for tx in (w * 0.25, w * 0.5, w * 0.75):
        out.append(d_line(tx, 8, tx, 16, SW_HAIR))
        out.append(d_line(tx, h - 16, tx, h - 8, SW_HAIR))
    for ty in (h * 0.35, h * 0.68):
        out.append(d_line(8, ty, 16, ty, SW_HAIR))
        out.append(d_line(w - 16, ty, w - 8, ty, SW_HAIR))

    bar_y = 50.0
    out.append(d_line(16, bar_y, w - 16, bar_y, SW_MED))
    out.append(d_badge(26, 23.5, fig_code, 54, 19, 10.5))
    out.append(d_text(90, 36.8, title_line, 11.5, 700, "start"))
    if right_tag:
        out.append(d_text(w - 26, 36.5, right_tag, 9.5, 400, "end"))
    return "\n".join(out)


def wrap_diagram(
    sid: str,
    w: int,
    h: int,
    title: str,
    desc: str,
    body: str,
) -> str:
    body = (
        body.replace('"ARROW"', f'"url(#{sid}-arrow)"')
        .replace('"TICK"', f'"url(#{sid}-tick)"')
        .replace('"SLASH"', f'"url(#{sid}-slash)"')
        .replace('"HATCH45"', f'"url(#{sid}-hatch45)"')
        .replace('"HATCH135"', f'"url(#{sid}-hatch135)"')
        .replace('"XHATCH"', f'"url(#{sid}-xhatch)"')
        .replace('"STIPPLE"', f'"url(#{sid}-stipple)"')
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
        f'role="img" aria-labelledby="{sid}-t {sid}-d">\n'
        f'<title id="{sid}-t">{esc(title)}</title>\n'
        f'<desc id="{sid}-d">{esc(desc)}</desc>\n'
        f"{adaptive_style()}\n"
        f"{d_defs(sid)}\n"
        f"{body}\n"
        f"</svg>\n"
    )


def _polar(cx: float, cy: float, r: float, deg: float) -> tuple[float, float]:
    """Math angle in degrees (0 = +X right, 90 = -Y up) to SVG (x, y)."""
    rad = math.radians(deg)
    return (cx + r * math.cos(rad), cy - r * math.sin(rad))


def _annular_arc_path(
    cx: float,
    cy: float,
    r_in: float,
    r_out: float,
    a_start_deg: float,
    a_end_deg: float,
) -> str:
    """Closed annular sector from a_start_deg CCW to a_end_deg (math degrees)."""
    sweep_deg = (a_end_deg - a_start_deg) % 360.0
    large = 1 if sweep_deg > 180.0 else 0
    o0 = _polar(cx, cy, r_out, a_start_deg)
    o1 = _polar(cx, cy, r_out, a_end_deg)
    i1 = _polar(cx, cy, r_in, a_end_deg)
    i0 = _polar(cx, cy, r_in, a_start_deg)
    return (
        f"M{o0[0]:.1f},{o0[1]:.1f} "
        f"A{r_out:.1f},{r_out:.1f} 0 {large} 0 {o1[0]:.1f},{o1[1]:.1f} "
        f"L{i1[0]:.1f},{i1[1]:.1f} "
        f"A{r_in:.1f},{r_in:.1f} 0 {large} 1 {i0[0]:.1f},{i0[1]:.1f} Z"
    )


# ---------------------------------------------------------------------------
# DIAGRAM 1: concentric-section.svg (880 x 440)
# ---------------------------------------------------------------------------
def build_concentric_section() -> str:
    w, h = 880, 440
    cx, cy = 468.0, 224.0
    scale = 6.0  # 6.0 px per mm
    r_eye = 15.0 * scale       # 90.0 px (Ø30 mm OD)
    r_in = 13.0 * scale        # 78.0 px (2.0 mm wall)
    r_lid_in = 15.8 * scale    # 94.8 px (0.8 mm uniform radial gap)
    r_lid_out = 17.4 * scale   # 104.4 px (1.6 mm eyelid shell)

    b: list[str] = [
        d_frame(
            w,
            h,
            "FIG 01",
            "SIDE CROSS-SECTION (Y\u2013Z PLANE) \u00b7 30 MM CONCENTRIC STACK \u00b7 ORIGIN (0,0,0)",
            "6 PX/MM \u00b7 NOT TO PRINT SCALE",
        )
    ]

    # Bottom spec strip (y = 392..424)
    b.append(d_line(16, 392, w - 16, 392, SW_MED))
    b.append(
        d_text(
            w / 2.0,
            411.5,
            "WALLS: SCLERA 2.0 MM \u00b7 EYELIDS 1.6 MM \u00b7 PIVOT BORES \u00d82.4 MM (M2 CLEARANCE) \u00b7 UPPER LID TRACKS +0.75\u00d7 GAZE PITCH",
            9.5,
            700,
            "middle",
        )
    )

    # Coordinate crosshairs (+Y GAZE horizontal, +Z UP vertical)
    b.append(d_line(170, cy, 748, cy, SW_HAIR, "centre"))
    b.append(d_line(cx, 68, cx, 344, SW_HAIR, "centre"))
    # +Z UP arrow
    b.append(d_line(cx, 102, cx, 66, SW_MED, marker_end="ARROW"))
    b.append(d_text(cx + 10, 77, "+Z UP", 10.0, 700, "start"))
    # +Y GAZE arrow (extending forward of flush R15.0 cornea apex)
    b.append(d_line(cx + r_eye + 14.0, cy, 756, cy, SW_MED, "hidden", marker_end="ARROW"))
    b.append(d_text(764, cy + 3.5, "+Y GAZE", 10.0, 700, "start"))

    # --- MG90S Servo Keep-out Envelope (true 22.8 x 12.2 mm at 6 px/mm + wider 32.5 mm ears!) ---
    # Body: 12.2 mm wide (73.2 px) x 22.8 mm tall (136.8 px)
    # Mounting ears: 32.5 mm tall (195.0 px -> 29.1 px wider past top & bottom of body!), 15.0 px flange thickness
    sw_box = 12.2 * scale      # 73.2 px
    sh_box = 22.8 * scale      # 136.8 px
    ear_ext = (32.5 - 22.8) / 2.0 * scale  # 29.1 px past each end
    ear_th = 2.5 * scale       # 15.0 px flange thickness
    sx = 70.0
    sy = cy - sh_box / 2.0     # 155.6..292.4
    ear_x = sx + sw_box - ear_th - 8.0

    # Mounting ears extending WIDER than the 22.8 mm body (total 32.5 mm span)
    b.append(d_rect(ear_x, sy - ear_ext, ear_th, ear_ext, SW_THIN, PAPER, dash="hidden"))
    b.append(d_rect(ear_x, sy + sh_box, ear_th, ear_ext, SW_THIN, PAPER, dash="hidden"))
    # Mounting hole marks in top & bottom ears
    b.append(d_circle(ear_x + ear_th / 2.0, sy - ear_ext / 2.0, 3.0, SW_HAIR, PAPER))
    b.append(d_circle(ear_x + ear_th / 2.0, sy + sh_box + ear_ext / 2.0, 3.0, SW_HAIR, PAPER))
    # Main MG90S body keep-out (22.8 x 12.2 mm)
    b.append(d_rect(sx, sy, sw_box, sh_box, SW_OUTLINE, PAPER, dash="hidden"))
    # Labels inside MG90S body ("MG90S" = 10.0 px, strictly smaller than 11.5 px plate title!)
    b.append(d_text(sx + sw_box / 2.0, sy + 44, "MG90S", 10.0, 700, "middle"))
    b.append(d_text(sx + sw_box / 2.0, sy + 61, "22.8\u00d712.2", 9.0, 400, "middle"))
    b.append(d_text(sx + sw_box / 2.0, sy + 76, "mm BODY", 9.0, 400, "middle"))
    b.append(d_text(sx + sw_box / 2.0, sy + 94, "EARS 32.5", 9.0, 400, "middle"))
    b.append(d_text(sx + sw_box / 2.0, sy + 111, "(KEEP-OUT)", 9.0, 400, "middle", italic=True))

    # --- Eyeball Sclera Section (R_eye = 90, R_in = 78, open at front iris recess) ---
    iris_r = 7.0 * scale  # 42.0 px (Ø14 mm iris)
    ang_open_out = math.degrees(math.asin(iris_r / r_eye))  # 27.82°
    ang_open_in = math.degrees(math.asin(iris_r / r_in))    # 32.58°
    p_o_top = _polar(cx, cy, r_eye, ang_open_out)
    p_o_bot = _polar(cx, cy, r_eye, -ang_open_out)
    p_i_top = _polar(cx, cy, r_in, ang_open_in)
    p_i_bot = _polar(cx, cy, r_in, -ang_open_in)
    sclera_cut_d = (
        f"M{p_o_top[0]:.1f},{p_o_top[1]:.1f} "
        f"A{r_eye:.1f},{r_eye:.1f} 0 1 0 {p_o_bot[0]:.1f},{p_o_bot[1]:.1f} "
        f"L{p_i_bot[0]:.1f},{p_i_bot[1]:.1f} "
        f"A{r_in:.1f},{r_in:.1f} 0 1 1 {p_i_top[0]:.1f},{p_i_top[1]:.1f} Z"
    )
    b.append(d_path(sclera_cut_d, 0, PAPER, "none"))
    b.append(d_path(sclera_cut_d, SW_OUTLINE, "HATCH45", INK))

    # --- Rear Pitch Clevis Lug at 45° above rear pole (135°) + Horizontal M2 Pushrod ---
    # Moving lug to 135° guarantees >40 deg margin from dead-center toggle across ±20° pitch!
    lug_x, lug_y = _polar(cx, cy, r_eye, 135.0)  # (404.4, 160.4)
    horn_x = sx + sw_box + 18.0                  # 161.2 (output horn tip right of MG90S)
    spline_y = sy + 36.0                         # output spline axis 6.0 mm from top of body
    # Servo horn arm rising from output spline up to pushrod elevation (y = lug_y)
    b.append(d_line(sx + sw_box, spline_y, horn_x, spline_y, SW_MED))
    b.append(d_line(horn_x, spline_y, horn_x, lug_y, 5.2, stroke=INK, cap="round"))
    b.append(d_line(horn_x, spline_y, horn_x, lug_y, 2.2, stroke=PAPER, cap="round"))
    b.append(d_circle(horn_x, spline_y, 3.8, SW_MED, PAPER))
    # Horizontal M2 pushrod + ball links
    b.append(d_line(horn_x, lug_y, lug_x, lug_y, 5.2, stroke=INK, cap="round"))
    b.append(d_line(horn_x, lug_y, lug_x, lug_y, 2.2, stroke=PAPER, cap="round"))
    b.append(d_circle(horn_x, lug_y, 5.0, SW_OUTLINE, PAPER))
    b.append(d_circle(horn_x, lug_y, 1.8, 0, INK, "none"))
    b.append(d_circle(lug_x, lug_y, 5.0, SW_OUTLINE, PAPER))
    b.append(d_circle(lug_x, lug_y, 1.8, 0, INK, "none"))
    b.append(d_text((horn_x + lug_x) / 2.0, lug_y - 14.0, "M2 PUSHROD + BALL LINK (45\u00b0 LUG)", 9.5, 700, "middle"))

    # --- Recessed Iris (-2.2 mm behind cornea rim) + Pupil + Flush Concentric R15.0 Cornea Dome ---
    iris_x = p_o_top[0] - 2.2 * scale  # 13.2 px behind cornea rim
    b.append(d_line(iris_x, cy - iris_r, p_o_top[0], cy - iris_r, SW_MED))
    b.append(d_line(iris_x, cy + iris_r, p_o_bot[0], cy + iris_r, SW_MED))
    b.append(d_rect(iris_x - 4.5, cy - iris_r, 6.5, 2 * iris_r, SW_MED, "XHATCH"))
    b.append(d_rect(iris_x - 1.5, cy - 17.0, 5.0, 34.0, SW_THIN, INK))

    # Outer spherical cap of clear cornea dome is FLUSH & CONCENTRIC with (cx, cy) at R = 15.0 mm (90.0 px)
    # -> exact 0.8 mm uniform radial clearance to R_lid_in = 15.8 mm (94.8 px), ZERO collision!
    b.append(
        d_path(
            f"M{p_o_top[0]:.1f},{p_o_top[1]:.1f} A{r_eye:.1f},{r_eye:.1f} 0 0 1 {p_o_bot[0]:.1f},{p_o_bot[1]:.1f}",
            SW_OUTLINE,
            "none",
        )
    )
    r_cornea_in = 14.0 * scale  # 84.0 px (1.0 mm clear acrylic/resin shell wall)
    ang_c_in = math.degrees(math.asin(iris_r / r_cornea_in))  # 30.0°
    pc_top = _polar(cx, cy, r_cornea_in, ang_c_in)
    pc_bot = _polar(cx, cy, r_cornea_in, -ang_c_in)
    b.append(
        d_path(
            f"M{pc_top[0]:.1f},{pc_top[1]:.1f} A{r_cornea_in:.1f},{r_cornea_in:.1f} 0 0 1 {pc_bot[0]:.1f},{pc_bot[1]:.1f}",
            SW_HAIR,
            "none",
            dash="fine",
        )
    )

    # --- Concentric Upper & Lower Eyelids (R_in=94.8, R_out=104.4, 0.8 mm uniform radial gap) ---
    upper_lid_d = _annular_arc_path(cx, cy, r_lid_in, r_lid_out, 26.0, 114.0)
    b.append(d_path(upper_lid_d, 0, PAPER, "none"))
    b.append(d_path(upper_lid_d, SW_OUTLINE, "HATCH135", INK))

    lower_lid_d = _annular_arc_path(cx, cy, r_lid_in, r_lid_out, 246.0, 334.0)
    b.append(d_path(lower_lid_d, 0, PAPER, "none"))
    b.append(d_path(lower_lid_d, SW_OUTLINE, "HATCH135", INK))

    # --- Shared Pivot Origin (0,0,0) Precision Target ---
    b.append(d_circle(cx, cy, 8.0, SW_OUTLINE, PAPER))
    b.append(d_circle(cx, cy, 3.0, 0, INK, "none"))
    b.append(d_line(cx - 12, cy, cx + 12, cy, SW_THIN))
    b.append(d_line(cx, cy - 12, cx, cy + 12, SW_THIN))

    # --- Architectural Dimensions ---
    # 1. Internal R15.0 radial arrow at 312° (completely open lower-right quadrant inside sclera)
    r_pt = _polar(cx, cy, r_eye, 312.0)
    b.append(d_line(cx, cy, r_pt[0], r_pt[1], SW_THIN, marker_end="TICK"))
    r_mid = _polar(cx, cy, r_eye * 0.56, 312.0)
    b.append(f'<rect x="{r_mid[0] - 20:.1f}" y="{r_mid[1] - 7.5:.1f}" width="40" height="14" fill="{PAPER}"/>')
    b.append(d_text(r_mid[0], r_mid[1] + 2.8, "R15.0", 9.5, 700, "middle"))

    # 2. Horizontal Ø30.0 mm OD overall diameter bar below eye (concise label so both arrow shafts show cleanly)
    b.append(d_hdim(cx - r_eye, cx + r_eye, 362.0, cy + r_eye + 14.0, "\u00d830.0 mm OD", 9.5))

    # --- Clean Callout Leaders (zero crossings, zero overlaps) ---
    # 1. R_eye = 15.0 mm leader lands DIRECTLY on the actual sclera outer circle (200°, R15.0), NOT the lid!
    sclera_pt = _polar(cx, cy, r_eye, 200.0)
    b.append(
        d_leader(
            sclera_pt[0],
            sclera_pt[1],
            344.0,
            274.0,
            -20.0,
            [
                ("R_eye = 15.0 mm (\u00d830 OD)", 10.0, 700),
                ("SCLERA WALL: 2.0 mm (45\u00b0)", 9.5, 400),
            ],
            line_step=14.5,
        )
    )

    # 2. Shared Pivot leader (bottom-left clear zone below R_eye leader)
    b.append(
        d_leader(
            cx - 5.6,
            cy + 5.6,
            344.0,
            326.0,
            -20.0,
            [
                ("SHARED PIVOT (0, 0, 0)", 10.0, 700),
                ("EYE + UPPER & LOWER LIDS", 9.0, 400),
            ],
            line_step=14.0,
        )
    )

    # 3. Top-right leader: concentric eyelid shells (lands on R17.4 outer lid)
    lid_t = _polar(cx, cy, r_lid_out, 52.0)
    b.append(
        d_leader(
            lid_t[0],
            lid_t[1],
            584.0,
            92.0,
            18.0,
            [
                ("EYELID SHELLS: 1.6 mm (135\u00b0)", 10.0, 700),
                ("R_lid = 15.8..17.4 mm", 9.5, 400),
                ("UNIFORM 0.8 mm GAP TO R15.0", 9.5, 400),
            ],
            line_step=16.0,
        )
    )

    # 4. Gap pointer right into the 0.8 mm radial gap (106°, left of +Z UP)
    gap_pt = _polar(cx, cy, (r_eye + r_lid_in) / 2.0, 106.0)
    b.append(
        d_leader(
            gap_pt[0],
            gap_pt[1],
            378.0,
            84.0,
            -20.0,
            [("0.8 mm RADIAL GAP", 9.5, 700)],
        )
    )

    # 5. Bottom-right leader: Optical Depth Stack (lands cleanly on flush R15.0 cornea cap at -14°)
    cornea_pt = _polar(cx, cy, r_eye, -14.0)
    b.append(
        d_leader(
            cornea_pt[0],
            cornea_pt[1],
            590.0,
            292.0,
            18.0,
            [
                ("OPTICAL DEPTH STACK", 10.0, 700),
                ("FLUSH R15.0 CORNEA DOME", 9.5, 700),
                ("\u00d814 mm RECESSED IRIS (-2.2 mm)", 9.5, 400),
            ],
            line_step=15.5,
        )
    )

    return wrap_diagram(
        "cs",
        w,
        h,
        "Concentric Animatronic Eyeball Side Cross-Section",
        "Monochrome blueprint side cross-section in the Y-Z plane at 6 px/mm (not to print scale) showing a 30 mm hollow eyeball sclera (2.0 mm wall), recessed 14 mm iris (-2.2 mm) behind a flush concentric R15.0 mm cornea dome, concentric upper and lower eyelids (1.6 mm wall, 0.8 mm uniform radial gap) sharing the pivot origin (0,0,0), rear M2 pushrod on a 45-degree pitch lug (135 deg), and true-aspect MG90S servo envelope (22.8 x 12.2 mm body, 32.5 mm mounting ears).",
        "\n".join(b),
    )


# ---------------------------------------------------------------------------
# DIAGRAM 2: gimbal-vs-pushrod.svg (880 x 340)
# ---------------------------------------------------------------------------
def build_gimbal_vs_pushrod() -> str:
    w, h = 880, 340
    b: list[str] = [
        d_frame(
            w,
            h,
            "FIG 02",
            "2-DOF EYEBALL ARCHITECTURE \u00b7 TOP-DOWN COMPARISON (X\u2013Y PLANE)",
            "TOP VIEW \u00b7 +Y FRONT",
        )
    ]

    # Center vertical panel divider
    b.append(d_line(432, 50, 432, h - 16, SW_MED))

    # =====================================================================
    # PANEL A: NESTED CARDAN GIMBAL (x = 16..432)
    # =====================================================================
    b.append(d_badge(28, 60, "A", 22, 18, 10.5))
    b.append(d_text(58, 73, "NESTED CARDAN GIMBAL", 11.0, 700, "start"))
    b.append(d_text(28, 92, "Direct axes \u00b7 easy CAD \u00b7 bulky around equator", 9.5, 400, "start", italic=True))

    acx, acy = 212.0, 186.0
    r_ball = 35.0
    r_in_in, r_in_out = 45.0, 51.0
    r_out_in, r_out_out = 59.0, 66.0

    # Axes
    b.append(d_line(acx - 82, acy, acx + 82, acy, SW_HAIR, "centre"))
    b.append(d_line(acx, acy - 72, acx, acy + 72, SW_HAIR, "centre"))

    # Outer yaw yoke (uncut top-view body -> clean outline + subtle dot stipple, NO section hatch!)
    outer_yoke_d = _annular_arc_path(acx, acy, r_out_in, r_out_out, 132.0, 408.0)
    b.append(d_path(outer_yoke_d, 0, PAPER, "none"))
    b.append(d_path(outer_yoke_d, SW_OUTLINE, "STIPPLE", INK))

    # Inner pitch ring (uncut top-view body -> clean crisp white outline, NO section hatch!)
    inner_ring_d = (
        f"M{acx + r_in_out:.1f},{acy:.1f} A{r_in_out:.1f},{r_in_out:.1f} 0 1 0 {acx - r_in_out:.1f},{acy:.1f} "
        f"A{r_in_out:.1f},{r_in_out:.1f} 0 1 0 {acx + r_in_out:.1f},{acy:.1f} Z "
        f"M{acx + r_in_in:.1f},{acy:.1f} A{r_in_in:.1f},{r_in_in:.1f} 0 1 1 {acx - r_in_in:.1f},{acy:.1f} "
        f"A{r_in_in:.1f},{r_in_in:.1f} 0 1 1 {acx + r_in_in:.1f},{acy:.1f} Z"
    )
    b.append(d_path(inner_ring_d, SW_OUTLINE, PAPER, INK, extra='fill-rule="evenodd"'))

    # Eyeball sphere + front cornea/iris arc (+Y is UP)
    b.append(d_circle(acx, acy, r_ball, SW_OUTLINE, PAPER))
    iris_l = _polar(acx, acy, r_ball, 114.0)
    iris_r = _polar(acx, acy, r_ball, 66.0)
    b.append(
        d_path(
            f"M{iris_l[0]:.1f},{iris_l[1]:.1f} A{r_ball:.1f},{r_ball:.1f} 0 0 1 {iris_r[0]:.1f},{iris_r[1]:.1f}",
            4.2,
            "none",
        )
    )
    b.append(d_line(acx, acy - r_in_out - 4, acx, acy - r_in_out - 24, SW_MED, marker_end="ARROW"))
    b.append(d_text(acx + 10, acy - r_in_out - 14, "+Y", 9.5, 700, "start"))

    # Pitch pins (solid black pins through inner ring into eyeball)
    b.append(d_rect(acx - r_in_out - 3, acy - 2.6, r_in_out - r_ball + 6, 5.2, SW_THIN, INK))
    b.append(d_rect(acx + r_ball - 3, acy - 2.6, r_in_out - r_ball + 6, 5.2, SW_THIN, INK))

    # Leaders for Panel A
    b.append(
        d_leader(
            acx + r_in_out + 2,
            acy,
            306.0,
            acy,
            12.0,
            [("PITCH PINS", 9.5, 700)],
        )
    )
    yoke_pt = _polar(acx, acy, r_out_out, 150.0)
    b.append(
        d_leader(
            yoke_pt[0],
            yoke_pt[1],
            120.0,
            126.0,
            -12.0,
            [("OUTER YOKE", 9.0, 700), ("+ INNER RING", 9.0, 400)],
            line_step=13.0,
        )
    )

    # Approximate envelope width with architectural OPEN SLASH ticks (~52-58 mm)
    b.append(d_hdim(acx - r_out_out, acx + r_out_out, 276.0, acy + 24.0, "~52\u201358 mm", 10.0, marker_kind="SLASH"))
    b.append(
        d_text(
            224.0,
            307.0,
            "CROWDS EYELIDS & 63 MM STEREO IPD",
            9.5,
            700,
            "middle",
        )
    )

    # =====================================================================
    # PANEL B: CENTRAL PIVOT + REAR PUSHRODS + MINI SIDE ELEVATION (x = 432..864)
    # =====================================================================
    b.append(d_badge(446, 60, "B", 22, 18, 10.5))
    b.append(d_text(476, 73, "CENTRAL PIVOT + REAR PUSHRODS (EYEMECH)", 10.8, 700, "start"))
    b.append(d_text(446, 92, "Compact front \u00b7 offset YAW (-X) + centered PITCH (+Z)", 9.5, 400, "start", italic=True))

    bcx, bcy = 582.0, 166.0
    br_ball = 32.0
    r_lid = 39.0  # concentric lid envelope (~36 mm total front width)

    # Crosshair axes (X = 0 centerline runs cleanly down to PITCH pushrod)
    b.append(d_line(bcx - 52, bcy, bcx + 52, bcy, SW_HAIR, "centre"))
    b.append(d_line(bcx, bcy - 48, bcx, 248.0, SW_HAIR, "centre"))

    # Concentric dashed lid envelope (front hemisphere around eyeball)
    b.append(
        d_path(
            f"M{bcx - r_lid:.1f},{bcy:.1f} A{r_lid:.1f},{r_lid:.1f} 0 0 1 {bcx + r_lid:.1f},{bcy:.1f}",
            SW_OUTLINE,
            "none",
            dash="hidden",
        )
    )

    # Eyeball sphere + front cornea/iris arc
    b.append(d_circle(bcx, bcy, br_ball, SW_OUTLINE, PAPER))
    b_iris_l = _polar(bcx, bcy, br_ball, 114.0)
    b_iris_r = _polar(bcx, bcy, br_ball, 66.0)
    b.append(
        d_path(
            f"M{b_iris_l[0]:.1f},{b_iris_l[1]:.1f} A{br_ball:.1f},{br_ball:.1f} 0 0 1 {b_iris_r[0]:.1f},{b_iris_r[1]:.1f}",
            4.2,
            "none",
        )
    )

    # Central universal pivot
    b.append(d_circle(bcx, bcy, 6.5, SW_OUTLINE, PAPER))
    b.append(d_circle(bcx, bcy, 2.4, 0, INK, "none"))
    b.append(d_line(bcx - 9, bcy, bcx + 9, bcy, SW_HAIR))
    b.append(d_line(bcx, bcy - 9, bcx, bcy + 9, SW_HAIR))

    # Rear servo keep-out blocks: YAW offset on -X side, PITCH centered on X = 0!
    b.append(d_rect(476.0, 248.0, 62.0, 28.0, SW_OUTLINE, PAPER, dash="hidden"))
    b.append(d_text(507.0, 265.5, "YAW (-X)", 9.5, 700, "middle"))
    b.append(d_rect(552.0, 248.0, 62.0, 28.0, SW_OUTLINE, PAPER, dash="hidden"))
    b.append(d_text(583.0, 265.5, "PITCH", 9.5, 700, "middle"))

    # 1. Offset YAW pushrod (-X side: gives horizontal yaw torque arm)
    yaw_lug = (bcx - 22.0, bcy + 23.0)
    yaw_srv = (507.0, 248.0)
    # 2. Centered PITCH pushrod (runs along X = 0 centerline from +Z upper rear lug)
    pitch_lug = (bcx, bcy + 22.6)   # r * cos(45°) projected onto top-view centerline
    pitch_srv = (bcx, 248.0)

    for (x0, y0), (x1, y1) in ((yaw_lug, yaw_srv), (pitch_lug, pitch_srv)):
        b.append(d_line(x0, y0, x1, y1, 4.4, stroke=INK, cap="round"))
        b.append(d_line(x0, y0, x1, y1, 1.7, stroke=PAPER, cap="round"))
        b.append(d_circle(x0, y0, 3.6, SW_MED, PAPER))
        b.append(d_circle(x0, y0, 1.2, 0, INK, "none"))
        b.append(d_circle(x1, y1, 3.6, SW_MED, PAPER))
        b.append(d_circle(x1, y1, 1.2, 0, INK, "none"))

    b.append(d_text(bcx + 12.0, 226.0, "X = 0", 9.0, 700, "start"))
    b.append(d_text(bcx + 12.0, 238.5, "(+Z LUG)", 9.0, 400, "start"))

    # Leaders for Panel B top view
    b.append(
        d_leader(
            bcx - 6.5,
            bcy + 1.5,
            516.0,
            182.0,
            -12.0,
            [("CENTRAL", 9.0, 700), ("U-JOINT", 9.0, 700)],
            line_step=12.5,
        )
    )
    lid_b_pt = _polar(bcx, bcy, r_lid, 36.0)
    b.append(
        d_leader(
            lid_b_pt[0],
            lid_b_pt[1],
            636.0,
            142.0,
            10.0,
            [("CONCENTRIC", 9.0, 700), ("LID ENV.", 9.0, 400)],
            line_step=12.5,
        )
    )

    # Approximate front width dimension bar (~36 mm) with architectural OPEN SLASH ticks
    b.append(d_hdim(bcx - r_lid, bcx + r_lid, 114.0, bcy - 2.0, "~36 mm", 10.0, marker_kind="SLASH"))

    # --- Mini Side-Elevation Inset showing PITCH pushrod vertical +Z offset ---
    ix, iy, iw, ih = 716.0, 108.0, 138.0, 174.0
    b.append(d_rect(ix, iy, iw, ih, SW_THIN, PAPER))
    b.append(f'<rect x="{ix:.1f}" y="{iy:.1f}" width="{iw:.1f}" height="18.0" fill="{INK}"/>')
    b.append(d_text(ix + iw / 2.0, iy + 12.5, "SIDE ELEV. (+Z PITCH)", 9.0, 700, "middle", fill=PAPER))

    scx, scy = 812.0, 194.0
    sr = 23.0
    # Centerlines (+Z UP, +Y RIGHT)
    b.append(d_line(ix + 12, scy, ix + iw - 10, scy, SW_HAIR, "centre"))
    b.append(d_line(scx, iy + 32, scx, scy + 38, SW_HAIR, "centre"))
    b.append(d_line(scx, scy - sr - 4, scx, iy + 30, SW_THIN, marker_end="ARROW"))
    b.append(d_text(scx + 6.0, iy + 39.0, "+Z", 9.0, 700, "start"))

    # Eyeball circle + front iris (+Y right) + central pivot
    b.append(d_circle(scx, scy, sr, SW_OUTLINE, PAPER))
    s_i0 = _polar(scx, scy, sr, 24.0)
    s_i1 = _polar(scx, scy, sr, -24.0)
    b.append(d_path(f"M{s_i0[0]:.1f},{s_i0[1]:.1f} A{sr:.1f},{sr:.1f} 0 0 1 {s_i1[0]:.1f},{s_i1[1]:.1f}", 3.8, "none"))
    b.append(d_circle(scx, scy, 4.0, SW_MED, PAPER))
    b.append(d_circle(scx, scy, 1.4, 0, INK, "none"))

    # Pitch lug at 45° above rear pole (135°) -> vertical +Z lever arm
    sp_lug = _polar(scx, scy, sr, 135.0)
    # Rear PITCH servo block in side elevation
    b.append(d_rect(ix + 10.0, scy - 24.0, 26.0, 48.0, SW_MED, PAPER, dash="hidden"))
    b.append(d_text(ix + 23.0, scy + 4.0, "SRV", 9.0, 700, "middle"))
    # Horizontal pitch pushrod from servo horn to +Z lug
    sp_srv = (ix + 36.0, sp_lug[1])
    b.append(d_line(sp_srv[0], sp_srv[1], sp_lug[0], sp_lug[1], 4.0, stroke=INK, cap="round"))
    b.append(d_line(sp_srv[0], sp_srv[1], sp_lug[0], sp_lug[1], 1.5, stroke=PAPER, cap="round"))
    b.append(d_circle(sp_srv[0], sp_srv[1], 3.0, SW_THIN, PAPER))
    b.append(d_circle(sp_lug[0], sp_lug[1], 3.2, SW_MED, PAPER))
    b.append(d_circle(sp_lug[0], sp_lug[1], 1.1, 0, INK, "none"))

    # Crisp +Z offset bracket between horizontal axis (scy) and pitch pushrod (sp_lug.y), clear of eyeball
    bx_off = ix + 48.0
    b.append(d_line(bx_off, scy, bx_off, sp_lug[1], SW_THIN, marker_start="TICK", marker_end="TICK"))
    b.append(d_text(bx_off + 4.0, (scy + sp_lug[1]) / 2.0 + 3.0, "+Z", 9.0, 700, "start"))

    # Pitch rotation curved arc arrow in front of eye
    pa0 = _polar(scx, scy, sr + 8.0, 32.0)
    pa1 = _polar(scx, scy, sr + 8.0, -32.0)
    b.append(
        d_path(
            f"M{pa0[0]:.1f},{pa0[1]:.1f} A{sr + 8.0:.1f},{sr + 8.0:.1f} 0 0 1 {pa1[0]:.1f},{pa1[1]:.1f}",
            SW_THIN,
            "none",
            marker_start="ARROW",
            marker_end="ARROW",
        )
    )
    b.append(d_text(ix + iw / 2.0, iy + ih - 24.0, "45\u00b0 LUG DRIVES", 9.0, 700, "middle"))
    b.append(d_text(ix + iw / 2.0, iy + ih - 10.0, "PITCH TORQUE", 9.0, 400, "middle"))

    # Bottom verdict note (aligned with Panel A)
    b.append(
        d_text(
            648.0,
            307.0,
            "~36 MM FRONT WIDTH \u00b7 LIDS CLEAR CLEANLY",
            9.5,
            700,
            "middle",
        )
    )

    return wrap_diagram(
        "gp",
        w,
        h,
        "Nested Cardan Gimbal vs Central Pivot Rear Pushrods",
        "Monochrome top-down blueprint comparing two 2-DOF eyeball architectures: A. Nested Cardan gimbal (~52-58 mm equatorial width crowding lids and 63 mm stereo IPD, uncut top-view rings without section hatch) versus B. Central universal pivot with 1 offset YAW pushrod (-X) and 1 centered PITCH pushrod (X=0) plus a mini side-elevation inset showing the +Z vertical offset driving pitch torque.",
        "\n".join(b),
    )


# ---------------------------------------------------------------------------
# DIAGRAM 3: bench-wiring.svg (880 x 340)
# ---------------------------------------------------------------------------
def _ic_block(
    x: float,
    y: float,
    w: float,
    h: float,
    header: str,
    lines: list[tuple[str, float, int]],
    double_border: bool = False,
    hdr_h: float = 20.0,
    line_step: float = 16.5,
) -> str:
    out = [d_rect(x, y, w, h, SW_OUTLINE, PAPER)]
    if double_border:
        out.append(d_rect(x + 3.0, y + 3.0, w - 6.0, h - 6.0, SW_HAIR, "none"))
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{hdr_h:.1f}" fill="{INK}"/>')
    out.append(d_text(x + w / 2.0, y + hdr_h * 0.72, header, 10.0, 700, "middle", fill=PAPER))
    y_start = y + hdr_h + 18.0
    for i, (txt, sz, wt) in enumerate(lines):
        out.append(d_text(x + w / 2.0, y_start + i * line_step, txt, sz, wt, "middle"))
    return "\n".join(out)


def _earth_symbol(x: float, y: float) -> str:
    """Standard 3-bar electrical GND earth symbol descending from (x, y)."""
    return "\n".join(
        [
            d_line(x, y, x, y + 8.5, SW_MED),
            d_line(x - 10.0, y + 8.5, x + 10.0, y + 8.5, SW_OUTLINE),
            d_line(x - 6.5, y + 13.0, x + 6.5, y + 13.0, SW_MED),
            d_line(x - 3.0, y + 17.5, x + 3.0, y + 17.5, SW_THIN),
        ]
    )


def _servo_bus_lead(x1: float, x2: float, y: float) -> str:
    """Distinct 3-conductor servo bus (PWM / V+ / GND) with triple diagonal conductor slashes."""
    mx = (x1 + x2) / 2.0
    out = [
        d_line(x1, y, x2, y, SW_OUTLINE, marker_end="ARROW"),
        d_line(mx - 8.0, y + 4.5, mx - 2.0, y - 4.5, SW_THIN),
        d_line(mx - 3.0, y + 4.5, mx + 3.0, y - 4.5, SW_THIN),
        d_line(mx + 2.0, y + 4.5, mx + 8.0, y - 4.5, SW_THIN),
    ]
    return "\n".join(out)


def build_bench_wiring() -> str:
    w, h = 880, 340
    b: list[str] = [
        d_frame(
            w,
            h,
            "FIG 03",
            "BENCH POWER & SIGNAL SCHEMATIC \u00b7 4-SERVO SINGLE EYE",
            "5.0 V REG \u00b7 COMMON GND",
        )
    ]

    # --- 1. Host PC ---
    b.append(
        _ic_block(
            26,
            64,
            116,
            78,
            "HOST PC",
            [
                ("MicroPython REPL", 9.5, 400),
                ("2.1 / 2.2", 9.5, 700),
            ],
            line_step=18.0,
        )
    )

    # USB link (Host PC -> Pico / RP2040)
    b.append(d_line(142, 103, 180, 103, SW_MED, marker_end="ARROW"))
    b.append(d_text(161, 95, "USB", 9.5, 700, "middle"))

    # --- 2. Pico / RP2040 MCU with explicit pin labels (GP4 SDA, GP5 SCL, 3V3, GND) ---
    mx, my, mw, mh = 182.0, 58.0, 152.0, 100.0
    b.append(d_rect(mx, my, mw, mh, SW_OUTLINE, PAPER))
    b.append(f'<rect x="{mx:.1f}" y="{my:.1f}" width="{mw:.1f}" height="20.0" fill="{INK}"/>')
    b.append(d_text(mx + mw / 2.0, my + 14.0, "PICO / RP2040", 10.0, 700, "middle", fill=PAPER))
    b.append(d_text(mx + 8.0, my + 40.0, "3.3 V MCU", 9.5, 700, "start"))
    b.append(d_text(mx + 8.0, my + 56.0, "400 kHz I2C", 9.0, 400, "start"))
    b.append(d_text(mx + 8.0, my + 72.0, "USB Logic", 9.0, 400, "start"))

    y_sda = 90.0
    y_scl = 107.0
    y_vcc = 124.0
    y_lgnd = 143.0
    y_oe = 192.0

    # Explicit right-edge MCU pin labels
    b.append(d_text(mx + mw - 5.0, y_sda + 3.2, "GP4 SDA", 9.0, 700, "end"))
    b.append(d_text(mx + mw - 5.0, y_scl + 3.2, "GP5 SCL", 9.0, 700, "end"))
    b.append(d_text(mx + mw - 5.0, y_vcc + 3.2, "3V3", 9.0, 700, "end"))
    b.append(d_text(mx + mw - 5.0, y_lgnd + 3.2, "GND", 9.0, 700, "end"))

    # --- I2C Bus (bidirectional arrows + onboard 10 kOhm pull-ups to 3.3 V) ---
    pca_x = 478.0
    b.append(d_line(mx + mw + 2.0, y_sda, pca_x - 2.0, y_sda, SW_MED, marker_start="ARROW", marker_end="ARROW"))
    b.append(d_line(mx + mw + 2.0, y_scl, pca_x - 2.0, y_scl, SW_MED, marker_start="ARROW", marker_end="ARROW"))
    b.append(d_line(mx + mw, y_vcc, pca_x - 2.0, y_vcc, SW_MED, marker_end="ARROW"))

    # Onboard 10 kOhm pull-ups to 3.3 V (clean IEC resistor symbols tapping from 3V3 rail up to SCL & SDA)
    pu_scl_x = 392.0
    pu_sda_x = 418.0
    # SCL pull-up (3V3 -> IEC resistor -> SCL)
    b.append(d_circle(pu_scl_x, y_vcc, 2.4, 0, INK, "none"))
    b.append(d_circle(pu_scl_x, y_scl, 2.4, 0, INK, "none"))
    b.append(d_line(pu_scl_x, y_vcc, pu_scl_x, y_scl, SW_THIN))
    b.append(d_rect(pu_scl_x - 2.6, (y_scl + y_vcc) / 2.0 - 4.2, 5.2, 8.4, SW_THIN, PAPER))
    # SDA pull-up (3V3 -> hop over SCL -> IEC resistor -> SDA)
    b.append(d_circle(pu_sda_x, y_vcc, 2.4, 0, INK, "none"))
    b.append(d_circle(pu_sda_x, y_sda, 2.4, 0, INK, "none"))
    b.append(d_line(pu_sda_x, y_vcc, pu_sda_x, y_scl + 3.5, SW_THIN))
    b.append(d_path(f"M{pu_sda_x:.1f},{y_scl + 3.5:.1f} A3.5,3.5 0 0 1 {pu_sda_x:.1f},{y_scl - 3.5:.1f}", SW_THIN, "none"))
    b.append(d_line(pu_sda_x, y_scl - 3.5, pu_sda_x, y_sda, SW_THIN))
    b.append(d_rect(pu_sda_x - 2.6, (y_sda + y_scl) / 2.0 - 4.2, 5.2, 8.4, SW_THIN, PAPER))
    b.append(d_text(406.0, 68.0, "ONBOARD 10 k\u03a9 PULL-UPS", 9.0, 700, "middle"))
    b.append(d_text(406.0, 80.5, "(TO 3V3 RAIL)", 9.0, 400, "middle"))

    # --- 3. Bench PSU 5.0 V Regulated >= 4 A (Double-border power block) ---
    b.append(
        _ic_block(
            26,
            200,
            166,
            106,
            "BENCH PSU \u00b7 5.0 V REG",
            [
                ("5.0 V REG \u00b7 \u2265 4 A", 10.0, 700),
                ("5.0 V REG \u00b7 COOLER STALL", 9.0, 400),
                ("NO SERVO PWR OFF USB", 9.0, 700),
            ],
            double_border=True,
            line_step=19.0,
        )
    )

    # --- 4. Power Rail V+ (5.0 V REG) with series 5 A Fuse + SPST Kill Switch + Bulk Cap at PCA9685 ---
    y_vplus = 236.0
    y_gnd = 286.0
    gnd_bus_x = 318.0
    cap_x = 452.0

    # V+ segment 1: PSU out -> 5 A Fuse (x = 208..236) -> SPST Kill Switch (x = 258..292) -> PCA9685 V+
    b.append(d_line(192.0, y_vplus, 208.0, y_vplus, SW_HEAVY))
    # 5 A Fuse symbol (standard IEC rectangular fuse with continuous through-element)
    b.append(d_rect(208.0, y_vplus - 6.0, 28.0, 12.0, SW_OUTLINE, PAPER))
    b.append(d_line(208.0, y_vplus, 236.0, y_vplus, SW_MED))
    b.append(d_text(222.0, y_vplus - 14.0, "5 A FUSE", 9.0, 700, "middle"))
    # Wire between fuse and SPST kill switch
    b.append(d_line(236.0, y_vplus, 258.0, y_vplus, SW_HEAVY))
    # SPST Kill Switch symbol (two terminals + angled knife blade)
    b.append(d_circle(258.0, y_vplus, 3.0, SW_OUTLINE, PAPER))
    b.append(d_circle(292.0, y_vplus, 3.0, SW_OUTLINE, PAPER))
    b.append(d_line(260.5, y_vplus - 1.5, 289.0, y_vplus - 15.0, SW_HEAVY))
    b.append(d_text(275.0, y_vplus - 22.0, "SPST KILL", 9.0, 700, "middle"))
    # V+ main heavy rail from kill switch to PCA9685 V+ terminal
    b.append(d_line(295.0, y_vplus, pca_x - 8.0, y_vplus, SW_HEAVY))
    b.append(f'<polygon points="{pca_x:.1f},{y_vplus:.1f} {pca_x - 10.0:.1f},{y_vplus - 4.2:.1f} {pca_x - 10.0:.1f},{y_vplus + 4.2:.1f}" fill="{INK}"/>')
    b.append(d_text(404.0, y_vplus - 12.0, "V+ (5.0 V REG)", 9.5, 700, "middle"))

    # GND rail (SOLID line from PSU GND to PCA9685 GND)
    b.append(d_line(192.0, y_gnd, pca_x, y_gnd, SW_OUTLINE))

    # Mandatory SOLID COMMON GND wire: Pico GND -> PCA9685 GND, plus vertical drop to PSU GND!
    b.append(d_line(mx + mw, y_lgnd, pca_x, y_lgnd, SW_OUTLINE))
    # Vertical SOLID Common GND tie: exit cleanly outside Pico at x=344, jog below Pico to x=318, hop V+, land on GND rail
    gnd_tap_x = 344.0
    gnd_jog_y = 176.0
    b.append(d_circle(gnd_tap_x, y_lgnd, 3.0, 0, INK, "none"))
    b.append(d_line(gnd_tap_x, y_lgnd, gnd_tap_x, gnd_jog_y, SW_OUTLINE))
    b.append(d_line(gnd_tap_x, gnd_jog_y, gnd_bus_x, gnd_jog_y, SW_OUTLINE))
    b.append(d_line(gnd_bus_x, gnd_jog_y, gnd_bus_x, y_vplus - 6.0, SW_OUTLINE))
    b.append(
        d_path(
            f"M{gnd_bus_x:.1f},{y_vplus - 6.0:.1f} A6,6 0 0 1 {gnd_bus_x:.1f},{y_vplus + 6.0:.1f}",
            SW_OUTLINE,
            "none",
        )
    )
    b.append(d_line(gnd_bus_x, y_vplus + 6.0, gnd_bus_x, y_gnd, SW_OUTLINE))
    b.append(d_circle(gnd_bus_x, y_gnd, 3.6, 0, INK, "none"))
    b.append(_earth_symbol(gnd_bus_x, y_gnd))
    b.append(d_text(gnd_bus_x - 16.0, 303.0, "COMMON GND", 9.5, 700, "end"))

    # Polarized 1000 uF / 16 V Bulk Capacitor RIGHT NEXT TO PCA9685 V+ input!
    b.append(d_circle(cap_x, y_vplus, 3.2, 0, INK, "none"))
    b.append(d_circle(cap_x, y_gnd, 3.2, 0, INK, "none"))
    b.append(d_line(cap_x, y_vplus, cap_x, 254.0, SW_OUTLINE))
    b.append(d_line(cap_x - 11.0, 254.0, cap_x + 11.0, 254.0, SW_HEAVY))
    b.append(d_text(cap_x + 16.0, 252.0, "+", 10.0, 700, "middle"))
    b.append(d_path(f"M{cap_x - 11.0:.1f},266.0 Q{cap_x:.1f},258.5 {cap_x + 11.0:.1f},266.0", SW_OUTLINE, "none"))
    b.append(d_line(cap_x, 262.0, cap_x, y_gnd, SW_OUTLINE))
    b.append(d_text(cap_x - 16.0, 257.0, "1000 \u00b5F / 16 V", 9.0, 700, "end"))
    b.append(d_text(cap_x - 16.0, 270.0, "AT PCA9685 V+ TERM", 9.0, 400, "end"))

    # --- 5. PCA9685 Breakout with explicit pin labels (SDA, SCL, VCC, GND, OE=GND, V+, GND) ---
    px, py, pw, ph = pca_x, 58.0, 158.0, 246.0
    b.append(d_rect(px, py, pw, ph, SW_OUTLINE, PAPER))
    b.append(f'<rect x="{px:.1f}" y="{py:.1f}" width="{pw:.1f}" height="20.0" fill="{INK}"/>')
    b.append(d_text(px + pw / 2.0, py + 14.0, "PCA9685 BREAKOUT", 9.8, 700, "middle", fill=PAPER))
    b.append(d_text(px + pw - 8.0, py + 36.0, "16-ch 12-bit", 9.0, 700, "end"))
    b.append(d_text(px + pw - 8.0, py + 49.0, "50 Hz \u00b7 0x40", 9.0, 400, "end"))

    # Left-edge explicit breakout pin labels
    b.append(d_text(px + 5.0, y_sda + 3.2, "SDA", 9.0, 700, "start"))
    b.append(d_text(px + 5.0, y_scl + 3.2, "SCL", 9.0, 700, "start"))
    b.append(d_text(px + 5.0, y_vcc + 3.2, "VCC", 9.0, 700, "start"))
    b.append(d_text(px + 5.0, y_lgnd + 3.2, "GND", 9.0, 700, "start"))
    # OE pin (onboard pull-down — drawn on top of PCA9685 border, no external jumper required)
    b.append(d_line(px - 8.0, y_oe, px, y_oe, SW_THIN, dash="fine"))
    b.append(d_circle(px, y_oe, 2.4, SW_THIN, PAPER))
    b.append(d_text(px - 12.0, y_oe + 3.2, "OE (ONBOARD PULL-DOWN)", 9.0, 700, "end"))
    b.append(d_text(px + 5.0, y_vplus + 3.2, "V+", 9.5, 700, "start"))
    b.append(d_text(px + 5.0, y_gnd + 3.2, "GND", 9.0, 700, "start"))

    # --- 6. Schematic Key Box (upper-right quadrant, 4 distinct line entries incl. 3-WIRE SERVO BUS) ---
    kx, ky, kw, kh = 692.0, 58.0, 162.0, 86.0
    b.append(d_rect(kx, ky, kw, kh, SW_THIN, PAPER))
    b.append(d_text(kx + 7, ky + 13.5, "LINE KEY", 9.0, 700, "start"))
    b.append(d_line(kx, ky + 18, kx + kw, ky + 18, SW_HAIR))
    # Row 1: 5.0 V power rail
    b.append(d_line(kx + 7, ky + 29, kx + 33, ky + 29, SW_HEAVY))
    b.append(d_text(kx + 39, ky + 32.5, "5.0 V POWER RAIL", 9.0, 400, "start"))
    # Row 2: 3.3 V I2C bidirectional
    b.append(d_line(kx + 9, ky + 45, kx + 31, ky + 45, SW_MED, marker_start="ARROW", marker_end="ARROW"))
    b.append(d_text(kx + 39, ky + 48.5, "3.3 V I2C (BIDIR)", 9.0, 400, "start"))
    # Row 3: Solid common GND
    b.append(d_line(kx + 7, ky + 60, kx + 33, ky + 60, SW_OUTLINE))
    b.append(d_text(kx + 39, ky + 63.5, "COMMON GND (SOLID)", 9.0, 400, "start"))
    # Row 4: Distinct 3-wire servo bus
    b.append(d_line(kx + 7, ky + 75, kx + 33, ky + 75, SW_OUTLINE))
    b.append(d_line(kx + 14, ky + 79, kx + 18, ky + 71, SW_THIN))
    b.append(d_line(kx + 18, ky + 79, kx + 22, ky + 71, SW_THIN))
    b.append(d_line(kx + 22, ky + 79, kx + 26, ky + 71, SW_THIN))
    b.append(d_text(kx + 39, ky + 78.5, "3-WIRE SERVO BUS", 9.0, 400, "start"))

    # --- 7. 4x Channel sub-boxes + 3-Wire Servo Bus + 4x MG90S Servos ---
    channels = [
        ("CH0 \u00b7 YAW", "MG90S \u00b7 Yaw (\u00b135\u00b0)"),
        ("CH1 \u00b7 PITCH", "MG90S \u00b7 Pitch (\u00b120\u00b0)"),
        ("CH2 \u00b7 UP LID", "MG90S \u00b7 Upper Lid"),
        ("CH3 \u00b7 LO LID", "MG90S \u00b7 Lower Lid"),
    ]
    ch_y0 = 162.0
    ch_step = 35.0
    ch_h = 24.0
    ch_x = px + 54.0
    ch_w = pw - 62.0

    b.append(d_text(664.0, 155.0, "3-WIRE", 9.0, 700, "middle"))
    for i, (ch_lbl, servo_lbl) in enumerate(channels):
        cy_top = ch_y0 + i * ch_step
        cy_mid = cy_top + ch_h / 2.0
        b.append(d_rect(ch_x, cy_top, ch_w, ch_h, SW_THIN, PAPER))
        b.append(d_text(ch_x + ch_w / 2.0, cy_mid + 3.2, ch_lbl, 9.0, 700, "middle"))
        # Distinct 3-wire servo bus lead
        b.append(_servo_bus_lead(px + pw, 690.0, cy_mid))
        # Servo block
        b.append(d_rect(692.0, cy_top - 1.0, 162.0, ch_h + 2.0, SW_OUTLINE, PAPER))
        b.append(d_text(773.0, cy_mid + 3.2, servo_lbl, 9.5, 700, "middle"))

    # PCA9685 logic-header V+ safety warning & physical 3-pin servo header order cleanly below boxes
    b.append(
        d_text(
            342.0,
            314.0,
            "DO NOT WIRE LOGIC-HEADER V+ TO PICO 3V3",
            9.0,
            700,
            "start",
        )
    )
    b.append(
        d_text(
            854.0,
            314.0,
            "SERVO HEADER: PWM \u00b7 V+ \u00b7 GND (ORG / RED / BRN)",
            9.0,
            700,
            "end",
        )
    )

    return wrap_diagram(
        "bw",
        w,
        h,
        "Animatronic Eyeball Bench Power and Control Wiring Schematic",
        "Monochrome electrical schematic showing Host PC (MicroPython REPL, 2.1 / 2.2) connected over USB to a Pico/RP2040 (GP4 SDA, GP5 SCL, 3V3, GND), driving a PCA9685 breakout (SDA, SCL, VCC, GND, OE onboard pull-down, V+) over bidirectional I2C with onboard 10 kOhm pull-ups to 3.3 V, while a dedicated 5.0 V regulated >= 4 A bench PSU (cooler stall) feeds V+ through a series 5 A fuse, SPST kill switch, and 1000 uF 16 V bulk capacitor at the PCA9685 V+ terminal over a solid common ground to four MG90S servos (Yaw +-35 deg, Pitch +-20 deg, Upper Lid, Lower Lid) on a 3-wire bus (PWM / V+ / GND: ORG / RED / BRN), with a warning not to wire header V+ to Pico 3V3.",
        "\n".join(b),
    )


def main() -> None:
    import sys

    all_targets = (
        ("concentric-section.svg", build_concentric_section),
        ("gimbal-vs-pushrod.svg", build_gimbal_vs_pushrod),
        ("bench-wiring.svg", build_bench_wiring),
    )
    wanted = set(sys.argv[1:])
    targets = [
        (fname, builder)
        for fname, builder in all_targets
        if not wanted or fname in wanted or fname.removesuffix(".svg") in wanted
    ]
    for fname, builder in targets:
        out = OUT_DIR / fname
        out.write_text(builder(), encoding="utf-8")
        print(f"wrote {out}")


if __name__ == "__main__":
    main()
