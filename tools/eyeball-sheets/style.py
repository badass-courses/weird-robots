"""Monochrome blueprint drawing kit for the eyeball build sheets.

Units are millimetres on US Letter landscape (279.4 x 215.9 mm, default) or
A4 landscape (297.0 x 210.0 mm, companion), so printing at 100% / Actual Size
gives true 1:1 physical dimensions. Black ink on white paper only. Meaning is
carried by line type, never colour:

    OUTLINE  solid 0.5      cut edges, part outlines
    THIN     solid 0.25     dimensions, leaders, table rules
    CENTRE   dash-dot       axes, pivot centre lines
    FOLD     long dash-dot  fold lines (heavier than CENTRE)
    HIDDEN   short dash     hidden edges, ghost positions
    TRACE    dotted         traced paths and output motion
    INPUT    solid black    the link you (or the motor) move; filled arrowheads
    GROUND   45° hatch      fixed parts; dense cross-hatch = glue

Every sheet gets a double border with zone references, a title block, and a
true-scale 100.0 mm check bar strictly inside the printer safe margin.
"""
import math

PAPERS = {
    "letter": {
        "name": "letter",
        "w": 279.4,
        "h": 215.9,
        "frame_outer": 10.0,
        "frame_inner": 13.5,
        "x0": 16.5,
        "y0": 16.5,
        "x1": 279.4 - 16.5,   # 262.9 mm (usable width = 246.4 mm)
        "y1": 183.0,          # safe bottom above title block (183.9..202.4)
        "title_y": 20.8,
        "sub_y": 25.6,
        "hdr_y": 28.0,
        "tb_w": 112.0,
        "tb_h": 18.5,
        "bar_x": 18.0,
        "bar_y": 191.5,
        "page_css": "letter landscape",
        "size_label": "US LETTER (11×8.5 IN)",
        "print_note": "PRINT AT 100% · US LETTER (11×8.5 IN)",
        "desc_size": "US Letter (11×8.5 in) landscape",
        "suffix": "",
    },
    "a4": {
        "name": "a4",
        "w": 297.0,
        "h": 210.0,
        "frame_outer": 8.0,
        "frame_inner": 11.5,
        "x0": 15.0,
        "y0": 15.0,
        "x1": 297.0 - 15.0,   # 282.0 mm (usable width = 267.0 mm)
        "y1": 179.5,          # safe bottom above title block (180.5..198.5)
        "title_y": 19.0,
        "sub_y": 23.8,
        "hdr_y": 26.2,
        "tb_w": 112.0,
        "tb_h": 18.0,
        "bar_x": 16.5,
        "bar_y": 188.0,
        "page_css": "A4 landscape",
        "size_label": "A4 (297×210 MM)",
        "print_note": "PRINT AT 100% · A4 (297×210 MM)",
        "desc_size": "A4 (297×210 mm) landscape",
        "suffix": "-a4",
    },
}

DEFAULT_PAPER = "letter"


def paper_cfg(paper=DEFAULT_PAPER):
    """Return layout metrics dict for 'letter' (default) or 'a4'."""
    key = str(paper).strip().lower()
    if key not in PAPERS:
        raise ValueError(f"Unsupported paper {paper!r}; expected one of {sorted(PAPERS)}")
    return PAPERS[key]


def fmt_mm(v):
    """Format a millimeter value without trailing .0 noise (279.4 -> '279.4', 297.0 -> '297')."""
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    return f"{v:.1f}"


# Default module constants track US Letter Landscape (279.4 x 215.9 mm)
W, H = PAPERS[DEFAULT_PAPER]["w"], PAPERS[DEFAULT_PAPER]["h"]
X0, Y0 = PAPERS[DEFAULT_PAPER]["x0"], PAPERS[DEFAULT_PAPER]["y0"]
X1, Y1 = PAPERS[DEFAULT_PAPER]["x1"], PAPERS[DEFAULT_PAPER]["y1"]

INK = "#000"
PAPER = "#fff"
DARK_INK = "#cdd6f4"
DARK_PAPER = "#1e1e2e"
FONT = "'JetBrains Mono', 'DejaVu Sans Mono', ui-monospace, monospace"


