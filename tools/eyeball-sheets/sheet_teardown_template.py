"""Sheet 4 / 4: Teardown schematic template (monochrome blueprint, US Letter & A4 landscape 1:1).

Run directly to generate teardown-template.svg (US Letter) and teardown-template-a4.svg (A4)
in apps/web/public/eyeball/.
"""
from pathlib import Path
from style import *

OUT_DIR = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"


def _meta_strip(x, y, h, cols):
    """Top-right fill-in metadata strip matching the engineering title block."""
    total_w = sum(w for _, w in cols)
    out = [rect(x, y, total_w, h, 0.45, PAPER)]
    cx = x
    for i, (title, w) in enumerate(cols):
        if i:
            out.append(line(cx, y, cx, y + h, THIN))
        out.append(label(cx + 2.0, y + 3.1, title, 2.2, 700))
        cx += w
    return "\n".join(out)


def _checkbox(x, y, s, size=2.35):
    """Square check box with label to its right."""
    box = 2.35
    return (rect(x, y - box + 0.3, box, box, 0.35, PAPER)
            + text(x + box + 1.1, y, s, size, 400))


def _slider_symbol(a, b, y):
    """Kinematic slider / cam joint symbol (block sliding on a rail)."""
    mid = (a + b) / 2
    return (line(a, y, b, y, 0.4)
            + rect(mid - 3.0, y - 1.6, 6.0, 3.2, 0.45, PAPER))


def _symbol_legend(x, y, w, h, rows, hdr_h=6.7, hdr_baseline_off=4.2):
    """Kinematic symbol key styled to match style.py's legend()."""
    out = [
        rect(x, y, w, h, OUTLINE, PAPER),
        line(x, y + hdr_h, x + w, y + hdr_h, 0.4),
        label(x + 2.2, y + hdr_baseline_off, "Key · kinematic symbols", 2.3, 700),
    ]
    body_h = h - hdr_h
    step = body_h / len(rows)
    a, b = x + 2.6, x + 13.8
    for i, (kind, desc) in enumerate(rows):
        cy = y + hdr_h + (i + 0.5) * step
        ty = cy + 0.85
        if kind == "ground":
            out.append(ground(a, cy - 1.6, b - a, 3.2))
        elif kind == "pin":
            out.append(pin((a + b) / 2, cy, 1.4))
        elif kind == "slider":
            out.append(_slider_symbol(a, b, cy))
        elif kind == "link":
            out.append(link((a + 1.2, cy), (b - 1.2, cy), width=1.6, moving=False))
        elif kind == "move":
            out.append(arrow(a, cy, b, cy, 0.5))
        elif kind == "trace":
            out.append(line(a, cy, b, cy, 0.55, "trace"))
        out.append(text(x + 16.2, ty, desc, 2.35, 400))
    return "\n".join(out)