def adaptive_style(page_css=None):
    """Light/dark CSS for browser display; print & plotters stay pure #000/#fff.

    When `page_css` is provided (e.g. 'letter landscape' or 'A4 landscape'),
    emits `@page{size:<page_css>;margin:0;}` for exact 1:1 browser printing.
    """
    page_rule = f"@page{{size:{page_css};margin:0;}}" if page_css else ""
    return (
        "<style>"
        f"{page_rule}"
        f"@media screen and (prefers-color-scheme: dark){{"
        f"svg{{color-scheme:dark;}}"
        f'[fill="#fff"],[fill="#ffffff"],[fill="#FFF"],[fill="#FFFFFF"],[fill="white"]{{fill:{DARK_PAPER};}}'
        f'[stroke="#fff"],[stroke="#ffffff"],[stroke="#FFF"],[stroke="#FFFFFF"],[stroke="white"]{{stroke:{DARK_PAPER};}}'
        f'[fill="#000"],[fill="#000000"],[fill="black"]{{fill:{DARK_INK};}}'
        f'[stroke="#000"],[stroke="#000000"],[stroke="black"]{{stroke:{DARK_INK};}}'
        f"text:not([fill]){{fill:{DARK_INK};}}"
        "}"
        "@media print{"
        "svg{color-scheme:light;}"
        '[fill="#fff"],[fill="#ffffff"],[fill="#FFF"],[fill="#FFFFFF"],[fill="white"]{fill:#fff;}'
        '[stroke="#fff"],[stroke="#ffffff"],[stroke="#FFF"],[stroke="#FFFFFF"],[stroke="white"]{stroke:#fff;}'
        '[fill="#000"],[fill="#000000"],[fill="black"]{fill:#000;}'
        '[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#000;}'
        "text:not([fill]){fill:#000;}"
        "}"
        "</style>"
    )


OUTLINE, THIN, HAIR = 0.5, 0.25, 0.18
DASH = {
    "centre": "6 1.2 1 1.2",
    "fold": "4 1.2 1.2 1.2",
    "hidden": "1.6 1",
    "trace": "0.01 1.1",
}


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def text(x, y, s, size=3.0, weight=400, anchor="start", italic=False, fill=INK):
    style = ' font-style="italic"' if italic else ""
    return (f'<text x="{x:.2f}" y="{y:.2f}" font-family="{FONT}" font-size="{size}" '
            f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{style}>{esc(s)}</text>')


def label(x, y, s, size=2.7, weight=700, anchor="start"):
    """Uppercase technical lettering."""
    return text(x, y, str(s).upper(), size, weight, anchor)


def heading(x, y, n, s):
    """Section heading with a boxed step number: [1] CUT."""
    return (f'<rect x="{x:.2f}" y="{y-4.2:.2f}" width="6" height="5.4" fill="{INK}"/>'
            + text(x + 3, y, n, 3.6, 700, "middle", fill=PAPER)
            + label(x + 8.5, y, s, 3.6, 700))


def line(x1, y1, x2, y2, w=OUTLINE, dash=None, cap="butt", stroke=INK):
    d = f' stroke-dasharray="{DASH.get(dash, dash)}"' if dash else ""
    lc = ' stroke-linecap="round"' if dash == "trace" or cap == "round" else ""
    return f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="{stroke}" stroke-width="{w}"{d}{lc}/>'


def path(d, w=OUTLINE, fill="none", dash=None, extra=""):
    da = f' stroke-dasharray="{DASH.get(dash, dash)}"' if dash else ""
    lc = ' stroke-linecap="round"' if dash == "trace" else ""
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{w}"{da}{lc} {extra}/>'


def rect(x, y, w, h, sw=OUTLINE, fill=PAPER, dash=None):
    da = f' stroke-dasharray="{DASH.get(dash, dash)}"' if dash else ""
    return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="{fill}" stroke="{INK}" stroke-width="{sw}"{da}/>'


def circle(cx, cy, r, sw=OUTLINE, fill=PAPER, dash=None):
    da = f' stroke-dasharray="{DASH.get(dash, dash)}"' if dash else ""
    return f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="{fill}" stroke="{INK}" stroke-width="{sw}"{da}/>'


def hole(x, y, d=4):
    """Punch hole with a centre cross."""
    r = d / 2
    return circle(x, y, r, 0.4) + path(f"M{x-r-1.2:.2f},{y:.2f} H{x+r+1.2:.2f} M{x:.2f},{y-r-1.2:.2f} V{y+r+1.2:.2f}", HAIR)


def pin(x, y, r=1.3):
    """Pin joint in an assembled view."""
    return circle(x, y, r, 0.45) + circle(x, y, 0.35, 0, INK)


def ground(x, y, w, h=3.5):
    """Fixed base: outline plus 45° hatch."""
    return rect(x, y, w, h, 0.4, "HATCH")


def glue(x, y, w, h):
    return rect(x, y, w, h, 0.35, "XHATCH")


def arrow(x1, y1, x2, y2, w=0.45, both=False):
    s = ' marker-start="ARROW"' if both else ""
    return f'<path d="M{x1:.2f},{y1:.2f} L{x2:.2f},{y2:.2f}" stroke="{INK}" stroke-width="{w}" fill="none" marker-end="ARROW"{s}/>'


def arc_arrow(cx, cy, r, a0, a1, w=0.45, both=False):
    """Arc arrow around (cx, cy), angles in degrees, counter-clockwise positive (math convention)."""
    p0 = (cx + r * math.cos(math.radians(a0)), cy - r * math.sin(math.radians(a0)))
    p1 = (cx + r * math.cos(math.radians(a1)), cy - r * math.sin(math.radians(a1)))
    sweep = 0 if a1 > a0 else 1
    large = 1 if abs(a1 - a0) > 180 else 0
    s = ' marker-start="ARROW"' if both else ""
    return (f'<path d="M{p0[0]:.2f},{p0[1]:.2f} A{r},{r} 0 {large} {sweep} {p1[0]:.2f},{p1[1]:.2f}" '
            f'stroke="{INK}" stroke-width="{w}" fill="none" marker-end="ARROW"{s}/>')


def link(p, q, width=5, moving=False):
    """Card strip drawn between two pivots. moving=True paints it solid black (the input)."""
    x1, y1 = p
    x2, y2 = q
    out = [line(x1, y1, x2, y2, width + 0.9, cap="round")]
    if not moving:
        out.append(line(x1, y1, x2, y2, width, cap="round", stroke=PAPER))
    return "\n".join(out)


def dim(x1, y1, x2, y2, value, off=6, size=2.4):
    """Aligned dimension between two points, offset perpendicular by `off` (positive = left of p1->p2)."""
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    a = (x1 + nx * off, y1 + ny * off)
    b = (x2 + nx * off, y2 + ny * off)
    ext = 1.5 if off >= 0 else -1.5
    out = [line(x1 + nx * 1, y1 + ny * 1, a[0] + nx * ext, a[1] + ny * ext, HAIR) if off else "",
           line(x2 + nx * 1, y2 + ny * 1, b[0] + nx * ext, b[1] + ny * ext, HAIR) if off else "",
           f'<path d="M{a[0]:.2f},{a[1]:.2f} L{b[0]:.2f},{b[1]:.2f}" stroke="{INK}" stroke-width="{HAIR}" marker-start="TICK" marker-end="TICK"/>']
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ang = math.degrees(math.atan2(dy, dx))
    if ang > 90 or ang < -90:
        ang += 180
    out.append(f'<g transform="translate({mx + nx * 1.4:.2f},{my + ny * 1.4:.2f}) rotate({ang:.2f})">'
               f'<rect x="{-len(str(value)) * size * 0.32:.2f}" y="{-size * 0.85:.2f}" width="{len(str(value)) * size * 0.64:.2f}" height="{size * 1.1:.2f}" fill="{PAPER}"/>'
               + text(0, 0, value, size, 400, "middle") + "</g>")
    return "\n".join(o for o in out if o)


def leader(tx, ty, lx, ly, s, size=2.5, weight=400, anchor=None):
    """Leader line from target (tx, ty) with a dot, elbow, then text at (lx, ly)."""
    anchor = anchor or ("start" if lx >= tx else "end")
    shelf = 3 if anchor == "start" else -3
    return (circle(tx, ty, 0.45, 0, INK)
            + path(f"M{tx:.2f},{ty:.2f} L{lx:.2f},{ly:.2f} H{lx + shelf:.2f}", HAIR)
            + text(lx + shelf + (0.8 if anchor == "start" else -0.8), ly + size * 0.35, s, size, weight, anchor))


def balloon(x, y, n, r=2.6):
    return circle(x, y, r, 0.35) + text(x, y + 1.0, n, 2.8, 700, "middle")


def legend(x, y, rows, w=64, row_step=5.4):
    """Line-type legend. rows: (kind, text) with kind in cut/fold/centre/hidden/trace/input/ground/glue/hole/pin/move."""
    out = [rect(x, y, w, 5.6 + len(rows) * row_step, 0.35), label(x + 2.5, y + 4.0, "Key", 2.45)]
    for i, (k, s) in enumerate(rows):
        yy = y + 9.2 + i * row_step
        a, b = x + 3, x + 15
        if k == "cut":
            out.append(line(a, yy - 0.9, b, yy - 0.9, OUTLINE))
        elif k in ("fold", "centre", "hidden", "trace"):
            out.append(line(a, yy - 0.9, b, yy - 0.9, 0.45 if k != "centre" else THIN, k))
        elif k == "input":
            out.append(line(a, yy - 0.9, b, yy - 0.9, 3, cap="round"))
        elif k == "ground":
            out.append(ground(a, yy - 2.6, b - a, 3.2))
        elif k == "glue":
            out.append(glue(a, yy - 2.6, b - a, 3.2))
        elif k == "hole":
            out.append(hole((a + b) / 2, yy - 0.9, 3))
        elif k == "pin":
            out.append(pin((a + b) / 2, yy - 0.9))
        elif k == "move":
            out.append(arrow(a, yy - 0.9, b, yy - 0.9))
        out.append(text(x + 17.8, yy, s, 2.35))
    return "\n".join(out)


def scale_bar(x=None, y=None, paper=DEFAULT_PAPER):
    p = paper_cfg(paper)
    x = p["bar_x"] if x is None else x
    y = p["bar_y"] if y is None else y
    parts = [rect(x + i * 10, y, 10, 2.6, 0.3, INK if i % 2 == 0 else PAPER) for i in range(10)]
    for mm in range(0, 101, 20):
        tx = x + mm
        parts.append(line(tx, y - 0.9, tx, y, HAIR))
        parts.append(text(tx, y - 1.6, str(mm), 2.2, 400, "middle"))
    parts.append(text(x + 102.5, y + 2.1, "mm", 2.2, 400, "start"))
    parts.append(text(x, y + 7.2, "100 mm CHECK BAR · measure after printing", 2.2))
    return "\n".join(parts)


def frame(title, sheet_no=None, sheet_of=4, scale="1:1", paper=DEFAULT_PAPER, sheet_label=None):
    """Double border, zone letters/numbers, and a title block across the bottom right."""
    p = paper_cfg(paper)
    w, h = p["w"], p["h"]
    fo, fi = p["frame_outer"], p["frame_inner"]
    band = fi - fo
    out = [
        rect(fo, fo, w - 2 * fo, h - 2 * fo, 0.25, "none"),
        rect(fi, fi, w - 2 * fi, h - 2 * fi, 0.7, "none"),
    ]
    cols, rows = 6, 4
    top_ty = fo + band * 0.5 + 0.72
    bot_ty = h - fi + band * 0.5 + 0.72
    for i in range(cols):
        cx = fi + (w - 2 * fi) * (i + 0.5) / cols
        out += [text(cx, top_ty, str(i + 1), 2.2, 400, "middle"), text(cx, bot_ty, str(i + 1), 2.2, 400, "middle")]
        if i:
            xx = fi + (w - 2 * fi) * i / cols
            out += [line(xx, fo, xx, fi, HAIR), line(xx, h - fi, xx, h - fo, HAIR)]
    left_tx = fo + band * 0.5
    right_tx = w - fo - band * 0.5
    for j in range(rows):
        cy = fi + (h - 2 * fi) * (j + 0.5) / rows + 0.72
        out += [text(left_tx, cy, "ABCD"[j], 2.2, 400, "middle"), text(right_tx, cy, "ABCD"[j], 2.2, 400, "middle")]
        if j:
            yy = fi + (h - 2 * fi) * j / rows
            out += [line(fo, yy, fi, yy, HAIR), line(w - fi, yy, w - fo, yy, HAIR)]
    # Title block flush bottom-right of inner border
    bw, bh = p["tb_w"], p["tb_h"]
    bx, by = w - fi - bw, h - fi - bh
    mid_y = by + bh * 0.5
    out.append(rect(bx, by, bw, bh, 0.5))
    out.append(line(bx, mid_y, bx + bw, mid_y, THIN))
    for xx in (bx + 56, bx + 72):
        out.append(line(xx, mid_y, xx, by + bh, THIN))
    out.append(text(bx + 2, by + 3.0, "TITLE", 2.2))
    out.append(label(bx + 2, by + 7.6, title, 3.0))
    out.append(text(bx + 2, mid_y + 3.0, "PROJECT", 2.2))
    out.append(label(bx + 2, mid_y + 7.5, "weirdrobots.com · animatronic eyeball", 2.35, 400))
    out.append(text(bx + 58, mid_y + 3.0, "SCALE", 2.2))
    out.append(label(bx + 58, mid_y + 7.5, scale, 2.55))
    out.append(text(bx + 74, mid_y + 3.0, "SHEET", 2.2))
    s_txt = sheet_label if sheet_label is not None else f"{sheet_no} / {sheet_of}"
    out.append(label(bx + 74, mid_y + 7.5, s_txt, 2.35 if len(s_txt) > 10 else 2.55))
    out.append(text(bx + bw - 2, by + 3.0, p["print_note"], 2.2, 400, "end"))
    return "\n".join(out)


def defs(sid):
    return f'''<defs>
<pattern id="{sid}-hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="{INK}" stroke-width="0.25"/></pattern>
<pattern id="{sid}-xhatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 V1.6 M0,0 H1.6" stroke="{INK}" stroke-width="0.22"/></pattern>
<pattern id="{sid}-grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5,0 H0 V5" fill="none" stroke="{INK}" stroke-width="0.08"/></pattern>
<marker id="{sid}-arrow" viewBox="0 0 8 6" refX="7.5" refY="3" markerWidth="5" markerHeight="3.8" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="{INK}"/></marker>
<marker id="{sid}-tick" viewBox="0 0 8 6" refX="7.5" refY="3" markerWidth="12" markerHeight="9" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0.8 L8,3 L0,5.2 Z" fill="{INK}"/></marker>
</defs>'''


def sheet(sid, title, subtitle, body, desc, sheet_no=None, sheet_of=4, scale="1:1", check_bar=True, paper=DEFAULT_PAPER, sheet_label=None):
    p = paper_cfg(paper)
    w_s, h_s = fmt_mm(p["w"]), fmt_mm(p["h"])
    body = (body.replace('"ARROW"', f'"url(#{sid}-arrow)"').replace('"TICK"', f'"url(#{sid}-tick)"')
            .replace('"HATCH"', f'"url(#{sid}-hatch)"').replace('"XHATCH"', f'"url(#{sid}-xhatch)"')
            .replace('"GRID"', f'"url(#{sid}-grid)"'))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w_s} {h_s}" width="{w_s}mm" height="{h_s}mm" role="img" aria-labelledby="{sid}-t {sid}-d">
<title id="{sid}-t">{esc(title)}</title>
<desc id="{sid}-d">{esc(desc)}</desc>
{adaptive_style(page_css=p["page_css"])}
{defs(sid)}
<rect width="{w_s}" height="{h_s}" fill="{PAPER}"/>
{frame(title, sheet_no, sheet_of, scale, paper=paper, sheet_label=sheet_label)}
{label(p["x0"], p["title_y"], title, 5.0)}
{text(p["x0"], p["sub_y"], subtitle, 2.7, 400, italic=True)}
{line(p["x0"], p["hdr_y"], p["x1"], p["hdr_y"], THIN)}
{body}
{scale_bar(paper=paper) if check_bar else ""}
</svg>
'''


def circle_intersect(p0, r0, p1, r1, upper=True):
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    d = math.hypot(dx, dy)
    a = (r0 * r0 - r1 * r1 + d * d) / (2 * d)
    h = math.sqrt(max(r0 * r0 - a * a, 0))
    mx, my = p0[0] + a * dx / d, p0[1] + a * dy / d
    s = -1 if upper else 1
    return (mx + s * h * dy / d, my - s * h * dx / d)