def build(paper=DEFAULT_PAPER) -> str:
    p = paper_cfg(paper)
    x0, x1 = p["x0"], p["x1"]
    dy = p["hdr_y"] - 28.0
    is_a4 = p["name"] == "a4"

    b = []

    # --- Top-right metadata strip (inside header band, clear of subtitle) ---
    meta_cols = [("Subsystem", 52), ("Source / version", 44), ("Date · build #", 38)] if is_a4 else [
        ("Subsystem", 44), ("Source / version", 40), ("Date · build #", 36)
    ]
    meta_w = sum(w for _, w in meta_cols)
    meta_y = p["frame_inner"] + 1.8
    meta_h = p["hdr_y"] - meta_y - 1.8
    b.append(_meta_strip(x1 - meta_w, meta_y, meta_h, meta_cols))

    # =========================================================================
    # BAND 1: [1] MOTION MAP (left) | [2] DOF + [3] PART LEDGER (right)
    # =========================================================================

    # --- [1] MOTION MAP (true-scale 5.0 mm dot grid: 135x85 on Letter, 150x85 on A4) ---
    mx = x0
    my = 37.0 + dy
    mw = 150 if is_a4 else 135
    mh = 85
    b.append(heading(mx, 34.5 + dy, 1, "MOTION MAP"))
    b.append(text(mx + mw, 34.5 + dy, "side or top view · mark ground, links, pivots, input, output",
                  2.4 if is_a4 else 2.25, 400, "end"))
    b.append(rect(mx, my, mw, mh, OUTLINE, PAPER))

    # 5.0 mm true-scale dot grid (edges also lie on the 5.0 mm lattice)
    dots = []
    for gx in range(5, mw, 5):
        for gy in range(5, mh, 5):
            dots.append(f'<circle cx="{mx + gx:.2f}" cy="{my + gy:.2f}" r="0.20" fill="{INK}"/>')
    b.append("\n".join(dots))

    # Subtle 10.0 mm edge ticks inside the motion-map frame
    ticks = []
    for dx in range(10, mw, 10):
        ticks.append(line(mx + dx, my, mx + dx, my + 1.3, HAIR))
        ticks.append(line(mx + dx, my + mh - 1.3, mx + dx, my + mh, HAIR))
    for dy_t in range(10, mh, 10):
        ticks.append(line(mx, my + dy_t, mx + 1.3, my + dy_t, HAIR))
        ticks.append(line(mx + mw - 1.3, my + dy_t, mx + mw, my + dy_t, HAIR))
    b.append("\n".join(ticks))

    # True-scale 30 mm reference dimension + view checkboxes below motion map
    foot_y = my + mh + 4.9
    b.append(dim(mx, my + mh, mx + 30, my + mh, "30 mm", off=3.4, size=2.25))
    b.append(text(mx + 33.5, foot_y, "5 mm grid (1:1) · 10 mm ticks", 2.3))
    b.append(text(mx + mw - 47.0, foot_y, "VIEW:", 2.3, 700))
    b.append(_checkbox(mx + mw - 37.5, foot_y, "side", 2.3))
    b.append(_checkbox(mx + mw - 24.0, foot_y, "top", 2.3))
    b.append(_checkbox(mx + mw - 11.5, foot_y, "front", 2.3))

    # --- [2] DEGREES OF FREEDOM ---
    rx = mx + mw + 5.5
    rw = x1 - rx
    b.append(heading(rx, 34.5 + dy, 2, "DEGREES OF FREEDOM"))
    b.append(text(rx + rw, 34.5 + dy, "planar", 2.5, 400, "end"))
    b.append(rect(rx, my, rw, 35, OUTLINE, PAPER))

    # Row 1: links n & pin joints j1
    b.append(text(rx + 2.8, my + 5.4, "links n (incl. ground) =", 2.4))
    b.append(line(rx + 39.5, my + 5.8, rx + 53.5, my + 5.8, THIN))
    b.append(text(rx + 56.0, my + 5.4, "pin joints j1 =", 2.4))
    b.append(line(rx + 79.8, my + 5.8, rx + rw - 2.8, my + 5.8, THIN))

    # Row 2: slides/cam j2
    b.append(text(rx + 2.8, my + 11.6, "slides / cam j2 =", 2.4))
    b.append(line(rx + 29.0, my + 12.0, rx + 53.5, my + 12.0, THIN))
    b.append(text(rx + 56.0, my + 11.6, "(higher pairs)", 2.3, 400, italic=True))

    # Row 3: Grübler–Kutzbach equation + answer box
    b.append(text(rx + 2.8, my + 18.9, "M = 3(n \u2212 1) \u2212 2\u00b7j1 \u2212 j2 =", 2.85, 700))
    b.append(rect(rx + 51.0, my + 14.6, 19.0, 5.8, 0.45, PAPER))
    b.append(text(rx + 73.0, my + 18.6, "DOF", 2.4, 700))

    # Divider + reflection question + answer line
    b.append(line(rx + 2.5, my + 22.4, rx + rw - 2.5, my + 22.4, HAIR))
    b.append(text(rx + 2.8, my + 26.6, "Does M match the number of motors? If not, why?", 2.45))
    b.append(line(rx + 2.8, my + 32.6, rx + rw - 2.8, my + 32.6, THIN))

    # --- [3] PART LEDGER ---
    ly = my + 45.5
    lh = 43.5
    hdr_h = 6.0
    b.append(heading(rx, ly - 2.5, 3, "PART LEDGER"))
    b.append(text(rx + rw, ly - 2.5, "allows · blocks · carries", 2.45, 400, "end"))
    b.append(rect(rx, ly, rw, lh, OUTLINE, PAPER))
    b.append(line(rx, ly + hdr_h, rx + rw, ly + hdr_h, 0.4))

    pcols = [0.0, rw * 0.26, rw * 0.51, rw * 0.76]
    pheads = ["part", "allows", "blocks", "load"]
    for i, (cx_off, title) in enumerate(zip(pcols, pheads)):
        if i:
            b.append(line(rx + cx_off, ly, rx + cx_off, ly + lh, THIN))
        b.append(label(rx + cx_off + 2.2, ly + 4.1, title, 2.4, 700))

    prows = 6
    prow_h = (lh - hdr_h) / prows
    for i in range(1, prows):
        yy = ly + hdr_h + i * prow_h
        b.append(line(rx, yy, rx + rw, yy, HAIR))

    # =========================================================================
    # BAND 2: [4] MEASURE | [5] CHANGE ONE THING | KEY · KINEMATIC SYMBOLS
    # =========================================================================
    by = 136.5 + dy
    bh = 42.0

    # --- [4] MEASURE ---
    mw4 = 142.0 if is_a4 else 128.0
    b.append(heading(x0, by - 2.5, 4, "MEASURE"))
    b.append(text(x0 + mw4, by - 2.5, "guess first, then measure", 2.45, 400, "end"))
    b.append(rect(x0, by, mw4, bh, OUTLINE, PAPER))
    b.append(line(x0, by + hdr_h, x0 + mw4, by + hdr_h, 0.4))

    mcols = [0.0, mw4 * 0.35, mw4 * 0.58, mw4 * 0.81]
    mheads = ["quantity", "guess", "measured", "units"]
    for i, (cx_off, title) in enumerate(zip(mcols, mheads)):
        if i:
            b.append(line(x0 + cx_off, by, x0 + cx_off, by + bh, THIN))
        b.append(label(x0 + cx_off + 2.2, by + 4.1, title, 2.4, 700))

    mrows = ["input range", "output range", "ratio out/in", "backlash", "clearance (min)", "blink time"]
    mrow_h = (bh - hdr_h) / len(mrows)
    for i, rlabel in enumerate(mrows):
        ry_row = by + hdr_h + i * mrow_h
        if i:
            b.append(line(x0, ry_row, x0 + mw4, ry_row, HAIR))
        b.append(text(x0 + 2.2, ry_row + mrow_h * 0.67, rlabel, 2.5))

    # --- [5] CHANGE ONE THING ---
    cx5 = x0 + mw4 + 4.5
    cw5 = 59.5 if is_a4 else 54.4
    b.append(heading(cx5, by - 2.5, 5, "CHANGE ONE THING"))
    b.append(rect(cx5, by, cw5, bh, OUTLINE, PAPER))
    prompts = ["changed:", "expected:", "happened:"]
    ch_row_h = bh / len(prompts)
    for i, prompt in enumerate(prompts):
        py = by + i * ch_row_h
        if i:
            b.append(line(cx5, py, cx5 + cw5, py, THIN))
        b.append(label(cx5 + 2.2, py + 3.8, prompt, 2.4, 700))

    # --- KEY · KINEMATIC SYMBOLS ---
    kx = cx5 + cw5 + 4.5
    kw = x1 - kx
    ky = by - 6.7
    kh = (by + bh) - ky
    b.append(_symbol_legend(kx, ky, kw, kh, [
        ("ground", "ground (fixed)"),
        ("pin", "pin joint (j1)"),
        ("slider", "slider / cam (j2)"),
        ("link", "rigid link"),
        ("move", "input (motor/hand)"),
        ("trace", "output / load path"),
    ], hdr_h=by - ky, hdr_baseline_off=(by - 2.5) - ky))

    return sheet(
        "tp",
        "Teardown schematic template",
        "One sheet per subsystem: map it, count it, explain it, measure it, change it",
        "\n".join(b),
        (f"Blank monochrome {p['desc_size']} blueprint worksheet with a true-scale 5 mm dot-grid "
         "motion map, planar degrees-of-freedom calculation, part ledger, guess-then-measure table, "
         "change-one-thing log and kinematic symbol key."),
        sheet_label="TEARDOWN SHEET",
        scale="1:1",
        check_bar=True,
        paper=paper,
    )


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for paper in ("letter", "a4"):
        suffix = paper_cfg(paper)["suffix"]
        out = OUT_DIR / f"teardown-template{suffix}.svg"
        out.write_text(build(paper=paper))
        print(f"wrote {out}")
