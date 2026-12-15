#!/usr/bin/env python3
"""Mathematical kinematic & SVG print/monochrome validation gate for cardboard eyeball sheets.

Invocable directly:
    python3 validate_cardboard.py
    python3 validate_cardboard.py --json
    python3 validate_cardboard.py --include-legacy

Two validation layers:
  Layer A: Physical & kinematic proofs for Lesson 0 (4-bar), Lesson 1 (hand-eye),
           and Lesson 2 (blink-lid), extracted live from the active blueprint
           scripts sheet_cardboard_*.py (and optionally legacy gen.py via
           --include-legacy).
  Layer B: SVG print, 1:1 US Letter (279.4×215.9 mm) & A4 (297×210 mm) landscape scale,
           pure monochrome (#000/#fff, opacity=1), font-size (>= 2.2 mm), printable frame
           bounds, text-to-text overlap, 100.0 mm calibration scale bar, @page print CSS,
           and paper-size label lint gate on ../../apps/web/public/eyeball/*.svg.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
SVG_DIR = HERE.parents[1] / "apps/web/public/eyeball"
SHEET_NAMES = (
    "cardboard-four-bar",
    "rocker-mat",
    "cardboard-hand-eye",
    "cardboard-blink-lid",
    "teardown-template",
)
DIAGRAM_SPECS = (
    ("brow", 420, 314),
    ("eye-stack", 420, 380),
    ("lid-frame", 420, 353),
    ("one-servo", 420, 512),
    ("four-links", 420, 401),
    ("concentric-section", 880.0, 440.0),
    ("gimbal-vs-pushrod", 880.0, 340.0),
    ("bench-wiring", 880.0, 340.0),
)

LETTER_W_MM = 279.4
LETTER_H_MM = 215.9
A4_W_MM = 297.0
A4_H_MM = 210.0
FRAME_MARGIN_MM = 10.0
MIN_FONT_MM = 2.2
MIN_DIAGRAM_FONT_PX = 9.0
TARGET_SCALE_BAR_MM = 100.0

PAPER_SPECS: dict[str, dict[str, Any]] = {
    "letter": {
        "label": "US Letter landscape",
        "w": LETTER_W_MM,
        "h": LETTER_H_MM,
        "w_attr": "279.4mm",
        "h_attr": "215.9mm",
        "margin": 10.0,
        "page_css": "letter landscape",
        "forbidden_size_re": r"\bA4\b",
        "forbidden_size_label": "A4",
        "required_size_token": "US LETTER",
        "suffix": "",
    },
    "a4": {
        "label": "A4 landscape",
        "w": A4_W_MM,
        "h": A4_H_MM,
        "w_attr": "297mm",
        "h_attr": "210mm",
        "margin": 8.0,
        "page_css": "A4 landscape",
        "forbidden_size_re": r"US\s+LETTER",
        "forbidden_size_label": "US LETTER",
        "required_size_token": "A4",
        "suffix": "-a4",
    },
}


# ---------------------------------------------------------------------------
# Result container
# ---------------------------------------------------------------------------
@dataclass
class CheckItem:
    name: str
    status: str  # "PASS", "WARN", "FAIL"
    detail: str


@dataclass
class SectionResult:
    title: str
    metrics: dict[str, Any] = field(default_factory=dict)
    checks: list[CheckItem] = field(default_factory=list)

    def add(self, name: str, status: str, detail: str) -> None:
        self.checks.append(CheckItem(name, status, detail))

    @property
    def passed(self) -> bool:
        return all(c.status != "FAIL" for c in self.checks)


# ---------------------------------------------------------------------------
# Geometry & kinematics helpers
# ---------------------------------------------------------------------------
def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def circle_intersections(
    p0: tuple[float, float], r0: float, p1: tuple[float, float], r1: float
) -> list[tuple[float, float]]:
    """Return 0, 1, or 2 intersection points of circles (p0, r0) and (p1, r1)."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    d = math.hypot(dx, dy)
    if d < 1e-12:
        return []
    if d > r0 + r1 + 1e-9 or d < abs(r0 - r1) - 1e-9:
        return []
    a = (r0 * r0 - r1 * r1 + d * d) / (2.0 * d)
    h2 = max(r0 * r0 - a * a, 0.0)
    h = math.sqrt(h2)
    mx = p0[0] + a * dx / d
    my = p0[1] + a * dy / d
    rx = -dy * (h / d)
    ry = dx * (h / d)
    if h < 1e-12:
        return [(mx, my)]
    return [(mx + rx, my + ry), (mx - rx, my - ry)]


def point_to_segment_distance(
    p: tuple[float, float], a: tuple[float, float], b: tuple[float, float]
) -> float:
    """Minimum Euclidean distance from point p to closed line segment a-b."""
    vx, vy = b[0] - a[0], b[1] - a[1]
    l2 = vx * vx + vy * vy
    if l2 < 1e-12:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2, 0.0, 1.0)
    proj_x = a[0] + t * vx
    proj_y = a[1] + t * vy
    return math.hypot(p[0] - proj_x, p[1] - proj_y)


# ---------------------------------------------------------------------------
# Exact 2D SVG shape/path geometry primitives (lines, arcs, rects, polygons)
# ---------------------------------------------------------------------------
@dataclass
class LineSeg:
    p0: tuple[float, float]
    p1: tuple[float, float]


@dataclass
class ArcSeg:
    center: tuple[float, float]
    r: float
    a0: float  # SVG angle in radians (atan2(y - cy, x - cx))
    da: float  # positive angular sweep magnitude in radians
    sweep: int  # 1 = SVG angle increases (CW visual), 0 = decreases (CCW visual)
    p0: tuple[float, float]
    p1: tuple[float, float]


@dataclass
class Shape2D:
    kind: str  # "rect", "polygon", "straight-path", "curved-path"
    segments: list[LineSeg | ArcSeg]
    closed: bool
    bbox: tuple[float, float, float, float]  # (x0, y0, x1, y1)
    poly_pts: list[tuple[float, float]]
    el_tag: str = ""
    stroke_width: float = 0.0
    fill: str = ""
    dash: str = ""


_PATH_TOKEN_RE = re.compile(
    r"([MmLlHhVvAaQqCcSsTtZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)"
)


def _svg_arc_to_center(
    p0: tuple[float, float],
    p1: tuple[float, float],
    rx: float,
    ry: float,
    phi_deg: float,
    large_arc: int,
    sweep: int,
) -> tuple[tuple[float, float], float, float, float, float] | None:
    """W3C SVG 1.1 F.6.5 endpoint-to-center arc conversion (for circular rx==ry arcs)."""
    x1, y1 = p0
    x2, y2 = p1
    if math.hypot(x2 - x1, y2 - y1) < 1e-12:
        return None
    rx = abs(rx)
    ry = abs(ry)
    if rx < 1e-12 or ry < 1e-12:
        return None
    phi = math.radians(phi_deg % 360.0)
    cp, sp = math.cos(phi), math.sin(phi)
    dx2 = 0.5 * (x1 - x2)
    dy2 = 0.5 * (y1 - y2)
    x1p = cp * dx2 + sp * dy2
    y1p = -sp * dx2 + cp * dy2

    lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
    if lam > 1.0:
        s = math.sqrt(lam)
        rx *= s
        ry *= s

    num = max(rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, 0.0)
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    coef = math.sqrt(num / den) if den > 1e-15 else 0.0
    if large_arc == sweep:
        coef = -coef
    cxp = coef * (rx * y1p / ry)
    cyp = coef * (-ry * x1p / rx)

    cx = cp * cxp - sp * cyp + 0.5 * (x1 + x2)
    cy = sp * cxp + cp * cyp + 0.5 * (y1 + y2)

    a0 = math.atan2(y1 - cy, x1 - cx)
    a1 = math.atan2(y2 - cy, x2 - cx)
    if sweep == 1:
        da = (a1 - a0) % (2.0 * math.pi)
    else:
        da = (a0 - a1) % (2.0 * math.pi)
    if da < 1e-12 and large_arc == 1:
        da = 2.0 * math.pi
    return (cx, cy), rx, ry, a0, da


def _discretize_arc(arc: ArcSeg, step_deg: float = 3.0) -> list[tuple[float, float]]:
    n = max(4, int(math.ceil(math.degrees(arc.da) / step_deg)))
    sgn = 1.0 if arc.sweep == 1 else -1.0
    pts: list[tuple[float, float]] = []
    for i in range(1, n + 1):
        ang = arc.a0 + sgn * arc.da * (i / n)
        pts.append((arc.center[0] + arc.r * math.cos(ang), arc.center[1] + arc.r * math.sin(ang)))
    return pts


def _shape_from_segments(
    segments: list[LineSeg | ArcSeg],
    closed: bool,
    kind: str,
    el_tag: str = "",
    stroke_width: float = 0.0,
    fill: str = "",
    dash: str = "",
) -> Shape2D | None:
    if not segments:
        return None
    poly_pts: list[tuple[float, float]] = []
    xs: list[float] = []
    ys: list[float] = []
    for seg in segments:
        if isinstance(seg, LineSeg):
            if not poly_pts or math.hypot(poly_pts[-1][0] - seg.p0[0], poly_pts[-1][1] - seg.p0[1]) > 1e-9:
                poly_pts.append(seg.p0)
            poly_pts.append(seg.p1)
            xs.extend((seg.p0[0], seg.p1[0]))
            ys.extend((seg.p0[1], seg.p1[1]))
        else:
            if not poly_pts or math.hypot(poly_pts[-1][0] - seg.p0[0], poly_pts[-1][1] - seg.p0[1]) > 1e-9:
                poly_pts.append(seg.p0)
            arc_pts = _discretize_arc(seg)
            poly_pts.extend(arc_pts)
            xs.extend((seg.p0[0], seg.p1[0]))
            ys.extend((seg.p0[1], seg.p1[1]))
            # Exact cardinal extrema on circular arc
            sgn = 1.0 if seg.sweep == 1 else -1.0
            for card in (0.0, 0.5 * math.pi, math.pi, 1.5 * math.pi):
                off = ((card - seg.a0) * sgn) % (2.0 * math.pi)
                if off <= seg.da + 1e-9:
                    xs.append(seg.center[0] + seg.r * math.cos(card))
                    ys.append(seg.center[1] + seg.r * math.sin(card))
    return Shape2D(
        kind=kind,
        segments=segments,
        closed=closed,
        bbox=(min(xs), min(ys), max(xs), max(ys)),
        poly_pts=poly_pts,
        el_tag=el_tag,
        stroke_width=stroke_width,
        fill=fill,
        dash=dash,
    )


def parse_svg_path_shape(
    d: str,
    mat: Mat2D | None = None,
    stroke_width: float = 0.0,
    fill: str = "",
    dash: str = "",
) -> Shape2D | None:
    """Parse an SVG <path d='...'> into exact LineSeg/ArcSeg geometry."""
    tokens = [m.group(1) or m.group(2) for m in _PATH_TOKEN_RE.finditer(d)]
    if not tokens:
        return None

    m = mat if mat is not None else (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    is_rigid_translate = (
        math.isclose(m[0], 1.0, abs_tol=1e-9)
        and math.isclose(m[1], 0.0, abs_tol=1e-9)
        and math.isclose(m[2], 0.0, abs_tol=1e-9)
        and math.isclose(m[3], 1.0, abs_tol=1e-9)
    )

    def xform(pt: tuple[float, float]) -> tuple[float, float]:
        return (m[0] * pt[0] + m[2] * pt[1] + m[4], m[1] * pt[0] + m[3] * pt[1] + m[5])

    segments: list[LineSeg | ArcSeg] = []
    has_arc = False
    closed = False
    cx, cy = 0.0, 0.0
    sx, sy = 0.0, 0.0
    idx = 0
    cmd = ""

    def next_f() -> float:
        nonlocal idx
        v = float(tokens[idx])
        idx += 1
        return v

    def is_num_at(i: int) -> bool:
        return i < len(tokens) and not tokens[i].isalpha()

    while idx < len(tokens):
        if tokens[idx].isalpha():
            cmd = tokens[idx]
            idx += 1
        if cmd in ("M", "m"):
            x, y = next_f(), next_f()
            if cmd == "m":
                x, y = cx + x, cy + y
            cx, cy = x, y
            sx, sy = x, y
            cmd = "L" if cmd == "M" else "l"
            while is_num_at(idx):
                nx, ny = next_f(), next_f()
                if cmd == "l":
                    nx, ny = cx + nx, cy + ny
                if math.hypot(nx - cx, ny - cy) > 1e-12:
                    segments.append(LineSeg(xform((cx, cy)), xform((nx, ny))))
                cx, cy = nx, ny
        elif cmd in ("L", "l"):
            while is_num_at(idx):
                nx, ny = next_f(), next_f()
                if cmd == "l":
                    nx, ny = cx + nx, cy + ny
                if math.hypot(nx - cx, ny - cy) > 1e-12:
                    segments.append(LineSeg(xform((cx, cy)), xform((nx, ny))))
                cx, cy = nx, ny
        elif cmd in ("H", "h"):
            while is_num_at(idx):
                nx = next_f()
                if cmd == "h":
                    nx = cx + nx
                if abs(nx - cx) > 1e-12:
                    segments.append(LineSeg(xform((cx, cy)), xform((nx, cy))))
                cx = nx
        elif cmd in ("V", "v"):
            while is_num_at(idx):
                ny = next_f()
                if cmd == "v":
                    ny = cy + ny
                if abs(ny - cy) > 1e-12:
                    segments.append(LineSeg(xform((cx, cy)), xform((cx, ny))))
                cy = ny
        elif cmd in ("A", "a"):
            while is_num_at(idx):
                rx, ry, rot = next_f(), next_f(), next_f()
                large_arc, sweep = int(round(next_f())), int(round(next_f()))
                nx, ny = next_f(), next_f()
                if cmd == "a":
                    nx, ny = cx + nx, cy + ny
                arc_info = _svg_arc_to_center((cx, cy), (nx, ny), rx, ry, rot, large_arc, sweep)
                if arc_info is not None:
                    center, arx, ary, a0, da = arc_info
                    if abs(arx - ary) < 1e-3 and is_rigid_translate:
                        has_arc = True
                        segments.append(
                            ArcSeg(
                                center=xform(center),
                                r=arx,
                                a0=a0,
                                da=da,
                                sweep=sweep,
                                p0=xform((cx, cy)),
                                p1=xform((nx, ny)),
                            )
                        )
                    else:
                        has_arc = True
                        sgn = 1.0 if sweep == 1 else -1.0
                        n_steps = max(8, int(math.ceil(math.degrees(da) / 4.0)))
                        prev = (cx, cy)
                        for k in range(1, n_steps + 1):
                            ang = a0 + sgn * da * (k / n_steps)
                            cur = (center[0] + arx * math.cos(ang), center[1] + ary * math.sin(ang))
                            segments.append(LineSeg(xform(prev), xform(cur)))
                            prev = cur
                elif math.hypot(nx - cx, ny - cy) > 1e-12:
                    segments.append(LineSeg(xform((cx, cy)), xform((nx, ny))))
                cx, cy = nx, ny
        elif cmd in ("Q", "q"):
            while is_num_at(idx):
                qx, qy, nx, ny = next_f(), next_f(), next_f(), next_f()
                if cmd == "q":
                    qx, qy, nx, ny = cx + qx, cy + qy, cx + nx, cy + ny
                has_arc = True
                prev = (cx, cy)
                for k in range(1, 17):
                    t = k / 16.0
                    mt = 1.0 - t
                    cur = (mt * mt * cx + 2 * mt * t * qx + t * t * nx, mt * mt * cy + 2 * mt * t * qy + t * t * ny)
                    segments.append(LineSeg(xform(prev), xform(cur)))
                    prev = cur
                cx, cy = nx, ny
        elif cmd in ("C", "c"):
            while is_num_at(idx):
                x1c, y1c, x2c, y2c, nx, ny = next_f(), next_f(), next_f(), next_f(), next_f(), next_f()
                if cmd == "c":
                    x1c, y1c = cx + x1c, cy + y1c
                    x2c, y2c = cx + x2c, cy + y2c
                    nx, ny = cx + nx, cy + ny
                has_arc = True
                prev = (cx, cy)
                for k in range(1, 17):
                    t = k / 16.0
                    mt = 1.0 - t
                    cur = (
                        mt**3 * cx + 3 * mt**2 * t * x1c + 3 * mt * t**2 * x2c + t**3 * nx,
                        mt**3 * cy + 3 * mt**2 * t * y1c + 3 * mt * t**2 * y2c + t**3 * ny,
                    )
                    segments.append(LineSeg(xform(prev), xform(cur)))
                    prev = cur
                cx, cy = nx, ny
        elif cmd in ("Z", "z"):
            closed = True
            if math.hypot(sx - cx, sy - cy) > 1e-9:
                segments.append(LineSeg(xform((cx, cy)), xform((sx, sy))))
            cx, cy = sx, sy
        else:
            break

    kind = "curved-path" if has_arc else "straight-path"
    return _shape_from_segments(segments, closed, kind, el_tag="path", stroke_width=stroke_width, fill=fill, dash=dash)


def parse_svg_element_shape(el: ET.Element, mat: Mat2D) -> Shape2D | None:
    """Convert <rect>, <polygon>, <polyline>, or <path> into Shape2D."""
    tag = local_tag(el.tag)
    style_map = parse_style_attr(el.attrib.get("style"))
    sw = parse_float_attr(el.attrib.get("stroke-width") or style_map.get("stroke-width")) or 0.0
    fill = (el.attrib.get("fill") or style_map.get("fill") or "").strip().lower()
    dash = (el.attrib.get("stroke-dasharray") or style_map.get("stroke-dasharray") or "").strip()

    if tag == "rect":
        x = parse_float_attr(el.attrib.get("x")) or 0.0
        y = parse_float_attr(el.attrib.get("y")) or 0.0
        w = parse_float_attr(el.attrib.get("width"))
        h = parse_float_attr(el.attrib.get("height"))
        if w is None or h is None or w <= 0.0 or h <= 0.0:
            return None
        pts = [
            mat_apply(mat, x, y),
            mat_apply(mat, x + w, y),
            mat_apply(mat, x + w, y + h),
            mat_apply(mat, x, y + h),
        ]
        segs: list[LineSeg | ArcSeg] = [LineSeg(pts[i], pts[(i + 1) % 4]) for i in range(4)]
        return _shape_from_segments(segs, True, "rect", el_tag="rect", stroke_width=sw, fill=fill, dash=dash)

    if tag in ("polygon", "polyline"):
        nums = [float(v) for v in re.findall(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", el.attrib.get("points") or "")]
        if len(nums) < 4:
            return None
        pts = [mat_apply(mat, nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2)]
        closed = tag == "polygon"
        segs = [LineSeg(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
        if closed and math.hypot(pts[-1][0] - pts[0][0], pts[-1][1] - pts[0][1]) > 1e-9:
            segs.append(LineSeg(pts[-1], pts[0]))
        return _shape_from_segments(segs, closed, tag, el_tag=tag, stroke_width=sw, fill=fill, dash=dash)

    if tag == "path":
        d = el.attrib.get("d") or ""
        return parse_svg_path_shape(d, mat=mat, stroke_width=sw, fill=fill, dash=dash)

    return None


def point_to_arc_distance(p: tuple[float, float], arc: ArcSeg) -> float:
    """Exact minimum Euclidean distance from point p to circular arc segment."""
    dx = p[0] - arc.center[0]
    dy = p[1] - arc.center[1]
    dist_c = math.hypot(dx, dy)
    if dist_c < 1e-9:
        return arc.r
    ang = math.atan2(dy, dx)
    sgn = 1.0 if arc.sweep == 1 else -1.0
    off = ((ang - arc.a0) * sgn) % (2.0 * math.pi)
    if off <= arc.da + 1e-9:
        return abs(dist_c - arc.r)
    return min(math.hypot(p[0] - arc.p0[0], p[1] - arc.p0[1]), math.hypot(p[0] - arc.p1[0], p[1] - arc.p1[1]))


def point_to_shape_boundary_distance(p: tuple[float, float], shape: Shape2D) -> float:
    """Exact minimum Euclidean distance from point p to the boundary of shape."""
    best = float("inf")
    for seg in shape.segments:
        if isinstance(seg, LineSeg):
            d = point_to_segment_distance(p, seg.p0, seg.p1)
        else:
            d = point_to_arc_distance(p, seg)
        if d < best:
            best = d
    return best


def point_in_polygon(p: tuple[float, float], poly: list[tuple[float, float]]) -> bool:
    """Standard ray-casting point-in-polygon test."""
    px, py = p
    inside = False
    n = len(poly)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-18) + xi):
            inside = not inside
        j = i
    return inside


def signed_hole_edge_margin(center: tuple[float, float], hole_r: float, shape: Shape2D) -> float:
    """Signed cardboard ligament between a circular hole and a closed cut shape boundary.

    Positive means the hole stays strictly inside the cut outline with that much
    remaining cardboard; negative means the hole reaches or extends past the cut edge.
    """
    bdist = point_to_shape_boundary_distance(center, shape)
    if bdist < 1e-7:
        return -hole_r
    if point_in_polygon(center, shape.poly_pts):
        return bdist - hole_r
    return -bdist - hole_r


# ---------------------------------------------------------------------------
# LAYER A: PHYSICAL & KINEMATIC VALIDATION
# ---------------------------------------------------------------------------
def validate_lesson0_four_bar(
    source_label: str,
    ground: float = 100.0,
    crank: float = 30.0,
    coupler: float = 90.0,
    rocker: float = 70.0,
    strip_width: float = 12.0,
    brad_hole_d: float = 4.0,
    extra_hole_d: float = 3.0,
    q3_alt_crank: float = 65.0,
    brad_edge_margin_mm: float | None = None,
    extra_edge_margin_mm: float | None = None,
    strip_details: list[dict[str, Any]] | None = None,
) -> SectionResult:
    res = SectionResult(f"Lesson 0 · cardboard-four-bar ({source_label})")

    # 1. Grashof crank-rocker check
    lengths = sorted([ground, crank, coupler, rocker])
    s, p, q, l = lengths
    grashof_margin = (p + q) - (s + l)
    is_grashof = (s + l) < (p + q)
    shortest_is_crank = math.isclose(crank, s, abs_tol=1e-9)

    # Also verify Q3's non-Grashof swap claim
    q3_sorted = sorted([ground, q3_alt_crank, coupler, rocker])
    q3_margin = (q3_sorted[1] + q3_sorted[2]) - (q3_sorted[0] + q3_sorted[3])

    res.metrics.update(
        {
            "links_mm": {
                "ground": ground,
                "crank": crank,
                "coupler": coupler,
                "rocker": rocker,
            },
            "grashof_s_plus_l_mm": s + l,
            "grashof_p_plus_q_mm": p + q,
            "grashof_margin_mm": round(grashof_margin, 4),
            "q3_swap_65mm_grashof_margin_mm": round(q3_margin, 4),
        }
    )

    if is_grashof and shortest_is_crank:
        res.add(
            "Grashof crank-rocker inequality",
            "PASS",
            f"s+l = {s:.1f}+{l:.1f} = {s+l:.1f} < p+q = {p:.1f}+{q:.1f} = {p+q:.1f} "
            f"(margin +{grashof_margin:.1f} mm); shortest link = crank ({crank:.1f} mm). "
            f"Q3 swap (crank={q3_alt_crank:.0f} mm) gives margin {q3_margin:+.1f} mm (non-Grashof, confirmed).",
        )
    else:
        res.add(
            "Grashof crank-rocker inequality",
            "FAIL",
            f"s+l={s+l:.1f}, p+q={p+q:.1f}, margin={grashof_margin:+.1f} mm, shortest_is_crank={shortest_is_crank}",
        )

    # 2. Full 0..360 deg crank sweep in 1 deg steps
    # Standard math frame: A=(0,0), D=(ground,0), open branch has C.y > 0.
    A = (0.0, 0.0)
    D = (ground, 0.0)
    closure_failures = []
    rocker_angles = []
    mu_values = []
    prev_C: tuple[float, float] | None = None

    for deg in range(0, 361):
        rad = math.radians(deg)
        B = (crank * math.cos(rad), crank * math.sin(rad))
        d_bd = math.hypot(D[0] - B[0], D[1] - B[1])
        pts = circle_intersections(B, coupler, D, rocker)
        if not pts:
            closure_failures.append(deg)
            continue
        if prev_C is None:
            C = max(pts, key=lambda pt: pt[1])
        else:
            C = min(pts, key=lambda pt: math.hypot(pt[0] - prev_C[0], pt[1] - prev_C[1]))
        prev_C = C

        theta4 = math.degrees(math.atan2(C[1] - D[1], C[0] - D[0]))
        cos_mu = clamp(
            (coupler * coupler + rocker * rocker - d_bd * d_bd)
            / (2.0 * coupler * rocker),
            -1.0,
            1.0,
        )
        mu = math.degrees(math.acos(cos_mu))
        rocker_angles.append((deg, theta4))
        mu_values.append((deg, mu))

    if closure_failures:
        res.add(
            "360° crank closure sweep",
            "FAIL",
            f"Closure failed at {len(closure_failures)} crank angles (first: {closure_failures[0]}°)",
        )
    else:
        min_r_deg, min_r = min(rocker_angles, key=lambda t: t[1])
        max_r_deg, max_r = max(rocker_angles, key=lambda t: t[1])
        # Analytic exact dead points: crank+coupler collinear (ext=coupler+crank, fold=coupler-crank)
        psi_ext = math.degrees(
            math.acos((ground**2 + rocker**2 - (coupler + crank) ** 2) / (2 * ground * rocker))
        )
        psi_fold = math.degrees(
            math.acos((ground**2 + rocker**2 - (coupler - crank) ** 2) / (2 * ground * rocker))
        )
        exact_swing = psi_ext - psi_fold
        # Crank angles at dead points for quick-return time ratio
        th2_ext = math.degrees(
            math.acos((ground**2 + (coupler + crank) ** 2 - rocker**2) / (2 * ground * (coupler + crank)))
        )
        th2_fold = math.degrees(
            math.acos((ground**2 + (coupler - crank) ** 2 - rocker**2) / (2 * ground * (coupler - crank)))
        )
        # Forward stroke from folded (crank at 180+th2_fold or 180-th2_fold) to extended (crank at th2_ext)
        crank_ext = th2_ext
        crank_fold = 180.0 + th2_fold
        fwd_deg = crank_fold - crank_ext
        ret_deg = 360.0 - fwd_deg
        time_ratio = max(fwd_deg, ret_deg) / min(fwd_deg, ret_deg)

        min_mu_deg, min_mu = min(mu_values, key=lambda t: t[1])
        max_mu_deg, max_mu = max(mu_values, key=lambda t: t[1])

        res.metrics.update(
            {
                "rocker_angle_min_deg": round(min_r, 3),
                "rocker_angle_max_deg": round(max_r, 3),
                "rocker_swing_swept_deg": round(max_r - min_r, 3),
                "rocker_swing_exact_deg": round(exact_swing, 3),
                "crank_dead_points_deg": [round(crank_ext, 2), round(crank_fold, 2)],
                "quick_return_time_ratio": round(time_ratio, 3),
                "transmission_angle_min_deg": round(min_mu, 3),
                "transmission_angle_min_at_crank_deg": min_mu_deg,
                "transmission_angle_max_deg": round(max_mu, 3),
                "transmission_angle_max_at_crank_deg": max_mu_deg,
            }
        )

        res.add(
            "360° sweep & rocker swing",
            "PASS",
            f"Full 0..360° closure in 1° steps; rocker swings {exact_swing:.2f}° "
            f"(from {180.0 - psi_ext:.2f}° to {180.0 - psi_fold:.2f}°; dead points at crank "
            f"{crank_ext:.1f}° & {crank_fold:.1f}°, time ratio {time_ratio:.2f}:1).",
        )

        mu_status = "PASS"
        if min_mu < 30.0 or max_mu > 150.0:
            mu_status = "FAIL"
        elif min_mu < 35.0 or max_mu > 145.0:
            mu_status = "WARN"
        res.add(
            "Transmission angle (30° <= mu <= 150°, warn < 35°)",
            mu_status,
            f"mu_min = {min_mu:.2f}° (at crank {min_mu_deg}°), "
            f"mu_max = {max_mu:.2f}° (at crank {max_mu_deg}°).",
        )

    # 3. Brad & extra hole edge margin >= 5 mm on all sides of cardboard strips
    brad_margin = brad_edge_margin_mm if brad_edge_margin_mm is not None else (strip_width / 2.0 - brad_hole_d / 2.0)
    extra_margin = extra_edge_margin_mm if extra_edge_margin_mm is not None else (strip_width / 2.0 - extra_hole_d / 2.0)
    worst_margin = min(brad_margin, extra_margin)
    min_width_needed = 2.0 * (brad_hole_d / 2.0 + 5.0)
    res.metrics.update(
        {
            "strip_width_mm": round(strip_width, 3),
            "brad_hole_d_mm": round(brad_hole_d, 3),
            "extra_hole_d_mm": round(extra_hole_d, 3),
            "brad_edge_margin_mm": round(brad_margin, 3),
            "extra_hole_edge_margin_mm": round(extra_margin, 3),
            "min_strip_width_for_5mm_margin_mm": round(min_width_needed, 2),
        }
    )
    if strip_details is not None:
        res.metrics["strips"] = strip_details
    shape_note = ""
    if strip_details:
        kinds = sorted({s["shape_kind"] for s in strip_details})
        shape_note = f" across {len(strip_details)} {'/'.join(kinds)} strips (all sides)"
    if worst_margin >= 5.0 - 1e-9:
        res.add(
            "Brad hole edge margin (>= 5.0 mm)",
            "PASS",
            f"Strip width {strip_width:.1f} mm with Ø{brad_hole_d:.1f} mm brad holes (and Ø{extra_hole_d:.1f} mm "
            f"extra holes) gives min {brad_margin:.2f} mm brad / {extra_margin:.2f} mm extra edge margin{shape_note}.",
        )
    else:
        res.add(
            "Brad hole edge margin (>= 5.0 mm)",
            "FAIL",
            f"FLAW: Strip width {strip_width:.1f} mm with Ø{brad_hole_d:.1f} mm "
            f"brad hole leaves only {brad_margin:.2f} mm min edge margin{shape_note} (< 5.0 mm; extra Ø{extra_hole_d:.1f} mm "
            f"holes leave {extra_margin:.2f} mm). Widen strips / end extensions to >= 5.0 mm margin (16 mm width recommended).",
        )

    return res


def validate_lesson1_hand_eye(
    source_label: str,
    ball_d: float = 40.0,
    window_d: float = 34.0,
    skewer_d: float = 3.0,
    faceplate_w: float = 100.0,
    faceplate_h: float = 70.0,
    topview_faceplate_w: float = 90.0,
    topview_window_d: float | None = None,
    faceplate_thickness: float = 3.0,
    topview_setback: float = 24.0,  # ball center to faceplate BACK surface
    cheek_w: float = 100.0,
    cheek_h: float = 14.0,
    cheek_hole_from_edge: float = 7.0,
    cheek_vertical_folds: bool = True,
    cheek_glue_flap_h: float | None = None,
    cheek_rear_margin: float | None = None,
    p1_neutral: tuple[float, float] = (22.0, 30.0),  # relative to ball pivot O1=(0,0), +y=rear
    p2_neutral: tuple[float, float] = (62.0, 30.0),
    o2_pivot: tuple[float, float] = (62.0, 54.0),
    yaw_limit_deg: float = 35.0,
    iris_r: float = 6.0,
    tiller_cut_arc_r: float | None = None,
    tiller_cut_d_aft: float | None = None,
    tiller_installed_r: float | None = None,
    tiller_hole_margin: float | None = None,
    require_tiller_cut: bool = False,
) -> SectionResult:
    res = SectionResult(f"Lesson 1 · cardboard-hand-eye ({source_label})")

    r_ball = ball_d / 2.0
    r_win = window_d / 2.0

    # 1. Window retention & protrusion / clearance
    retention_overlap = r_ball - r_win  # radial retention per side
    s_contact = math.sqrt(max(r_ball * r_ball - r_win * r_win, 0.0))
    s_min_2mm_rim = math.sqrt((r_ball + 2.0) ** 2 - r_win * r_win)

    topview_rim_clear = math.hypot(r_win, topview_setback) - r_ball
    topview_axial_gap = topview_setback - r_ball  # > 0 means recessed behind faceplate
    topview_protrusion_past_back = r_ball - topview_setback
    topview_protrusion_past_front = r_ball - (topview_setback + faceplate_thickness)

    cheek_rim_clear = math.hypot(r_win, cheek_hole_from_edge) - r_ball
    cheek_radial_interference = (
        math.sqrt(max(r_ball * r_ball - cheek_hole_from_edge**2, 0.0)) - r_win
        if cheek_hole_from_edge < r_ball
        else 0.0
    )

    # Iris outer edge lateral projection at max yaw (for visibility inside Ø34 window)
    iris_half_ang = math.degrees(math.asin(iris_r / r_ball))
    iris_outer_x_at_max_yaw = r_ball * math.sin(math.radians(yaw_limit_deg + iris_half_ang))

    res.metrics.update(
        {
            "ball_d_mm": round(ball_d, 3),
            "window_d_mm": round(window_d, 3),
            "topview_window_d_mm": round(topview_window_d, 3) if topview_window_d is not None else round(window_d, 3),
            "faceplate_w_mm": round(faceplate_w, 3),
            "faceplate_h_mm": round(faceplate_h, 3),
            "faceplate_thickness_mm": round(faceplate_thickness, 3),
            "retention_overlap_per_side_mm": round(retention_overlap, 3),
            "setback_contact_mm": round(s_contact, 3),
            "setback_min_for_2mm_rim_clearance_mm": round(s_min_2mm_rim, 3),
            "topview_setback_mm": round(topview_setback, 3),
            "topview_rim_clearance_mm": round(topview_rim_clear, 3),
            "topview_protrusion_past_back_mm": round(topview_protrusion_past_back, 3),
            "topview_protrusion_past_front_mm": round(topview_protrusion_past_front, 3),
            "cheek_w_mm": round(cheek_w, 3),
            "cheek_h_mm": round(cheek_h, 3),
            "cheek_glue_flap_h_mm": round(cheek_glue_flap_h, 3) if cheek_glue_flap_h is not None else None,
            "cheek_rear_margin_mm": round(cheek_rear_margin, 3) if cheek_rear_margin is not None else None,
            "cheek_hole_setback_mm": round(cheek_hole_from_edge, 3),
            "cheek_rim_clearance_mm": round(cheek_rim_clear, 3),
            "iris_outer_lateral_at_35deg_mm": round(iris_outer_x_at_max_yaw, 3),
        }
    )

    if window_d < ball_d and retention_overlap >= 2.0:
        res.add(
            "40 mm ball retention in faceplate window",
            "PASS",
            f"Ø{window_d:.0f} mm window < Ø{ball_d:.0f} mm ball ({retention_overlap:.1f} mm radial lip "
            f"all round; ball cannot fall forward). Iris outer edge at ±{yaw_limit_deg:.0f}° yaw is "
            f"{iris_outer_x_at_max_yaw:.2f} mm < {r_win:.1f} mm window radius.",
        )
    else:
        res.add(
            "40 mm ball retention in faceplate window",
            "FAIL",
            f"Window Ø{window_d:.1f} mm does not safely retain Ø{ball_d:.1f} mm ball.",
        )

    # Top-view setback clearance & protrusion check
    # A pure centered sphere rotating about its vertical center skewer has constant clearance across yaw.
    fp_notes = []
    if not math.isclose(topview_faceplate_w, faceplate_w, abs_tol=0.2):
        fp_notes.append(f"top view draws faceplate {topview_faceplate_w:.0f} mm wide vs {faceplate_w:.0f} mm cut part")
    if topview_window_d is not None and not math.isclose(topview_window_d, window_d, abs_tol=0.2):
        fp_notes.append(f"top view window Ø{topview_window_d:.1f} mm vs cut part Ø{window_d:.1f} mm")
    fp_width_note = f" ({'; '.join(fp_notes)})" if fp_notes else ""
    if topview_rim_clear >= 2.0 and topview_protrusion_past_back > 0.0:
        front_note = (
            f", +{topview_protrusion_past_front:.1f} mm past front"
            if topview_protrusion_past_front > 0.0
            else f", {topview_protrusion_past_front:+.1f} mm vs front face"
        )
        res.add(
            "Top-view skewer setback & ball-to-faceplate clearance (±35° yaw)",
            "PASS",
            f"Setback {topview_setback:.1f} mm gives {topview_rim_clear:.2f} mm 3D rim clearance (>= 2.0 mm) "
            f"and +{topview_protrusion_past_back:.1f} mm forward ball protrusion past faceplate back"
            f"{front_note}{fp_width_note}.",
        )
    elif topview_rim_clear >= 2.0 and topview_protrusion_past_back <= 0.0:
        res.add(
            "Top-view skewer setback & ball-to-faceplate clearance (±35° yaw)",
            "WARN",
            f"Setback {topview_setback:.1f} mm gives {topview_rim_clear:.2f} mm rim clearance "
            f"(+{topview_axial_gap:.1f} mm axial gap behind faceplate back, >= 2.0 mm across ±35° yaw), "
            f"BUT protrusion is {topview_protrusion_past_back:+.1f} mm (ball sits recessed behind the faceplate "
            f"instead of protruding into the Ø{window_d:.0f} window; ideal setback for protrusion + >=2 mm "
            f"rim clearance is {s_min_2mm_rim:.1f}..18.0 mm, e.g. 16 mm){fp_width_note}.",
        )
    else:
        res.add(
            "Top-view skewer setback & ball-to-faceplate clearance (±35° yaw)",
            "FAIL",
            f"Setback {topview_setback:.1f} mm gives only {topview_rim_clear:.2f} mm rim clearance (< 2.0 mm).",
        )

    # Cut-part cheek strip setback & fold geometry check
    cheek_reasons: list[str] = []
    if cheek_rim_clear < 0.0:
        cheek_reasons.append(
            f"hole at {cheek_hole_from_edge:.1f} mm from fold/edge < {s_contact:.2f} mm contact setback "
            f"(ball collides with Ø{window_d:.0f} window rim by {cheek_radial_interference:.2f} mm radial "
            f"interference; rim clearance = {cheek_rim_clear:+.2f} mm)"
        )
    elif cheek_rim_clear < 2.0:
        cheek_reasons.append(
            f"hole setback {cheek_hole_from_edge:.1f} mm gives only {cheek_rim_clear:.2f} mm rim clearance (< 2.0 mm)"
        )
    if cheek_vertical_folds:
        cheek_reasons.append(
            f"{cheek_w:.0f}×{cheek_h:.0f} mm strip with two vertical folds (20/60/20) cannot fold flat behind the "
            f"faceplate to hold a horizontal shelf at {topview_setback:.1f} mm setback (needs a horizontal "
            f"flange fold and shelf depth >= {s_min_2mm_rim + 6:.0f} mm, or a 4-fold U-bracket)"
        )
    if not cheek_vertical_folds and abs(cheek_hole_from_edge - topview_setback) > 0.5:
        cheek_reasons.append(
            f"cheek setback {cheek_hole_from_edge:.1f} mm does not match top-view setback {topview_setback:.1f} mm"
        )
    if cheek_glue_flap_h is not None and cheek_glue_flap_h < 8.0 - 1e-9:
        cheek_reasons.append(f"glue flap height {cheek_glue_flap_h:.1f} mm < 8.0 mm")
    if cheek_rear_margin is not None and (cheek_rear_margin - skewer_d / 2.0) < 5.0 - 1e-9:
        cheek_reasons.append(
            f"rear ligament behind Ø{skewer_d:.1f} skewer hole is only {cheek_rear_margin - skewer_d / 2.0:.2f} mm (< 5.0 mm)"
        )

    if cheek_reasons:
        res.add(
            "Cut-part cheek geometry & skewer setback",
            "FAIL",
            "FLAW: " + "; ".join(cheek_reasons) + ".",
        )
    else:
        flap_txt = f", {cheek_glue_flap_h:.0f} mm glue flap" if cheek_glue_flap_h is not None else ""
        rear_txt = f", {cheek_rear_margin:.0f} mm rear margin" if cheek_rear_margin is not None else ""
        res.add(
            "Cut-part cheek geometry & skewer setback",
            "PASS",
            f"Cheek shelf {cheek_w:.0f}×{cheek_h:.0f} mm{flap_txt}, {cheek_hole_from_edge:.1f} mm setback"
            f"{rear_txt} -> {cheek_rim_clear:.2f} mm 3D rim clearance (matches top view).",
        )

    # 2. Rear 4-bar linkage kinematics across [-yaw_limit_deg, +yaw_limit_deg]
    r_eye = math.hypot(*p1_neutral)
    l_rod = math.hypot(p2_neutral[0] - p1_neutral[0], p2_neutral[1] - p1_neutral[1])
    r_lever = math.hypot(p2_neutral[0] - o2_pivot[0], p2_neutral[1] - o2_pivot[1])
    l_ground = math.hypot(*o2_pivot)

    def solve_yaw(yaw_deg: float, ref_p2: tuple[float, float]) -> dict[str, Any] | None:
        rad = math.radians(yaw_deg)
        # Rotate P1 rigidly around O1=(0,0) in SVG y-down coords (+yaw = CW = gaze right)
        x1 = p1_neutral[0] * math.cos(rad) - p1_neutral[1] * math.sin(rad)
        y1 = p1_neutral[0] * math.sin(rad) + p1_neutral[1] * math.cos(rad)
        p1 = (x1, y1)
        d = math.hypot(o2_pivot[0] - x1, o2_pivot[1] - y1)
        pts = circle_intersections(p1, l_rod, o2_pivot, r_lever)
        if not pts:
            return None
        p2 = min(pts, key=lambda pt: math.hypot(pt[0] - ref_p2[0], pt[1] - ref_p2[1]))
        cos_mu = clamp((l_rod * l_rod + r_lever * r_lever - d * d) / (2.0 * l_rod * r_lever), -1.0, 1.0)
        mu = math.degrees(math.acos(cos_mu))
        mu_eff = min(mu, 180.0 - mu)
        lever_ang = math.degrees(math.atan2(p2[1] - o2_pivot[1], p2[0] - o2_pivot[0]))
        rod_ball_dist = point_to_segment_distance((0.0, 0.0), p1, p2) - r_ball
        lockup_margin = min((l_rod + r_lever) - d, d - abs(l_rod - r_lever))
        return {
            "yaw_deg": yaw_deg,
            "p1": p1,
            "p2": p2,
            "d_p1_o2": d,
            "mu_deg": mu,
            "mu_eff_deg": mu_eff,
            "lever_ang_deg": lever_ang,
            "rod_ball_clearance_mm": rod_ball_dist,
            "lockup_margin_mm": lockup_margin,
        }

    # Sweep outward from 0 deg in both directions to guarantee continuous branch tracking
    pos_samples: list[dict[str, Any]] = []
    neg_samples: list[dict[str, Any]] = []
    closure_fail_yaws: list[float] = []

    steps = int(round(yaw_limit_deg * 2))  # 0.5 deg steps
    ref = p2_neutral
    s0 = solve_yaw(0.0, ref)
    assert s0 is not None
    pos_samples.append(s0)
    ref = s0["p2"]
    for i in range(1, steps + 1):
        ydeg = i * 0.5
        sol = solve_yaw(ydeg, ref)
        if sol is None:
            closure_fail_yaws.append(ydeg)
            break
        pos_samples.append(sol)
        ref = sol["p2"]

    ref = s0["p2"]
    for i in range(1, steps + 1):
        ydeg = -i * 0.5
        sol = solve_yaw(ydeg, ref)
        if sol is None:
            closure_fail_yaws.append(ydeg)
            break
        neg_samples.append(sol)
        ref = sol["p2"]

    all_samples = list(reversed(neg_samples)) + pos_samples

    # Also find exact lockup/toggle yaw limit in + and - directions
    def find_closure_limit(sign: float) -> float:
        lo, hi = 0.0, 120.0
        for _ in range(40):
            mid = 0.5 * (lo + hi)
            rad = math.radians(sign * mid)
            x1 = p1_neutral[0] * math.cos(rad) - p1_neutral[1] * math.sin(rad)
            y1 = p1_neutral[0] * math.sin(rad) + p1_neutral[1] * math.cos(rad)
            d = math.hypot(o2_pivot[0] - x1, o2_pivot[1] - y1)
            if abs(l_rod - r_lever) < d < (l_rod + r_lever):
                lo = mid
            else:
                hi = mid
        return sign * lo

    limit_pos = find_closure_limit(+1.0)
    limit_neg = find_closure_limit(-1.0)

    min_mu_sample = min(all_samples, key=lambda s: s["mu_eff_deg"])
    min_clear_sample = min(all_samples, key=lambda s: s["rod_ball_clearance_mm"])
    min_lockup_sample = min(all_samples, key=lambda s: s["lockup_margin_mm"])

    # Unwrap lever angle for clean sweep and ratio computation
    lever_unwrapped = [all_samples[0]["lever_ang_deg"]]
    for idx in range(1, len(all_samples)):
        delta = all_samples[idx]["lever_ang_deg"] - all_samples[idx - 1]["lever_ang_deg"]
        while delta > 180.0:
            delta -= 360.0
        while delta < -180.0:
            delta += 360.0
        lever_unwrapped.append(lever_unwrapped[-1] + delta)

    total_yaw_span = all_samples[-1]["yaw_deg"] - all_samples[0]["yaw_deg"]
    total_lever_span = abs(lever_unwrapped[-1] - lever_unwrapped[0])
    avg_yaw_to_lever = total_yaw_span / total_lever_span if total_lever_span > 1e-9 else float("inf")

    # Instantaneous yaw-to-lever ratio at neutral (yaw = 0 deg) via central finite difference (±0.5 deg)
    idx0 = len(neg_samples)
    if 0 < idx0 < len(all_samples) - 1:
        dyaw = all_samples[idx0 + 1]["yaw_deg"] - all_samples[idx0 - 1]["yaw_deg"]
        dlev = abs(lever_unwrapped[idx0 + 1] - lever_unwrapped[idx0 - 1])
        inst_yaw_to_lever_0 = dyaw / dlev if dlev > 1e-9 else float("inf")
    else:
        inst_yaw_to_lever_0 = avg_yaw_to_lever

    res.metrics.update(
        {
            "linkage_mm": {
                "r_eye": round(r_eye, 3),
                "L_pushrod": round(l_rod, 3),
                "r_lever": round(r_lever, 3),
                "L_ground": round(l_ground, 3),
                "P1_neutral": list(p1_neutral),
                "P2_neutral": list(p2_neutral),
                "O2_pivot": list(o2_pivot),
            },
            "closure_range_deg": [round(limit_neg, 2), round(limit_pos, 2)],
            "mu_at_neutral_deg": round(s0["mu_deg"], 2),
            "min_effective_transmission_angle_deg": round(min_mu_sample["mu_eff_deg"], 2),
            "min_transmission_raw_mu_deg": round(min_mu_sample["mu_deg"], 2),
            "min_transmission_at_yaw_deg": min_mu_sample["yaw_deg"],
            "min_lockup_margin_mm": round(min_lockup_sample["lockup_margin_mm"], 3),
            "min_pushrod_ball_clearance_mm": round(min_clear_sample["rod_ball_clearance_mm"], 2),
            "min_pushrod_ball_clearance_at_yaw_deg": min_clear_sample["yaw_deg"],
            "lever_swing_deg_for_pm35_yaw": round(total_lever_span, 2),
            "yaw_to_lever_ratio_at_neutral": round(inst_yaw_to_lever_0, 4),
            "yaw_to_lever_ratio_avg_pm35": round(avg_yaw_to_lever, 4),
        }
    )

    if closure_fail_yaws:
        res.add(
            "Rear 4-bar closure across ±35° yaw",
            "FAIL",
            f"Linkage FAILS to close within ±{yaw_limit_deg:.0f}° (closure range [{limit_neg:+.1f}°, {limit_pos:+.1f}°]).",
        )
    else:
        res.add(
            "Rear 4-bar closure across ±35° yaw",
            "PASS",
            f"Linkage closes across full ±{yaw_limit_deg:.0f}° yaw "
            f"(mathematical lockup limits [{limit_neg:+.1f}°, {limit_pos:+.1f}°]; "
            f"min margin to toggle = {min_lockup_sample['lockup_margin_mm']:.2f} mm at yaw={min_lockup_sample['yaw_deg']:+.1f}°).",
        )

    if not closure_fail_yaws and min_mu_sample["mu_eff_deg"] >= 30.0:
        status = "WARN" if min_mu_sample["mu_eff_deg"] < 35.0 else "PASS"
        res.add(
            "Rear 4-bar transmission angle (>= 30° across ±35° yaw)",
            status,
            f"mu = {s0['mu_deg']:.1f}° at neutral; worst acute transmission angle = "
            f"{min_mu_sample['mu_eff_deg']:.2f}° (raw mu={min_mu_sample['mu_deg']:.2f}°) "
            f"at yaw={min_mu_sample['yaw_deg']:+.1f}°.",
        )
    else:
        res.add(
            "Rear 4-bar transmission angle (>= 30° across ±35° yaw)",
            "FAIL",
            f"FLAW: Near-toggle lockup! At yaw={min_mu_sample['yaw_deg']:+.1f}°, "
            f"|P1-O2|={min_mu_sample['d_p1_o2']:.2f} mm vs max reach {l_rod+r_lever:.1f} mm "
            f"(only {min_lockup_sample['lockup_margin_mm']:.2f} mm from total lockup at {limit_pos:+.1f}°). "
            f"Raw mu={min_mu_sample['mu_deg']:.2f}° -> effective transmission angle = "
            f"{min_mu_sample['mu_eff_deg']:.2f}° (< 30.0°!). Fix: shorten eye arm, lengthen lever "
            f"(e.g. r_lever >= 30 mm), or shift O2 closer to neutral P1.",
        )

    if min_clear_sample["rod_ball_clearance_mm"] > 0.0:
        res.add(
            "Pushrod-into-ball collision check (±35° yaw)",
            "PASS",
            f"Zero collision: minimum pushrod centerline-to-ball-surface clearance = "
            f"{min_clear_sample['rod_ball_clearance_mm']:.2f} mm (at yaw={min_clear_sample['yaw_deg']:+.1f}°).",
        )
    else:
        res.add(
            "Pushrod-into-ball collision check (±35° yaw)",
            "FAIL",
            f"COLLISION: pushrod penetrates Ø{ball_d:.0f} ball by "
            f"{-min_clear_sample['rod_ball_clearance_mm']:.2f} mm at yaw={min_clear_sample['yaw_deg']:+.1f}°.",
        )

    res.add(
        "Yaw-to-lever ratio",
        "PASS",
        f"Neutral (0°): {inst_yaw_to_lever_0:.3f}:1 yaw/lever ({1.0/inst_yaw_to_lever_0:.3f}:1 lever/yaw). "
        f"Full ±{yaw_limit_deg:.0f}° sweep ({total_yaw_span:.0f}° eye yaw requires {total_lever_span:.2f}° "
        f"hand lever swing): average {avg_yaw_to_lever:.3f}:1 yaw/lever.",
    )

    # 3. Part D cut-pattern installed tiller radius (R_ball + d_aft == 30.0 mm) & hole ligament check
    if require_tiller_cut or tiller_installed_r is not None:
        res.metrics["part_d_tiller"] = {
            "concave_arc_r_mm": round(tiller_cut_arc_r, 3) if tiller_cut_arc_r is not None else None,
            "d_aft_rear_pole_mm": round(tiller_cut_d_aft, 3) if tiller_cut_d_aft is not None else None,
            "installed_radius_mm": round(tiller_installed_r, 3) if tiller_installed_r is not None else None,
            "hole_edge_margin_mm": round(tiller_hole_margin, 3) if tiller_hole_margin is not None else None,
        }
        tiller_errs: list[str] = []
        if tiller_installed_r is None or tiller_cut_d_aft is None or tiller_cut_arc_r is None:
            tiller_errs.append("could not extract concave R20 arc + Ø4 hole from Part D cut pattern")
        else:
            if not math.isclose(tiller_cut_arc_r, r_ball, abs_tol=0.25):
                tiller_errs.append(f"concave arc R={tiller_cut_arc_r:.2f} mm != R_ball {r_ball:.1f} mm")
            if not math.isclose(tiller_installed_r, 30.0, abs_tol=0.2):
                tiller_errs.append(
                    f"installed tiller radius R_ball + d_aft = {r_ball:.1f} + {tiller_cut_d_aft:.2f} = "
                    f"{tiller_installed_r:.2f} mm != 30.0 mm"
                )
            if not math.isclose(tiller_installed_r, r_eye, abs_tol=0.25):
                tiller_errs.append(
                    f"Part D installed radius {tiller_installed_r:.2f} mm != Top View r_eye {r_eye:.2f} mm"
                )
        if tiller_hole_margin is not None and tiller_hole_margin < 5.0 - 1e-6:
            tiller_errs.append(f"Part D Ø4 hole edge margin {tiller_hole_margin:.2f} mm < 5.0 mm")
        if tiller_errs:
            res.add("Part D cut tiller installed radius (R_ball + d_aft = 30.0 mm)", "FAIL", "; ".join(tiller_errs) + ".")
        else:
            res.add(
                "Part D cut tiller installed radius (R_ball + d_aft = 30.0 mm)",
                "PASS",
                f"Concave R{tiller_cut_arc_r:.1f} mm ball-hugging edge + d_aft = {tiller_cut_d_aft:.2f} mm -> "
                f"installed radius = {r_ball:.1f} + {tiller_cut_d_aft:.2f} = {tiller_installed_r:.2f} mm "
                f"(matches Top View r_eye={r_eye:.2f} mm; Ø4 ligament = {tiller_hole_margin:.2f} mm >= 5.0 mm).",
            )

    return res


def validate_lesson2_blink_lid(
    source_label: str,
    ball_d: float = 40.0,
    lid_r_inner: float = 23.0,
    lid_r_outer: float = 25.0,
    open_a0_deg: float = 25.0,
    open_a1_deg: float = 115.0,
    closed_a0_deg: float = -45.0,
    closed_a1_deg: float = 30.0,  # gen.py has 30 deg (75 deg arc) instead of 45 deg (90 deg arc)!
    blink_sweep_deg: float = 70.0,
    band_total_w: float = 46.0,
    band_arc_len: float = 38.0,
    band_tab_w: float = 3.0,
    tail_open_math: tuple[float, float] = (-36.0, +22.0),  # math coords: +x=front, +y=up
    rubber_anchor_math: tuple[float, float] | None = (-36.0, +46.0),
    rubber_force_dir: tuple[float, float] | None = None,
    thread_anchor_math: tuple[float, float] | None = (-36.0, -40.0),
    thread_force_dir: tuple[float, float] | None = (0.0, -1.0),
    ear_pivot_margin_mm: float | None = None,
    ear_tail_margin_mm: float | None = None,
    ear_shape_kind: str | None = None,
    ear_hole_spacing_mm: float | None = None,
    ear_pivot_hole_d_mm: float | None = None,
) -> SectionResult:
    res = SectionResult(f"Lesson 2 · cardboard-blink-lid ({source_label})")

    r_ball = ball_d / 2.0
    r_lid_mid = 0.5 * (lid_r_inner + lid_r_outer)
    open_sweep_deg = open_a1_deg - open_a0_deg
    closed_sweep_deg = closed_a1_deg - closed_a0_deg

    # 1. Concentric lid clearance over 40 mm ball
    radial_clear = lid_r_inner - r_ball
    res.metrics.update(
        {
            "ball_r_mm": r_ball,
            "lid_r_inner_mm": lid_r_inner,
            "lid_r_mid_mm": r_lid_mid,
            "lid_r_outer_mm": lid_r_outer,
            "radial_clearance_mm": round(radial_clear, 3),
            "open_arc_deg": open_sweep_deg,
            "closed_ghost_arc_deg": closed_sweep_deg,
        }
    )
    if lid_r_inner >= 22.0 and radial_clear >= 2.0:
        res.add(
            "Concentric lid radial clearance (R_lid >= 22 mm over R_ball = 20 mm)",
            "PASS",
            f"R_lid_inner = {lid_r_inner:.1f} mm >= 22.0 mm -> {radial_clear:.1f} mm uniform radial gap.",
        )
    else:
        res.add(
            "Concentric lid radial clearance (R_lid >= 22 mm over R_ball = 20 mm)",
            "FAIL",
            f"R_lid_inner = {lid_r_inner:.1f} mm gives only {radial_clear:.1f} mm clearance (< 2.0 mm).",
        )

    # Check closed-ghost arc consistency
    if math.isclose(open_sweep_deg, closed_sweep_deg, abs_tol=0.1):
        res.add(
            "Side-view open vs closed lid arc consistency",
            "PASS",
            f"Open ({open_a0_deg:.0f}°..{open_a1_deg:.0f}° = {open_sweep_deg:.0f}°) and closed "
            f"({closed_a0_deg:.0f}°..{closed_a1_deg:.0f}° = {closed_sweep_deg:.0f}°) match identically.",
        )
    else:
        res.add(
            "Side-view open vs closed lid arc consistency",
            "FAIL",
            f"FLAW: Open lid spans {open_sweep_deg:.0f}° ({open_a0_deg:.0f}°..{open_a1_deg:.0f}°), "
            f"but closed ghost spans only {closed_sweep_deg:.0f}° ({closed_a0_deg:.0f}°..{closed_a1_deg:.0f}°); "
            f"rotating open lid {blink_sweep_deg:.0f}° CW should yield "
            f"{open_a0_deg - blink_sweep_deg:.0f}°..{open_a1_deg - blink_sweep_deg:.0f}°.",
        )

    # 2. Flat-pattern lid band arc length & ear-to-ear clear width
    arc_at_inner = lid_r_inner * math.radians(open_sweep_deg)
    arc_at_mid = r_lid_mid * math.radians(open_sweep_deg)
    arc_at_outer = lid_r_outer * math.radians(open_sweep_deg)
    arc_err_mid = band_arc_len - arc_at_mid
    arc_err_outer = band_arc_len - arc_at_outer

    clear_span_between_ears = band_total_w - 2.0 * band_tab_w
    lateral_clear_per_side = (clear_span_between_ears - ball_d) / 2.0
    required_clear_span = ball_d + 4.0  # >= 2 mm each side
    required_total_w = required_clear_span + 2.0 * band_tab_w

    res.metrics.update(
        {
            "band_cut_w_mm": band_total_w,
            "band_cut_arc_mm": band_arc_len,
            "band_tab_mm": band_tab_w,
            "band_clear_span_between_ears_mm": round(clear_span_between_ears, 3),
            "lateral_clearance_per_side_mm": round(lateral_clear_per_side, 3),
            "exact_arc_at_r_inner_mm": round(arc_at_inner, 3),
            "exact_arc_at_r_mid_mm": round(arc_at_mid, 3),
            "exact_arc_at_r_outer_mm": round(arc_at_outer, 3),
            "band_arc_error_vs_r_mid_mm": round(arc_err_mid, 3),
            "band_arc_error_vs_r_outer_mm": round(arc_err_outer, 3),
        }
    )

    if abs(arc_err_mid) <= 1.0:
        res.add(
            "Flat-pattern strip arc length (R_lid * sweep)",
            "PASS",
            f"Cut arc = {band_arc_len:.1f} mm vs exact R_mid({r_lid_mid:.0f})×{open_sweep_deg:.0f}° = "
            f"{arc_at_mid:.2f} mm (diff {arc_err_mid:+.2f} mm; note R_inner={arc_at_inner:.2f} mm, "
            f"R_outer(ear)={arc_at_outer:.2f} mm, diff {arc_err_outer:+.2f} mm).",
        )
    else:
        res.add(
            "Flat-pattern strip arc length (R_lid * sweep)",
            "FAIL",
            f"Cut arc = {band_arc_len:.1f} mm deviates from R_mid×sweep = {arc_at_mid:.2f} mm by {arc_err_mid:+.2f} mm.",
        )

    if lateral_clear_per_side >= 2.0 - 1e-9:
        res.add(
            "Flat-pattern ear-to-ear clear span (must clear Ø40 ball >= 2 mm/side)",
            "PASS",
            f"Total width {band_total_w:.1f} mm - 2×{band_tab_w:.1f} mm tabs = {clear_span_between_ears:.1f} mm "
            f"clear span -> {lateral_clear_per_side:.2f} mm clearance per side over Ø{ball_d:.0f} ball.",
        )
    else:
        res.add(
            "Flat-pattern ear-to-ear clear span (must clear Ø40 ball >= 2 mm/side)",
            "FAIL",
            f"FLAW: Band is {band_total_w:.1f} mm wide with two {band_tab_w:.1f} mm glue tabs -> clear span "
            f"between ears is only {clear_span_between_ears:.1f} mm ({lateral_clear_per_side:+.2f} mm/side on "
            f"a Ø{ball_d:.0f} ball!). Ears will pinch/crush the ball! Need >= {required_total_w:.0f} mm total "
            f"width ({required_clear_span:.0f} mm span + 2×{band_tab_w:.0f} mm tabs).",
        )

    # 3. Ear cut-pattern hole margins (if provided)
    if ear_pivot_margin_mm is not None and ear_tail_margin_mm is not None:
        res.metrics["ear_pivot_hole_margin_mm"] = round(ear_pivot_margin_mm, 3)
        res.metrics["ear_tail_hole_margin_mm"] = round(ear_tail_margin_mm, 3)
        if ear_shape_kind is not None:
            res.metrics["ear_shape_kind"] = ear_shape_kind
        if ear_hole_spacing_mm is not None:
            res.metrics["ear_hole_spacing_mm"] = round(ear_hole_spacing_mm, 3)
        kind_note = f" ({ear_shape_kind} outline)" if ear_shape_kind else ""
        spacing_bad = (
            ear_hole_spacing_mm is not None
            and abs(ear_hole_spacing_mm - math.hypot(*tail_open_math)) > 0.5
        )
        if ear_pivot_hole_d_mm is not None:
            res.metrics["ear_pivot_hole_d_mm"] = round(ear_pivot_hole_d_mm, 3)
        piv_d_txt = f"Ø{ear_pivot_hole_d_mm:.1f} " if ear_pivot_hole_d_mm is not None else ""
        if ear_pivot_margin_mm >= 3.0 and ear_tail_margin_mm >= 3.0 and not spacing_bad:
            spacing_txt = (
                f", pivot-to-tail {ear_hole_spacing_mm:.1f} mm"
                if ear_hole_spacing_mm is not None
                else ""
            )
            res.add(
                "Ear cut-pattern hole edge margins (>= 3.0 mm)",
                "PASS",
                f"Skewer {piv_d_txt}hole margin = {ear_pivot_margin_mm:.2f} mm, tail hole margin = "
                f"{ear_tail_margin_mm:.2f} mm{spacing_txt}{kind_note}.",
            )
        else:
            extra = (
                f" (ear hole spacing {ear_hole_spacing_mm:.2f} mm != side-view tail {math.hypot(*tail_open_math):.2f} mm)"
                if spacing_bad and ear_hole_spacing_mm is not None
                else ""
            )
            res.add(
                "Ear cut-pattern hole edge margins (>= 3.0 mm)",
                "FAIL",
                f"FLAW: Ear hole ligament too thin or clipped{kind_note}! Skewer {piv_d_txt or 'Ø3 '}hole margin = "
                f"{ear_pivot_margin_mm:.2f} mm, tail Ø2.5 hole margin = {ear_tail_margin_mm:.2f} mm"
                f"{' (tail hole is centered directly ON the cut boundary edge!)' if ear_tail_margin_mm < 0 else ''}{extra}.",
            )

        if ear_pivot_hole_d_mm is not None:
            if ear_pivot_hole_d_mm >= 3.2 - 1e-9:
                res.add(
                    "Ear pivot bore slip fit on Ø3 skewer (>= Ø3.2 mm)",
                    "PASS",
                    f"Pivot bore Ø{ear_pivot_hole_d_mm:.2f} mm gives {ear_pivot_hole_d_mm - 3.0:+.2f} mm "
                    f"diametral slip clearance on Ø3.0 mm skewer (zero bind).",
                )
            else:
                res.add(
                    "Ear pivot bore slip fit on Ø3 skewer (>= Ø3.2 mm)",
                    "FAIL",
                    f"FLAW: Pivot bore Ø{ear_pivot_hole_d_mm:.2f} mm binds on Ø3.0 mm skewer; open to >= Ø3.2 mm.",
                )

    # 4. Rubber-band OPEN torque (> 0, CCW) & pull-thread CLOSE torque (< 0, CW) across 0..blink_sweep_deg
    l_tail = math.hypot(*tail_open_math)
    alpha0 = math.atan2(tail_open_math[1], tail_open_math[0])

    rb_moments = []
    th_moments = []
    for phi_deg in range(0, int(round(blink_sweep_deg)) + 1):
        # Closing the lid rotates CW -> angle decreases by phi_deg in math coords
        ang = alpha0 - math.radians(phi_deg)
        tx = l_tail * math.cos(ang)
        ty = l_tail * math.sin(ang)

        # Unit force vector for rubber band
        if rubber_anchor_math is not None:
            dx, dy = rubber_anchor_math[0] - tx, rubber_anchor_math[1] - ty
            dist = math.hypot(dx, dy)
            ux_rb, uy_rb = (dx / dist, dy / dist) if dist > 1e-9 else (0.0, 0.0)
        else:
            assert rubber_force_dir is not None
            dn = math.hypot(*rubber_force_dir)
            ux_rb, uy_rb = rubber_force_dir[0] / dn, rubber_force_dir[1] / dn
        # Moment arm tau_z = r x u (positive = CCW = OPEN, negative = CW = CLOSE)
        tau_rb = tx * uy_rb - ty * ux_rb
        rb_moments.append((phi_deg, tau_rb))

        # Unit force vector for pull thread
        if thread_force_dir is not None:
            dn = math.hypot(*thread_force_dir)
            ux_th, uy_th = thread_force_dir[0] / dn, thread_force_dir[1] / dn
        else:
            assert thread_anchor_math is not None
            dx, dy = thread_anchor_math[0] - tx, thread_anchor_math[1] - ty
            dist = math.hypot(dx, dy)
            ux_th, uy_th = (dx / dist, dy / dist) if dist > 1e-9 else (0.0, 0.0)
        tau_th = tx * uy_th - ty * ux_th
        th_moments.append((phi_deg, tau_th))

    rb_min_phi, rb_min = min(rb_moments, key=lambda t: t[1])
    rb_max_phi, rb_max = max(rb_moments, key=lambda t: t[1])
    th_min_phi, th_min = min(th_moments, key=lambda t: t[1])  # most negative (strongest close)
    th_max_phi, th_max = max(th_moments, key=lambda t: t[1])  # closest to 0 or positive (weakest/inverted)

    rb_crossings = [
        rb_moments[i][0]
        for i in range(len(rb_moments) - 1)
        if rb_moments[i][1] * rb_moments[i + 1][1] <= 0.0
    ]
    th_crossings = [
        th_moments[i][0]
        for i in range(len(th_moments) - 1)
        if th_moments[i][1] * th_moments[i + 1][1] <= 0.0
    ]

    res.metrics.update(
        {
            "tail_length_mm": round(l_tail, 3),
            "tail_open_angle_math_deg": round(math.degrees(alpha0), 2),
            "tail_closed_angle_math_deg": round(math.degrees(alpha0) - blink_sweep_deg, 2),
            "rubber_open_moment_arm_min_mm": round(rb_min, 2),
            "rubber_open_moment_arm_max_mm": round(rb_max, 2),
            "rubber_dead_center_crossings_deg": rb_crossings,
            "thread_close_moment_arm_range_mm": [round(th_min, 2), round(th_max, 2)],
            "thread_dead_center_crossings_deg": th_crossings,
        }
    )

    if rb_min > 5.0 and not rb_crossings:
        res.add(
            f"Rubber-band open torque (strictly CCW > 0 across 0..{blink_sweep_deg:.0f}°)",
            "PASS",
            f"Effective opening moment arm = +{rb_min:.2f}..+{rb_max:.2f} mm across 0..{blink_sweep_deg:.0f}° "
            f"(strictly opening, zero dead-center crossings).",
        )
    else:
        res.add(
            f"Rubber-band open torque (strictly CCW > 0 across 0..{blink_sweep_deg:.0f}°)",
            "FAIL",
            f"FLAW: Rubber-band moment arm = {rb_min:+.2f}..{rb_max:+.2f} mm "
            f"(negative = CLOSES lid instead of holding open!; dead-center crossings near {rb_crossings}°). "
            f"Pulling a left-side tail UP rotates the front lid CLOCKWISE (shut)!",
        )

    if th_max < -5.0 and not th_crossings:
        res.add(
            f"Pull-thread close torque (strictly CW < 0 across 0..{blink_sweep_deg:.0f}°)",
            "PASS",
            f"Effective closing moment arm = {th_min:+.2f}..{th_max:+.2f} mm across 0..{blink_sweep_deg:.0f}° "
            f"(strictly closing, zero dead-center crossings).",
        )
    else:
        res.add(
            f"Pull-thread close torque (strictly CW < 0 across 0..{blink_sweep_deg:.0f}°)",
            "FAIL",
            f"FLAW: Pull-thread moment arm = {th_min:+.2f}..{th_max:+.2f} mm "
            f"(positive = OPENS lid instead of closing!; dead-center crossings near {th_crossings}°). "
            f"Pulling a left-side tail DOWN opens the front lid, and tail crosses top dead center (90°) "
            f"at phi={math.degrees(alpha0) - 90.0:.2f}° before {blink_sweep_deg:.0f}° closure!",
        )

    return res


def compute_gen_py_ear_margins() -> tuple[float, float]:
    """Exact hole-to-edge margins for gen.py's blink-lid ear path (lines 259-266)."""
    # Relative to pivot (0, 0) in SVG coords:
    # M(lx-3, ly-4) L(x1, y1) A25,25 -> (x0, y0) L(5, 5) L(lx+3, ly+4) Z
    lx, ly = -36.0, -22.0
    p_bot_start = (5.0, 5.0)
    p_bot_end = (lx + 3.0, ly + 4.0)  # (-33, -18)
    dist_pivot_to_bot = point_to_segment_distance((0.0, 0.0), p_bot_start, p_bot_end)
    pivot_margin = dist_pivot_to_bot - 1.5  # Ø3 hole -> r=1.5

    # Closing edge Z runs from (lx+3, ly+4) to (lx-3, ly-4), passing directly through (lx, ly)!
    dist_tail_to_end = point_to_segment_distance(
        (lx, ly), (lx + 3.0, ly + 4.0), (lx - 3.0, ly - 4.0)
    )
    tail_margin = dist_tail_to_end - 1.25  # Ø2.5 hole -> r=1.25
    return pivot_margin, tail_margin


# ---------------------------------------------------------------------------
# Live SVG / sheet_*.py geometry extractors (zero hardcoded v1 constants)
# ---------------------------------------------------------------------------
def _is_black_paint(val: str) -> bool:
    return val.strip().lower() in ("#000", "#000000", "black")


def _is_white_or_none_paint(val: str) -> bool:
    return val.strip().lower() in ("#fff", "#ffffff", "white", "none", "")


def _is_white_paint(val: str) -> bool:
    return val.strip().lower() in ("#fff", "#ffffff", "white")


def _load_live_sheet_root(
    module_name: str, svg_name: str, paper: str = "letter"
) -> tuple[ET.Element, str]:
    """Build the live SVG from sheet_*.py (in-memory) and return its XML root."""
    suffix = PAPER_SPECS[paper]["suffix"]
    py_path = HERE / f"{module_name}.py"
    if py_path.exists():
        if str(HERE) not in sys.path:
            sys.path.insert(0, str(HERE))
        spec = importlib.util.spec_from_file_location(f"_live_{module_name}_{paper}", py_path)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Could not create module spec for {py_path}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        svg_text = mod.build(paper=paper)
        return ET.fromstring(svg_text), f"{module_name}.py [{paper}]"
    svg_path = SVG_DIR / f"{svg_name}{suffix}.svg"
    if svg_path.exists():
        return ET.parse(svg_path).getroot(), f"{svg_name}{suffix}.svg"
    raise FileNotFoundError(f"Neither {py_path} nor {svg_path} exists")


def _collect_svg_primitives(root: ET.Element) -> dict[str, list[dict[str, Any]]]:
    """Walk SVG tree and collect transformed shapes, rects, circles, lines, texts, arrows."""
    shapes: list[Shape2D] = []
    rects: list[dict[str, Any]] = []
    circles: list[dict[str, Any]] = []
    lines: list[dict[str, Any]] = []
    texts: list[dict[str, Any]] = []
    arrows: list[dict[str, Any]] = []

    def walk(el: ET.Element, mat: Mat2D) -> None:
        tag = local_tag(el.tag)
        if tag in ("defs", "pattern", "marker"):
            return
        m = mat_mul(mat, parse_transform(el.attrib.get("transform")))
        style_map = parse_style_attr(el.attrib.get("style"))
        sw = parse_float_attr(el.attrib.get("stroke-width") or style_map.get("stroke-width")) or 0.0
        fill = (el.attrib.get("fill") or style_map.get("fill") or "").strip().lower()
        stroke = (el.attrib.get("stroke") or style_map.get("stroke") or "").strip().lower()
        dash = (el.attrib.get("stroke-dasharray") or style_map.get("stroke-dasharray") or "").strip()
        cap = (el.attrib.get("stroke-linecap") or style_map.get("stroke-linecap") or "").strip().lower()
        m_end = (el.attrib.get("marker-end") or "").strip().lower()
        m_start = (el.attrib.get("marker-start") or "").strip().lower()

        if tag in ("rect", "polygon", "polyline", "path"):
            shp = parse_svg_element_shape(el, m)
            if shp is not None:
                shapes.append(shp)
                if tag == "path" and "arrow" in m_end and "arrow" not in m_start:
                    arrows.append({"shape": shp, "stroke": stroke, "sw": sw})

        if tag == "rect":
            x = parse_float_attr(el.attrib.get("x")) or 0.0
            y = parse_float_attr(el.attrib.get("y")) or 0.0
            w = parse_float_attr(el.attrib.get("width"))
            h = parse_float_attr(el.attrib.get("height"))
            if w is not None and h is not None:
                p0 = mat_apply(m, x, y)
                p1 = mat_apply(m, x + w, y + h)
                rects.append(
                    {
                        "x0": min(p0[0], p1[0]),
                        "y0": min(p0[1], p1[1]),
                        "x1": max(p0[0], p1[0]),
                        "y1": max(p0[1], p1[1]),
                        "w": abs(p1[0] - p0[0]),
                        "h": abs(p1[1] - p0[1]),
                        "sw": sw,
                        "fill": fill,
                        "stroke": stroke,
                        "dash": dash,
                    }
                )
        elif tag == "circle":
            cx = parse_float_attr(el.attrib.get("cx")) or 0.0
            cy = parse_float_attr(el.attrib.get("cy")) or 0.0
            r = parse_float_attr(el.attrib.get("r"))
            if r is not None:
                gx, gy = mat_apply(m, cx, cy)
                circles.append(
                    {
                        "cx": gx,
                        "cy": gy,
                        "r": r,
                        "sw": sw,
                        "fill": fill,
                        "stroke": stroke,
                        "dash": dash,
                    }
                )
        elif tag == "line":
            x1 = parse_float_attr(el.attrib.get("x1")) or 0.0
            y1 = parse_float_attr(el.attrib.get("y1")) or 0.0
            x2 = parse_float_attr(el.attrib.get("x2")) or 0.0
            y2 = parse_float_attr(el.attrib.get("y2")) or 0.0
            p1 = mat_apply(m, x1, y1)
            p2 = mat_apply(m, x2, y2)
            lines.append(
                {
                    "x1": p1[0],
                    "y1": p1[1],
                    "x2": p2[0],
                    "y2": p2[1],
                    "sw": sw,
                    "stroke": stroke,
                    "dash": dash,
                    "cap": cap,
                }
            )
        elif tag == "text":
            txt = "".join(el.itertext()).strip()
            x = parse_float_attr(el.attrib.get("x")) or 0.0
            y = parse_float_attr(el.attrib.get("y")) or 0.0
            gx, gy = mat_apply(m, x, y)
            if txt:
                texts.append({"text": txt, "x": gx, "y": gy})

        for child in el:
            walk(child, m)

    walk(root, IDENTITY)
    return {
        "shapes": shapes,
        "rects": rects,
        "circles": circles,
        "lines": lines,
        "texts": texts,
        "arrows": arrows,
    }


def _find_pins(
    circles: list[dict[str, Any]],
    x_min: float,
    x_max: float,
    y_min: float,
    y_max: float,
) -> list[tuple[float, float]]:
    """Find pin joints (concentric black center dot + white outer ring) inside a region."""
    in_reg = [c for c in circles if x_min <= c["cx"] <= x_max and y_min <= c["cy"] <= y_max]
    dots = [c for c in in_reg if c["r"] <= 0.55 and _is_black_paint(c["fill"])]
    rings = [c for c in in_reg if 0.85 <= c["r"] <= 2.6 and _is_white_paint(c["fill"]) and not c["dash"]]
    pins: list[tuple[float, float]] = []
    for d in dots:
        for r in rings:
            if math.hypot(d["cx"] - r["cx"], d["cy"] - r["cy"]) <= 0.15:
                if not any(math.hypot(d["cx"] - px, d["cy"] - py) <= 0.25 for px, py in pins):
                    pins.append((d["cx"], d["cy"]))
                break
    return pins


def _point_to_bbox_distance(pt: tuple[float, float], bbox: tuple[float, float, float, float]) -> float:
    px, py = pt
    x0, y0, x1, y1 = bbox
    dx = max(x0 - px, 0.0, px - x1)
    dy = max(y0 - py, 0.0, py - y1)
    return math.hypot(dx, dy)


def _dedup_bboxes(items: list[Any], bbox_fn: Any, tol: float = 0.15) -> list[Any]:
    out: list[Any] = []
    for item in items:
        b = bbox_fn(item)
        if not any(
            all(abs(b[k] - bbox_fn(prev)[k]) <= tol for k in range(4))
            for prev in out
        ):
            out.append(item)
    return out


def extract_lesson0_geometry(root: ET.Element) -> dict[str, Any]:
    """Extract live Lesson 0 four-bar strip widths, lengths, holes, and all-sides margins."""
    prims = _collect_svg_primitives(root)
    lines = prims["lines"]
    circles = prims["circles"]
    texts = prims["texts"]

    # Detect Section 1 (CUT) bounds from divider lines
    v_divs = [
        ln["x1"]
        for ln in lines
        if abs(ln["x1"] - ln["x2"]) < 0.2
        and min(ln["y1"], ln["y2"]) < 40.0
        and max(ln["y1"], ln["y2"]) > 110.0
        and 100.0 < ln["x1"] < 200.0
    ]
    h_divs = [
        ln["y1"]
        for ln in lines
        if abs(ln["y1"] - ln["y2"]) < 0.2
        and min(ln["x1"], ln["x2"]) < 25.0
        and max(ln["x1"], ln["x2"]) > 240.0
        and 110.0 < ln["y1"] < 160.0
    ]
    div_x = v_divs[0] if v_divs else 154.0
    div_y = h_divs[0] if h_divs else 131.5

    # Cut strip outlines: supports <rect>, <polygon>, straight <path>, and rounded <path>
    raw_strips: list[Shape2D] = []
    for shp in prims["shapes"]:
        if not shp.closed or shp.dash:
            continue
        if not (0.42 <= shp.stroke_width <= 0.70):
            continue
        if not _is_white_or_none_paint(shp.fill):
            continue
        x0, y0, x1, y1 = shp.bbox
        bw, bh = x1 - x0, y1 - y0
        if x0 < div_x and x1 <= div_x + 5.0 and y0 > 26.0 and y1 < div_y:
            if max(bw, bh) >= 25.0 and 8.0 <= min(bw, bh) <= 30.0:
                raw_strips.append(shp)
    cand_strips = _dedup_bboxes(raw_strips, lambda s: s.bbox)

    # Punch holes in Section 1
    sec1_holes = [
        c
        for c in circles
        if c["cx"] < div_x
        and 26.0 < c["cy"] < div_y
        and not c["dash"]
        and 0.28 <= c["sw"] <= 0.55
        and _is_white_or_none_paint(c["fill"])
        and 0.8 <= c["r"] <= 4.0
    ]

    extracted_strips: list[dict[str, Any]] = []
    for shp in cand_strips:
        x0, y0, x1, y1 = shp.bbox
        bw, bh = x1 - x0, y1 - y0
        horiz = bw >= bh
        inside_holes = [
            h
            for h in sec1_holes
            if (x0 - 1.0) <= h["cx"] <= (x1 + 1.0)
            and (y0 - 1.0) <= h["cy"] <= (y1 + 1.0)
            and (
                point_in_polygon((h["cx"], h["cy"]), shp.poly_pts)
                or point_to_shape_boundary_distance((h["cx"], h["cy"]), shp) <= 1.0
            )
        ]
        if len(inside_holes) < 2:
            continue
        inside_holes.sort(key=lambda h: h["cx"] if horiz else h["cy"])
        brad_holes = [inside_holes[0], inside_holes[-1]]
        extra_holes = inside_holes[1:-1]
        length = math.hypot(
            brad_holes[1]["cx"] - brad_holes[0]["cx"],
            brad_holes[1]["cy"] - brad_holes[0]["cy"],
        )
        width = bh if horiz else bw
        brad_margins = [
            signed_hole_edge_margin((h["cx"], h["cy"]), h["r"], shp) for h in brad_holes
        ]
        extra_margins = [
            signed_hole_edge_margin((h["cx"], h["cy"]), h["r"], shp) for h in extra_holes
        ]
        extracted_strips.append(
            {
                "shape": shp,
                "shape_kind": shp.kind,
                "bbox": shp.bbox,
                "length_mm": round(length, 3),
                "width_mm": round(width, 3),
                "brad_holes": brad_holes,
                "extra_holes": extra_holes,
                "min_brad_margin_mm": round(min(brad_margins), 3),
                "min_extra_margin_mm": round(min(extra_margins), 3) if extra_margins else None,
            }
        )

    if len(extracted_strips) < 4:
        raise ValueError(f"Expected 4 cut strips in Lesson 0 Section 1, found {len(extracted_strips)}")

    # Match each strip to GROUND / COUPLER / ROCKER / CRANK by nearest Section 1 label
    sec1_texts = [t for t in texts if t["x"] < div_x + 5.0 and 26.0 < t["y"] < div_y]
    roles = ("ground", "coupler", "rocker", "crank")
    matched: dict[str, dict[str, Any]] = {}
    used_indices: set[int] = set()
    for role in roles:
        role_texts = [t for t in sec1_texts if role in t["text"].lower()]
        best_pair: tuple[float, int] | None = None
        for t in role_texts:
            for idx, st in enumerate(extracted_strips):
                if idx in used_indices:
                    continue
                d = _point_to_bbox_distance((t["x"], t["y"]), st["bbox"])
                if best_pair is None or d < best_pair[0]:
                    best_pair = (d, idx)
        if best_pair is None:
            raise ValueError(f"Could not match Lesson 0 cut strip for role '{role}'")
        used_indices.add(best_pair[1])
        st = extracted_strips[best_pair[1]]
        st["role"] = role
        matched[role] = st

    # Verify the actual fifth part, independently of the wording in the questions.
    swaps = [s for s in prims["shapes"] if s.bbox[1] > div_y
             and abs(s.bbox[2] - s.bbox[0] - 81) < 0.05 and abs(s.bbox[3] - s.bbox[1] - 16) < 0.05]
    if len(swaps) != 1:
        raise ValueError("Missing 81 × 16 mm swap strip")
    x, y, _, _ = swaps[0].bbox
    for offset in (8, 73):
        if not any(abs(c["cx"] - x - offset) < 0.05 and abs(c["cy"] - y - 8) < 0.05
                   and abs(c["r"] - 2) < 0.05 for c in circles):
            raise ValueError("SWAP needs two Ø4 holes 65 mm apart")
    q3_alt_crank = 65.0

    all_matched = [matched[r] for r in roles]
    brad_ds = [2.0 * h["r"] for s in all_matched for h in s["brad_holes"]]
    extra_ds = [2.0 * h["r"] for s in all_matched for h in s["extra_holes"]]
    min_brad_m = min(s["min_brad_margin_mm"] for s in all_matched)
    extra_ms = [s["min_extra_margin_mm"] for s in all_matched if s["min_extra_margin_mm"] is not None]
    min_extra_m = min(extra_ms) if extra_ms else min_brad_m

    strip_details = [
        {
            "role": s["role"],
            "shape_kind": s["shape_kind"],
            "length_mm": s["length_mm"],
            "width_mm": s["width_mm"],
            "brad_hole_count": len(s["brad_holes"]),
            "extra_hole_count": len(s["extra_holes"]),
            "min_brad_margin_mm": s["min_brad_margin_mm"],
            "min_extra_margin_mm": s["min_extra_margin_mm"],
        }
        for s in all_matched
    ]

    return {
        "ground": matched["ground"]["length_mm"],
        "crank": matched["crank"]["length_mm"],
        "coupler": matched["coupler"]["length_mm"],
        "rocker": matched["rocker"]["length_mm"],
        "strip_width": min(s["width_mm"] for s in all_matched),
        "brad_hole_d": max(brad_ds),
        "extra_hole_d": max(extra_ds) if extra_ds else 3.0,
        "q3_alt_crank": q3_alt_crank,
        "brad_edge_margin_mm": min_brad_m,
        "extra_edge_margin_mm": min_extra_m,
        "strip_details": strip_details,
    }


def extract_lesson1_geometry(root: ET.Element) -> dict[str, Any]:
    """Extract live Lesson 1 faceplate, cheek shelf, top-view setback, and 4-bar coordinates."""
    prims = _collect_svg_primitives(root)
    rects = prims["rects"]
    circles = prims["circles"]
    lines = prims["lines"]
    texts = prims["texts"]

    v_divs = [
        ln["x1"]
        for ln in lines
        if abs(ln["x1"] - ln["x2"]) < 0.2
        and min(ln["y1"], ln["y2"]) < 35.0
        and max(ln["y1"], ln["y2"]) > 160.0
        and 100.0 < ln["x1"] < 180.0
    ]
    div_x = v_divs[0] if v_divs else 133.0
    h_divs = [
        ln["y1"]
        for ln in lines
        if abs(ln["y1"] - ln["y2"]) < 0.2
        and min(ln["x1"], ln["x2"]) >= div_x - 2.0
        and max(ln["x1"], ln["x2"]) > 240.0
        and 100.0 < ln["y1"] < 150.0
    ]
    div_y = h_divs[0] if h_divs else 117.0

    # --- Section 1: Cut parts (left of div_x) ---
    sec1_cut_rects = _dedup_bboxes(
        [
            r
            for r in rects
            if r["x0"] < div_x
            and r["x1"] < div_x
            and r["y0"] > 26.0
            and 0.42 <= r["sw"] <= 0.70
            and not r["dash"]
            and _is_white_or_none_paint(r["fill"])
            and r["w"] >= 40.0
            and r["h"] >= 10.0
        ],
        lambda r: (r["x0"], r["y0"], r["x1"], r["y1"]),
    )
    sec1_cut_rects.sort(key=lambda r: r["y0"])
    if len(sec1_cut_rects) < 2:
        raise ValueError(f"Expected faceplate + cheek cut rects in Lesson 1 Section 1, found {len(sec1_cut_rects)}")

    fp_rect, cheek_rect = sec1_cut_rects[0], sec1_cut_rects[1]
    faceplate_w, faceplate_h = fp_rect["w"], fp_rect["h"]

    win_circles = [
        c
        for c in circles
        if fp_rect["x0"] < c["cx"] < fp_rect["x1"]
        and fp_rect["y0"] < c["cy"] < fp_rect["y1"]
        and 0.42 <= c["sw"] <= 0.70
        and not c["dash"]
        and c["r"] >= 10.0
    ]
    if not win_circles:
        raise ValueError("Could not find faceplate window circle in Lesson 1 Section 1")
    window_d = 2.0 * max(win_circles, key=lambda c: c["r"])["r"]

    # Cheek shelf geometry
    cheek_w, cheek_h = cheek_rect["w"], cheek_rect["h"]
    flap_rects = [
        r
        for r in rects
        if "xhatch" in r["fill"]
        and r["x0"] >= cheek_rect["x0"] - 0.5
        and r["x1"] <= cheek_rect["x1"] + 0.5
        and r["y0"] >= cheek_rect["y0"] - 0.5
        and r["y1"] <= cheek_rect["y1"] + 0.5
    ]
    cheek_glue_flap_h = flap_rects[0]["h"] if flap_rects else None

    cheek_fold_lines = [
        ln
        for ln in lines
        if ln["dash"]
        and ln["dash"] != "6 1.2 1 1.2"
        and ln["sw"] >= 0.35
        and min(ln["x1"], ln["x2"]) >= cheek_rect["x0"] - 0.5
        and max(ln["x1"], ln["x2"]) <= cheek_rect["x1"] + 0.5
        and min(ln["y1"], ln["y2"]) >= cheek_rect["y0"] - 0.5
        and max(ln["y1"], ln["y2"]) <= cheek_rect["y1"] + 0.5
    ]
    horiz_folds = [
        ln for ln in cheek_fold_lines
        if abs(ln["y1"] - ln["y2"]) < 0.2 and abs(ln["x2"] - ln["x1"]) >= 0.8 * cheek_w
    ]
    vert_folds = [
        ln for ln in cheek_fold_lines
        if abs(ln["x1"] - ln["x2"]) < 0.2 and abs(ln["y2"] - ln["y1"]) >= 0.8 * cheek_h
    ]
    cheek_vertical_folds = len(vert_folds) > 0 and len(horiz_folds) == 0

    cheek_holes = [
        c
        for c in circles
        if cheek_rect["x0"] < c["cx"] < cheek_rect["x1"]
        and cheek_rect["y0"] < c["cy"] < cheek_rect["y1"]
        and not c["dash"]
        and 0.28 <= c["sw"] <= 0.55
        and 0.8 <= c["r"] <= 3.0
    ]
    if not cheek_holes:
        raise ValueError("Could not find skewer punch hole inside cheek shelf in Lesson 1 Section 1")
    skewer_hole = cheek_holes[0]
    skewer_d = 2.0 * skewer_hole["r"]
    if horiz_folds:
        fold_y = horiz_folds[0]["y1"]
        cheek_hole_from_edge = abs(skewer_hole["cy"] - fold_y)
        cheek_rear_margin = (
            (cheek_rect["y1"] - skewer_hole["cy"])
            if skewer_hole["cy"] >= fold_y
            else (skewer_hole["cy"] - cheek_rect["y0"])
        )
    else:
        cheek_hole_from_edge = min(
            skewer_hole["cy"] - cheek_rect["y0"],
            cheek_rect["y1"] - skewer_hole["cy"],
        )
        cheek_rear_margin = cheek_hole_from_edge

    # --- Section 2: Top View 1:1 (right of div_x, above div_y) ---
    sec2_balls = [
        c
        for c in circles
        if c["cx"] > div_x
        and 26.0 < c["cy"] < div_y
        and 0.42 <= c["sw"] <= 0.70
        and not c["dash"]
        and _is_white_paint(c["fill"])
        and c["r"] >= 12.0
    ]
    if not sec2_balls:
        raise ValueError("Could not find Ø40 ball circle in Lesson 1 Section 2 Top View")
    ball = max(sec2_balls, key=lambda c: c["r"])
    cx, cy, r_ball = ball["cx"], ball["cy"], ball["r"]
    ball_d = 2.0 * r_ball

    # Top-view hatched faceplate halves in front of the ball (y1 < cy, straddling cx)
    hatched_front = [
        r
        for r in rects
        if "hatch" in r["fill"]
        and "xhatch" not in r["fill"]
        and r["x0"] > div_x
        and r["y0"] > 26.0
        and r["y1"] < cy
    ]
    fp_pair: tuple[dict[str, Any], dict[str, Any]] | None = None
    for i in range(len(hatched_front)):
        for j in range(i + 1, len(hatched_front)):
            ra, rb = hatched_front[i], hatched_front[j]
            if abs(ra["y0"] - rb["y0"]) <= 0.1 and abs(ra["h"] - rb["h"]) <= 0.1:
                left, right = (ra, rb) if ra["x0"] < rb["x0"] else (rb, ra)
                if left["x1"] < cx < right["x0"]:
                    fp_pair = (left, right)
                    break
        if fp_pair is not None:
            break
    if fp_pair is None:
        raise ValueError("Could not find top-view hatched faceplate halves in Lesson 1 Section 2")
    fp_left, fp_right = fp_pair
    topview_faceplate_w = fp_right["x1"] - fp_left["x0"]
    topview_window_d = fp_right["x0"] - fp_left["x1"]
    faceplate_thickness = fp_left["h"]
    topview_setback = cy - fp_left["y1"]

    # Iris top-view radius (white path on front pole of ball)
    iris_r = 6.0
    for shp in prims["shapes"]:
        if shp.el_tag == "path" and _is_white_paint(shp.fill):
            x0, y0, x1, y1 = shp.bbox
            if (
                x0 >= cx - r_ball - 0.5
                and x1 <= cx + r_ball + 0.5
                and y0 >= cy - r_ball - 0.5
                and y1 < cy
                and x0 < cx < x1
                and 4.0 <= (x1 - x0) <= 22.0
            ):
                iris_r = 0.5 * (x1 - x0)
                break

    # Rear 4-bar linkage pins & links in Top View
    pins = _find_pins(circles, div_x, max(A4_W_MM, LETTER_W_MM), 26.0, div_y)
    if len(pins) < 4:
        raise ValueError(f"Expected 4 pin joints in Lesson 1 Top View, found {len(pins)}")
    o1 = min(pins, key=lambda p: math.hypot(p[0] - cx, p[1] - cy))
    if math.hypot(o1[0] - cx, o1[1] - cy) > 0.6:
        raise ValueError("Lesson 1 Top View ball center is missing a vertical skewer pin O1")

    sec2_lines = [
        ln
        for ln in lines
        if min(ln["x1"], ln["x2"]) > div_x and max(ln["y1"], ln["y2"]) < div_y and not ln["dash"]
    ]

    def _same_seg(a: dict[str, Any], b: dict[str, Any], tol: float = 0.25) -> bool:
        d1 = math.hypot(a["x1"] - b["x1"], a["y1"] - b["y1"]) + math.hypot(a["x2"] - b["x2"], a["y2"] - b["y2"])
        d2 = math.hypot(a["x1"] - b["x2"], a["y1"] - b["y2"]) + math.hypot(a["x2"] - b["x1"], a["y2"] - b["y1"])
        return min(d1, d2) <= tol

    # Solid black input hand lever (thick black line with no coaxial white inner line)
    white_lines = [ln for ln in sec2_lines if _is_white_paint(ln["stroke"])]
    input_lines = [
        ln
        for ln in sec2_lines
        if _is_black_paint(ln["stroke"])
        and ln["sw"] >= 3.5
        and not any(_same_seg(ln, wl) for wl in white_lines)
    ]
    if not input_lines:
        raise ValueError("Could not find solid-black input hand lever in Lesson 1 Top View")
    inp = input_lines[0]
    p_end1 = min(pins, key=lambda p: math.hypot(p[0] - inp["x1"], p[1] - inp["y1"]))
    p_end2 = min(pins, key=lambda p: math.hypot(p[0] - inp["x2"], p[1] - inp["y2"]))
    lever_pins = {p_end1, p_end2}
    rem_pins = [p for p in pins if p != o1 and p not in lever_pins]
    if not rem_pins:
        raise ValueError("Could not identify eye-arm tiller pin P1 in Lesson 1 Top View")
    p1_abs = rem_pins[0]

    # Identify P2 as the lever pin connected directly to P1 by the pushrod line
    def _line_connects(pa: tuple[float, float], pb: tuple[float, float], tol: float = 0.6) -> bool:
        for ln in sec2_lines:
            d1 = math.hypot(ln["x1"] - pa[0], ln["y1"] - pa[1]) + math.hypot(ln["x2"] - pb[0], ln["y2"] - pb[1])
            d2 = math.hypot(ln["x1"] - pb[0], ln["y1"] - pb[1]) + math.hypot(ln["x2"] - pa[0], ln["y2"] - pa[1])
            if min(d1, d2) <= tol:
                return True
        return False

    if _line_connects(p1_abs, p_end1) and not _line_connects(p1_abs, p_end2):
        p2_abs, o2_abs = p_end1, p_end2
    elif _line_connects(p1_abs, p_end2) and not _line_connects(p1_abs, p_end1):
        p2_abs, o2_abs = p_end2, p_end1
    else:
        # Fallback: O2 is the vertex of dashed hidden sweep lines
        hidden_lines = [
            ln for ln in lines
            if ln["dash"] and min(ln["x1"], ln["x2"]) > div_x and max(ln["y1"], ln["y2"]) < div_y
        ]
        c1 = sum(1 for ln in hidden_lines if min(math.hypot(ln["x1"] - p_end1[0], ln["y1"] - p_end1[1]), math.hypot(ln["x2"] - p_end1[0], ln["y2"] - p_end1[1])) < 0.6)
        c2 = sum(1 for ln in hidden_lines if min(math.hypot(ln["x1"] - p_end2[0], ln["y1"] - p_end2[1]), math.hypot(ln["x2"] - p_end2[0], ln["y2"] - p_end2[1])) < 0.6)
        o2_abs, p2_abs = (p_end1, p_end2) if c1 >= c2 else (p_end2, p_end1)

    yaw_limit_deg = 35.0
    for t in texts:
        if t["x"] > div_x and t["y"] < div_y:
            m_y = re.search(r"±\s*(\d+(?:\.\d+)?)\s*°", t["text"])
            if m_y:
                yaw_limit_deg = float(m_y.group(1))
                break

    # Extract Part D concave R20 tiller cut geometry (left of div_x, below cheek_rect)
    tiller_cut_arc_r: float | None = None
    tiller_cut_d_aft: float | None = None
    tiller_installed_r: float | None = None
    tiller_hole_margin: float | None = None
    for shp in prims["shapes"]:
        if shp.el_tag != "path" or not shp.closed or shp.dash:
            continue
        if not (0.42 <= shp.stroke_width <= 0.70) or not _is_white_or_none_paint(shp.fill):
            continue
        x0, y0, x1, y1 = shp.bbox
        if x1 > div_x or y0 < cheek_rect["y1"] - 1.0:
            continue
        arcs = [s for s in shp.segments if isinstance(s, ArcSeg) and 15.0 <= s.r <= 25.0]
        if not arcs:
            continue
        d_holes = [
            c
            for c in circles
            if (x0 - 0.5) <= c["cx"] <= (x1 + 0.5)
            and (y0 - 0.5) <= c["cy"] <= (y1 + 0.5)
            and not c["dash"]
            and 0.28 <= c["sw"] <= 0.55
            and 1.5 <= c["r"] <= 2.5
        ]
        if len(d_holes) != 1:
            continue
        arc = arcs[0]
        dh = d_holes[0]
        tiller_cut_arc_r = arc.r
        # Installed radius from concave arc center (= ball/skewer center) to Ø4 brad hole
        dist_center_to_hole = math.hypot(dh["cx"] - arc.center[0], dh["cy"] - arc.center[1])
        tiller_cut_d_aft = dist_center_to_hole - arc.r
        tiller_installed_r = r_ball + tiller_cut_d_aft
        tiller_hole_margin = signed_hole_edge_margin((dh["cx"], dh["cy"]), dh["r"], shp)
        break

    return {
        "ball_d": round(ball_d, 4),
        "window_d": round(window_d, 4),
        "topview_window_d": round(topview_window_d, 4),
        "skewer_d": round(skewer_d, 4),
        "faceplate_w": round(faceplate_w, 4),
        "faceplate_h": round(faceplate_h, 4),
        "topview_faceplate_w": round(topview_faceplate_w, 4),
        "faceplate_thickness": round(faceplate_thickness, 4),
        "topview_setback": round(topview_setback, 4),
        "cheek_w": round(cheek_w, 4),
        "cheek_h": round(cheek_h, 4),
        "cheek_hole_from_edge": round(cheek_hole_from_edge, 4),
        "cheek_vertical_folds": cheek_vertical_folds,
        "cheek_glue_flap_h": round(cheek_glue_flap_h, 4) if cheek_glue_flap_h is not None else None,
        "cheek_rear_margin": round(cheek_rear_margin, 4),
        "p1_neutral": (round(p1_abs[0] - o1[0], 4), round(p1_abs[1] - o1[1], 4)),
        "p2_neutral": (round(p2_abs[0] - o1[0], 4), round(p2_abs[1] - o1[1], 4)),
        "o2_pivot": (round(o2_abs[0] - o1[0], 4), round(o2_abs[1] - o1[1], 4)),
        "yaw_limit_deg": yaw_limit_deg,
        "iris_r": round(iris_r, 4),
        "tiller_cut_arc_r": round(tiller_cut_arc_r, 4) if tiller_cut_arc_r is not None else None,
        "tiller_cut_d_aft": round(tiller_cut_d_aft, 4) if tiller_cut_d_aft is not None else None,
        "tiller_installed_r": round(tiller_installed_r, 4) if tiller_installed_r is not None else None,
        "tiller_hole_margin": round(tiller_hole_margin, 4) if tiller_hole_margin is not None else None,
        "require_tiller_cut": True,
    }


def extract_lesson2_geometry(root: ET.Element) -> dict[str, Any]:
    """Extract live Lesson 2 lid band, ear hole margins (curved or polygonal), and torque vectors."""
    prims = _collect_svg_primitives(root)
    shapes = prims["shapes"]
    rects = prims["rects"]
    circles = prims["circles"]
    lines = prims["lines"]
    arrows = prims["arrows"]

    v_divs = [
        ln["x1"]
        for ln in lines
        if abs(ln["x1"] - ln["x2"]) < 0.2
        and min(ln["y1"], ln["y2"]) < 35.0
        and max(ln["y1"], ln["y2"]) > 160.0
        and 100.0 < ln["x1"] < 180.0
    ]
    div_x = v_divs[0] if v_divs else 144.0
    h_divs = [
        ln["y1"]
        for ln in lines
        if abs(ln["y1"] - ln["y2"]) < 0.2
        and min(ln["x1"], ln["x2"]) < 25.0
        and max(ln["x1"], ln["x2"]) <= div_x + 2.0
        and 110.0 < ln["y1"] < 155.0
    ]
    div_y = h_divs[0] if h_divs else 137.0

    # --- Section 1: Side View 1:1 (left of div_x, above div_y) ---
    sec1_balls = [
        c
        for c in circles
        if c["cx"] < div_x
        and 26.0 < c["cy"] < div_y
        and 0.42 <= c["sw"] <= 0.70
        and not c["dash"]
        and _is_white_paint(c["fill"])
        and c["r"] >= 12.0
    ]
    if not sec1_balls:
        raise ValueError("Could not find Ø40 ball circle in Lesson 2 Section 1 Side View")
    ball = max(sec1_balls, key=lambda c: c["r"])
    cx, cy, r_ball = ball["cx"], ball["cy"], ball["r"]
    ball_d = 2.0 * r_ball

    # Extract concentric open & closed lid annular arc bands centered on (cx, cy)
    open_band: dict[str, float] | None = None
    closed_band: dict[str, float] | None = None
    for shp in shapes:
        if shp.el_tag != "path" or not shp.closed:
            continue
        x0, y0, x1, y1 = shp.bbox
        if not (x1 < div_x and y0 > 26.0 and y1 < div_y):
            continue
        arcs = [s for s in shp.segments if isinstance(s, ArcSeg)]
        if len(arcs) != 2:
            continue
        if all(math.hypot(a.center[0] - cx, a.center[1] - cy) <= 0.6 and a.r > r_ball for a in arcs):
            r_in = min(arcs[0].r, arcs[1].r)
            r_out = max(arcs[0].r, arcs[1].r)
            outer_arc = arcs[0] if arcs[0].r >= arcs[1].r else arcs[1]
            # Convert SVG arc start/sweep into math CCW angles [a0, a1] with a1 > a0
            a_p0 = math.degrees(math.atan2(-(outer_arc.p0[1] - cy), outer_arc.p0[0] - cx))
            sweep_deg = math.degrees(outer_arc.da)
            if outer_arc.sweep == 0:
                a0, a1 = a_p0, a_p0 + sweep_deg
            else:
                a1, a0 = a_p0, a_p0 - sweep_deg
            while a0 >= 180.0:
                a0 -= 360.0
                a1 -= 360.0
            while a0 < -180.0:
                a0 += 360.0
                a1 += 360.0
            info = {"r_inner": r_in, "r_outer": r_out, "a0": a0, "a1": a1}
            if shp.dash:
                closed_band = info
            else:
                open_band = info

    if open_band is None or closed_band is None:
        raise ValueError("Could not extract both open and closed concentric lid bands in Lesson 2 Section 1")
    blink_sweep_deg = (open_band["a0"] - closed_band["a0"]) % 360.0
    if blink_sweep_deg > 180.0:
        blink_sweep_deg = 360.0 - blink_sweep_deg

    # Open tail pin in Section 1
    sec1_pins = _find_pins(circles, 0.0, div_x, 26.0, div_y)
    tail_pins = [p for p in sec1_pins if math.hypot(p[0] - cx, p[1] - cy) > 5.0]
    if not tail_pins:
        raise ValueError("Could not find open tail pin in Lesson 2 Section 1")
    tx_open, ty_open = tail_pins[0]
    tail_open_math = (round(tx_open - cx, 4), round(-(ty_open - cy), 4))

    # Rubber band zigzag path starting near open tail pin -> opposite endpoint is fixed anchor
    rubber_anchor_math: tuple[float, float] | None = None
    for shp in shapes:
        if shp.el_tag != "path" or shp.closed or shp.dash or shp.fill not in ("none", ""):
            continue
        x0, y0, x1, y1 = shp.bbox
        if not (x1 < div_x and y0 > 26.0 and y1 < div_y):
            continue
        lsegs = [s for s in shp.segments if isinstance(s, LineSeg)]
        if len(lsegs) < 5 or len(lsegs) != len(shp.segments):
            continue
        p_start, p_end = lsegs[0].p0, lsegs[-1].p1
        if math.hypot(p_start[0] - tx_open, p_start[1] - ty_open) <= 3.5:
            rubber_anchor_math = (round(p_end[0] - cx, 4), round(-(p_end[1] - cy), 4))
            break
        if math.hypot(p_end[0] - tx_open, p_end[1] - ty_open) <= 3.5:
            rubber_anchor_math = (round(p_start[0] - cx, 4), round(-(p_start[1] - cy), 4))
            break
    if rubber_anchor_math is None:
        raise ValueError("Could not find rubber-band zigzag path attached to open tail in Lesson 2 Section 1")

    # Pull thread direction from straight arrow aligned with the pull thread attached to open tail
    thread_force_dir: tuple[float, float] | None = None
    sec1_thread_lines = [
        ln
        for ln in lines
        if not ln["dash"]
        and max(ln["x1"], ln["x2"]) < div_x
        and min(ln["y1"], ln["y2"]) > 26.0
        and max(ln["y1"], ln["y2"]) < div_y
        and (
            math.hypot(ln["x1"] - tx_open, ln["y1"] - ty_open) <= 3.5
            or math.hypot(ln["x2"] - tx_open, ln["y2"] - ty_open) <= 3.5
        )
    ]
    for arr in arrows:
        shp = arr["shape"]
        x0, y0, x1, y1 = shp.bbox
        if not (x1 < div_x and y0 > 26.0 and y1 < div_y):
            continue
        if not all(isinstance(s, LineSeg) for s in shp.segments):
            continue
        a_start = shp.segments[0].p0
        a_end = shp.segments[-1].p1
        near_tail = (
            math.hypot(a_start[0] - tx_open, a_start[1] - ty_open) <= 4.0
            or abs(a_start[0] - tx_open) <= 2.0
            or any(
                point_to_segment_distance(a_start, (ln["x1"], ln["y1"]), (ln["x2"], ln["y2"])) <= 2.0
                for ln in sec1_thread_lines
            )
        )
        if near_tail:
            dx, dy = a_end[0] - a_start[0], a_end[1] - a_start[1]
            if math.hypot(dx, dy) > 1e-6:
                # Convert SVG y-down vector to math y-up vector
                thread_force_dir = (round(dx, 4), round(-dy, 4))
                break
    if thread_force_dir is None and sec1_thread_lines:
        ln = sec1_thread_lines[0]
        if math.hypot(ln["x1"] - tx_open, ln["y1"] - ty_open) <= math.hypot(ln["x2"] - tx_open, ln["y2"] - ty_open):
            dx, dy = ln["x2"] - ln["x1"], ln["y2"] - ln["y1"]
        else:
            dx, dy = ln["x1"] - ln["x2"], ln["y1"] - ln["y2"]
        thread_force_dir = (round(dx, 4), round(-dy, 4))
    if thread_force_dir is None:
        raise ValueError("Could not find pull-thread force arrow in Lesson 2 Section 1")

    # --- Section 2: Cut parts (right of div_x) ---
    # Part F · Lid Band
    band_rects = _dedup_bboxes(
        [
            r
            for r in rects
            if r["x0"] > div_x
            and r["y0"] > 26.0
            and 0.42 <= r["sw"] <= 0.70
            and not r["dash"]
            and _is_white_or_none_paint(r["fill"])
            and r["w"] >= 30.0
            and r["h"] >= 20.0
        ],
        lambda r: (r["x0"], r["y0"], r["x1"], r["y1"]),
    )
    if not band_rects:
        raise ValueError("Could not find Part F lid band rectangle in Lesson 2 Section 2")
    band_r = band_rects[0]
    band_total_w = band_r["w"]
    band_arc_len = band_r["h"]

    # Glue tabs inside Part F
    tab_rects = [
        r
        for r in rects
        if "xhatch" in r["fill"]
        and r["x0"] >= band_r["x0"] - 0.5
        and r["x1"] <= band_r["x1"] + 0.5
        and r["y0"] >= band_r["y0"] - 0.5
        and r["y1"] <= band_r["y1"] + 0.5
    ]
    if tab_rects:
        band_tab_w = min(r["w"] for r in tab_rects)
    else:
        band_folds = [
            ln
            for ln in lines
            if ln["dash"]
            and abs(ln["x1"] - ln["x2"]) < 0.2
            and band_r["x0"] < ln["x1"] < band_r["x1"]
            and min(ln["y1"], ln["y2"]) >= band_r["y0"] - 0.5
            and max(ln["y1"], ln["y2"]) <= band_r["y1"] + 0.5
        ]
        if not band_folds:
            raise ValueError("Could not find lid-band glue tabs or fold lines in Lesson 2 Section 2")
        band_tab_w = min(min(ln["x1"] - band_r["x0"], band_r["x1"] - ln["x1"]) for ln in band_folds)

    # Cut Ears D & E (handles curved <path>, straight-edged <path>, and <polygon> outlines!)
    sec2_holes = [
        c
        for c in circles
        if c["cx"] > div_x
        and 26.0 < c["cy"] < 115.0
        and not c["dash"]
        and 0.28 <= c["sw"] <= 0.55
        and _is_white_or_none_paint(c["fill"])
        and 0.8 <= c["r"] <= 3.0
    ]
    cand_ears: list[Shape2D] = []
    for shp in shapes:
        if shp.el_tag not in ("path", "polygon") or not shp.closed or shp.dash:
            continue
        if not (0.42 <= shp.stroke_width <= 0.70):
            continue
        if not _is_white_or_none_paint(shp.fill):
            continue
        x0, y0, x1, y1 = shp.bbox
        if x0 > div_x and y0 > 26.0 and y1 < 115.0 and (x1 - x0) >= 25.0 and (y1 - y0) >= 25.0:
            cand_ears.append(shp)
    cand_ears = _dedup_bboxes(cand_ears, lambda s: s.bbox)

    ear_pivot_margins: list[float] = []
    ear_tail_margins: list[float] = []
    ear_spacings: list[float] = []
    ear_pivot_ds: list[float] = []
    ear_kinds: set[str] = set()
    for ear_shp in cand_ears:
        x0, y0, x1, y1 = ear_shp.bbox
        eholes = [
            h
            for h in sec2_holes
            if (x0 - 1.0) <= h["cx"] <= (x1 + 1.0) and (y0 - 1.0) <= h["cy"] <= (y1 + 1.0)
        ]
        if len(eholes) != 2:
            continue
        # Larger hole is Ø3.2 slip-fit pivot hole; smaller is Ø2.5 tail hole (tie-break by rightmost)
        eholes.sort(key=lambda h: (h["r"], h["cx"]), reverse=True)
        h_piv, h_tail = eholes[0], eholes[1]
        ear_pivot_ds.append(2.0 * h_piv["r"])
        ear_pivot_margins.append(signed_hole_edge_margin((h_piv["cx"], h_piv["cy"]), h_piv["r"], ear_shp))
        ear_tail_margins.append(signed_hole_edge_margin((h_tail["cx"], h_tail["cy"]), h_tail["r"], ear_shp))
        ear_spacings.append(math.hypot(h_piv["cx"] - h_tail["cx"], h_piv["cy"] - h_tail["cy"]))
        ear_kinds.add(ear_shp.kind)

    if not ear_pivot_margins:
        raise ValueError("Could not find cut ear outlines (D & E) with pivot/tail holes in Lesson 2 Section 2")

    return {
        "ball_d": round(ball_d, 4),
        "lid_r_inner": round(open_band["r_inner"], 4),
        "lid_r_outer": round(open_band["r_outer"], 4),
        "open_a0_deg": round(open_band["a0"], 4),
        "open_a1_deg": round(open_band["a1"], 4),
        "closed_a0_deg": round(closed_band["a0"], 4),
        "closed_a1_deg": round(closed_band["a1"], 4),
        "blink_sweep_deg": round(blink_sweep_deg, 4),
        "band_total_w": round(band_total_w, 4),
        "band_arc_len": round(band_arc_len, 4),
        "band_tab_w": round(band_tab_w, 4),
        "tail_open_math": tail_open_math,
        "rubber_anchor_math": rubber_anchor_math,
        "rubber_force_dir": None,
        "thread_anchor_math": None,
        "thread_force_dir": thread_force_dir,
        "ear_pivot_margin_mm": round(min(ear_pivot_margins), 4),
        "ear_tail_margin_mm": round(min(ear_tail_margins), 4),
        "ear_shape_kind": "/".join(sorted(ear_kinds)),
        "ear_hole_spacing_mm": round(sum(ear_spacings) / len(ear_spacings), 4),
        "ear_pivot_hole_d_mm": round(min(ear_pivot_ds), 4),
    }


def run_kinematic_suite(include_legacy: bool = False) -> list[SectionResult]:
    results: list[SectionResult] = []

    # 1. Live active sheet_*.py blueprints (geometry extracted dynamically, zero v1 constants)
    live_specs = (
        (
            "Lesson 0 · cardboard-four-bar",
            "sheet_cardboard_four_bar",
            "cardboard-four-bar",
            extract_lesson0_geometry,
            validate_lesson0_four_bar,
        ),
        (
            "Lesson 1 · cardboard-hand-eye",
            "sheet_cardboard_hand_eye",
            "cardboard-hand-eye",
            extract_lesson1_geometry,
            validate_lesson1_hand_eye,
        ),
        (
            "Lesson 2 · cardboard-blink-lid",
            "sheet_cardboard_blink_lid",
            "cardboard-blink-lid",
            extract_lesson2_geometry,
            validate_lesson2_blink_lid,
        ),
    )
    for title_prefix, mod_name, svg_name, extractor, validator in live_specs:
        for paper in ("letter", "a4"):
            try:
                root, src_label = _load_live_sheet_root(mod_name, svg_name, paper=paper)
                params = extractor(root)
                results.append(validator(src_label, **params))
            except Exception as exc:
                err_sec = SectionResult(f"{title_prefix} ({mod_name}.py [{paper}])")
                err_sec.add("Live geometry extraction", "FAIL", f"Extraction error: {exc}")
                results.append(err_sec)

    # 2. Optional legacy gen.py audit (--include-legacy)
    if include_legacy:
        results.append(validate_lesson0_four_bar("gen.py"))
        results.append(validate_lesson1_hand_eye("gen.py"))
        piv_m, tail_m = compute_gen_py_ear_margins()
        results.append(
            validate_lesson2_blink_lid(
                "gen.py",
                ear_pivot_margin_mm=piv_m,
                ear_tail_margin_mm=tail_m,
            )
        )

    return results


# ---------------------------------------------------------------------------
# LAYER B: SVG PRINT & MONOCHROME LINT GATE
# ---------------------------------------------------------------------------
ALLOWED_PAINTS = {
    "none",
    "transparent",
    "currentcolor",
    "inherit",
    "#000",
    "#000000",
    "#fff",
    "#ffffff",
    "black",
    "white",
}
PAINT_ATTRS = ("fill", "stroke", "stop-color", "flood-color", "lighting-color", "color")
OPACITY_ATTRS = ("opacity", "fill-opacity", "stroke-opacity", "stop-opacity")

Mat2D = tuple[float, float, float, float, float, float]  # (a, b, c, d, e, f)
IDENTITY: Mat2D = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def mat_mul(m1: Mat2D, m2: Mat2D) -> Mat2D:
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1,
    )


def mat_apply(m: Mat2D, x: float, y: float) -> tuple[float, float]:
    a, b, c, d, e, f = m
    return (a * x + c * y + e, b * x + d * y + f)


def parse_transform(spec: str | None) -> Mat2D:
    if not spec:
        return IDENTITY
    m = IDENTITY
    for name, args_str in re.findall(r"([a-zA-Z]+)\s*\(([^)]*)\)", spec):
        nums = [float(v) for v in re.findall(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", args_str)]
        op = name.lower()
        t = IDENTITY
        if op == "translate":
            tx = nums[0] if nums else 0.0
            ty = nums[1] if len(nums) > 1 else 0.0
            t = (1.0, 0.0, 0.0, 1.0, tx, ty)
        elif op == "scale":
            sx = nums[0] if nums else 1.0
            sy = nums[1] if len(nums) > 1 else sx
            t = (sx, 0.0, 0.0, sy, 0.0, 0.0)
        elif op == "rotate":
            ang = math.radians(nums[0] if nums else 0.0)
            ca, sa = math.cos(ang), math.sin(ang)
            if len(nums) >= 3:
                cx, cy = nums[1], nums[2]
                t = mat_mul(
                    mat_mul((1.0, 0.0, 0.0, 1.0, cx, cy), (ca, sa, -sa, ca, 0.0, 0.0)),
                    (1.0, 0.0, 0.0, 1.0, -cx, -cy),
                )
            else:
                t = (ca, sa, -sa, ca, 0.0, 0.0)
        elif op == "matrix" and len(nums) >= 6:
            t = (nums[0], nums[1], nums[2], nums[3], nums[4], nums[5])
        elif op == "skewx" and nums:
            t = (1.0, 0.0, math.tan(math.radians(nums[0])), 1.0, 0.0, 0.0)
        elif op == "skewy" and nums:
            t = (1.0, math.tan(math.radians(nums[0])), 0.0, 1.0, 0.0, 0.0)
        m = mat_mul(m, t)
    return m


def parse_style_attr(style_str: str | None) -> dict[str, str]:
    out: dict[str, str] = {}
    if not style_str:
        return out
    for part in style_str.split(";"):
        if ":" in part:
            k, v = part.split(":", 1)
            out[k.strip().lower()] = v.strip()
    return out


def parse_float_attr(val: str | None) -> float | None:
    if val is None:
        return None
    m = re.match(r"^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)", val)
    return float(m.group(1)) if m else None


def is_monochrome_paint(val: str) -> bool:
    v = val.strip().lower()
    if v in ALLOWED_PAINTS:
        return True
    if v.startswith("url(#"):
        return True
    return False


def local_tag(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def estimate_text_width(text_str: str, font_size: float, font_family: str, font_weight: str) -> float:
    is_mono = "mono" in font_family.lower() or "courier" in font_family.lower()
    bold_factor = 1.05 if font_weight in ("700", "800", "900", "bold") else 1.0
    if is_mono:
        return len(text_str) * font_size * 0.60 * bold_factor
    narrow = set("ilI1.,:;'|!· ")
    wide = set("MWmw@#%&")
    total = 0.0
    for ch in text_str:
        if ch in narrow:
            total += 0.30
        elif ch in wide:
            total += 0.78
        elif ch.isupper():
            total += 0.62
        else:
            total += 0.52
    return total * font_size * bold_factor


def obb_overlap_depth(poly1: list[tuple[float, float]], poly2: list[tuple[float, float]]) -> float:
    """Separating Axis Theorem overlap depth for two convex 2D quads (0.0 if separated)."""
    min_overlap = float("inf")
    for poly in (poly1, poly2):
        for i in range(len(poly)):
            p1 = poly[i]
            p2 = poly[(i + 1) % len(poly)]
            ex, ey = p2[0] - p1[0], p2[1] - p1[1]
            elen = math.hypot(ex, ey)
            if elen < 1e-12:
                continue
            nx, ny = -ey / elen, ex / elen
            proj1 = [pt[0] * nx + pt[1] * ny for pt in poly1]
            proj2 = [pt[0] * nx + pt[1] * ny for pt in poly2]
            overlap = min(max(proj1), max(proj2)) - max(min(proj1), min(proj2))
            if overlap <= 0.0:
                return 0.0
            if overlap < min_overlap:
                min_overlap = overlap
    return min_overlap


def try_playwright_text_overlaps(
    svg_path: Path, page_w: float = LETTER_W_MM, page_h: float = LETTER_H_MM
) -> list[str] | None:
    """Use Playwright getBoundingClientRect() if available; return None if unavailable."""
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception:
        return None
    try:
        svg_text = svg_path.read_text(encoding="utf-8")
        html = (
            "<!doctype html><html><body style='margin:0;padding:0'>"
            f"{svg_text}</body></html>"
        )
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1600, "height": 1200})
            page.set_content(html)
            boxes = page.evaluate(
                f"""() => {{
                    const svg = document.querySelector('svg');
                    const sb = svg.getBoundingClientRect();
                    const sx = {page_w} / sb.width;
                    const sy = {page_h} / sb.height;
                    return Array.from(svg.querySelectorAll('text')).map(el => {{
                        const r = el.getBoundingClientRect();
                        return {{
                            text: (el.textContent || '').trim(),
                            x0: (r.left - sb.left) * sx,
                            y0: (r.top - sb.top) * sy,
                            x1: (r.right - sb.left) * sx,
                            y1: (r.bottom - sb.top) * sy,
                        }};
                    }}).filter(b => b.text.length > 0);
                }}"""
            )
            browser.close()
        overlaps: list[str] = []
        for i in range(len(boxes)):
            a = boxes[i]
            for j in range(i + 1, len(boxes)):
                b = boxes[j]
                ox = min(a["x1"], b["x1"]) - max(a["x0"], b["x0"])
                oy = min(a["y1"], b["y1"]) - max(a["y0"], b["y0"])
                if ox > 0.25 and oy > 0.25:
                    overlaps.append(
                        f"'{a['text']}' ({a['x0']:.1f},{a['y0']:.1f}) overlaps "
                        f"'{b['text']}' ({b['x0']:.1f},{b['y0']:.1f}) by {ox:.2f}×{oy:.2f} mm"
                    )
        return overlaps
    except Exception:
        return None


def detect_scale_bars(root: ET.Element) -> list[dict[str, Any]]:
    """Find contiguous horizontal alternating-fill scale bar rect groups."""
    rects: list[dict[str, Any]] = []

    def walk(el: ET.Element, mat: Mat2D) -> None:
        m = mat_mul(mat, parse_transform(el.attrib.get("transform")))
        if local_tag(el.tag) == "rect":
            x = parse_float_attr(el.attrib.get("x")) or 0.0
            y = parse_float_attr(el.attrib.get("y")) or 0.0
            w = parse_float_attr(el.attrib.get("width"))
            h = parse_float_attr(el.attrib.get("height"))
            fill = (el.attrib.get("fill") or "").strip().lower()
            if w is not None and h is not None and 1.0 <= h <= 6.0 and 2.0 <= w <= 50.0:
                x0, y0 = mat_apply(m, x, y)
                x1, y1 = mat_apply(m, x + w, y + h)
                rects.append(
                    {
                        "x0": min(x0, x1),
                        "x1": max(x0, x1),
                        "y0": min(y0, y1),
                        "h": abs(y1 - y0),
                        "w": abs(x1 - x0),
                        "fill": fill,
                    }
                )
        for child in el:
            walk(child, m)

    walk(root, IDENTITY)

    # Group rects with identical (y0, h) within 0.05 mm
    groups: list[list[dict[str, Any]]] = []
    for r in rects:
        placed = False
        for g in groups:
            if abs(g[0]["y0"] - r["y0"]) <= 0.05 and abs(g[0]["h"] - r["h"]) <= 0.05:
                g.append(r)
                placed = True
                break
        if not placed:
            groups.append([r])

    bars: list[dict[str, Any]] = []
    for g in groups:
        if len(g) < 2:
            continue
        g.sort(key=lambda r: r["x0"])
        # Split into contiguous horizontal runs where next x0 == prev x1
        run = [g[0]]
        runs = []
        for r in g[1:]:
            if abs(r["x0"] - run[-1]["x1"]) <= 0.15:
                run.append(r)
            else:
                runs.append(run)
                run = [r]
        runs.append(run)

        for rset in runs:
            if len(rset) < 2:
                continue
            fills = [r["fill"] for r in rset]
            alternates = all(fills[i] != fills[i + 1] for i in range(len(fills) - 1))
            if alternates:
                total_w = rset[-1]["x1"] - rset[0]["x0"]
                bars.append(
                    {
                        "x0": round(rset[0]["x0"], 2),
                        "y0": round(rset[0]["y0"], 2),
                        "segments": len(rset),
                        "segment_w_mm": round(rset[0]["w"], 2),
                        "total_w_mm": round(total_w, 3),
                    }
                )
    return bars


def validate_svg_file(svg_path: Path, paper: str = "letter") -> SectionResult:
    spec = PAPER_SPECS[paper]
    page_w: float = spec["w"]
    page_h: float = spec["h"]
    margin: float = spec["margin"]
    paper_label: str = spec["label"]
    res = SectionResult(f"SVG Lint · {svg_path.name} ({paper_label})")

    # 1. Valid XML
    try:
        raw_text = svg_path.read_text(encoding="utf-8")
        tree = ET.parse(svg_path)
        root = tree.getroot()
    except ET.ParseError as exc:
        res.add("Valid XML", "FAIL", f"XML parse error: {exc}")
        return res
    res.add("Valid XML", "PASS", f"Parsed cleanly ({svg_path.stat().st_size} bytes).")

    # 2. True 1:1 paper landscape scale
    w_attr = (root.attrib.get("width") or "").strip()
    h_attr = (root.attrib.get("height") or "").strip()
    vb_attr = (root.attrib.get("viewBox") or "").strip()
    vb_nums = [float(v) for v in re.findall(r"[-+]?(?:\d+\.?\d*|\.\d+)", vb_attr)]
    scale_ok = (
        w_attr == spec["w_attr"]
        and h_attr == spec["h_attr"]
        and len(vb_nums) == 4
        and all(
            math.isclose(a, b, abs_tol=1e-6)
            for a, b in zip(vb_nums, (0.0, 0.0, page_w, page_h))
        )
    )
    res.metrics["page_attributes"] = {
        "paper": paper,
        "width": w_attr,
        "height": h_attr,
        "viewBox": vb_attr,
    }
    if scale_ok:
        res.add(
            f"True 1:1 {paper_label} scale",
            "PASS",
            f'width="{w_attr}", height="{h_attr}", viewBox="{vb_attr}".',
        )
    else:
        exp_vb = f"0 0 {spec['w_attr'][:-2]} {spec['h_attr'][:-2]}"
        res.add(
            f"True 1:1 {paper_label} scale",
            "FAIL",
            f'Expected width="{spec["w_attr"]}" height="{spec["h_attr"]}" viewBox="{exp_vb}"; '
            f'got width="{w_attr}" height="{h_attr}" viewBox="{vb_attr}".',
        )

    # 3. Pure monochrome (#000/#fff only, opacity >= 1) + 4. font-size + 5. text boxes
    bad_paints: list[str] = []
    bad_opacities: list[str] = []
    small_fonts: list[str] = []
    out_of_page: list[str] = []
    out_of_frame: list[str] = []
    text_boxes: list[dict[str, Any]] = []

    def walk(
        el: ET.Element,
        mat: Mat2D,
        inh_font_size: float | None,
        inh_font_family: str,
        inh_font_weight: str,
    ) -> None:
        tag = local_tag(el.tag)
        m = mat_mul(mat, parse_transform(el.attrib.get("transform")))
        style_map = parse_style_attr(el.attrib.get("style"))

        # Monochrome paint check
        for attr in PAINT_ATTRS:
            val = el.attrib.get(attr) or style_map.get(attr)
            if val is not None and not is_monochrome_paint(val):
                bad_paints.append(f"<{tag} {attr}={val!r}>")

        # Opacity check
        for attr in OPACITY_ATTRS:
            val = el.attrib.get(attr) or style_map.get(attr)
            if val is not None:
                fval = parse_float_attr(val)
                if fval is not None and fval < 1.0 - 1e-9:
                    bad_opacities.append(f"<{tag} {attr}={val!r}>")

        # Font inheritance
        fs = parse_float_attr(el.attrib.get("font-size") or style_map.get("font-size"))
        cur_fs = fs if fs is not None else inh_font_size
        cur_ff = el.attrib.get("font-family") or style_map.get("font-family") or inh_font_family
        cur_fw = str(el.attrib.get("font-weight") or style_map.get("font-weight") or inh_font_weight)

        if tag == "text":
            txt = "".join(el.itertext()).strip()
            x = parse_float_attr(el.attrib.get("x")) or 0.0
            y = parse_float_attr(el.attrib.get("y")) or 0.0
            anchor = (el.attrib.get("text-anchor") or style_map.get("text-anchor") or "start").strip().lower()

            if cur_fs is None:
                small_fonts.append(f"'{txt}' at ({x:.1f},{y:.1f}) missing font-size")
            elif cur_fs < MIN_FONT_MM - 1e-9:
                gx, gy = mat_apply(m, x, y)
                small_fonts.append(f"'{txt}' font-size={cur_fs:.2f} mm at ({gx:.1f},{gy:.1f})")

            if txt and cur_fs is not None:
                w = estimate_text_width(txt, cur_fs, cur_ff, cur_fw)
                if anchor == "middle":
                    lx0, lx1 = x - w / 2.0, x + w / 2.0
                elif anchor == "end":
                    lx0, lx1 = x - w, x
                else:
                    lx0, lx1 = x, x + w
                ly0 = y - 0.76 * cur_fs
                ly1 = y + 0.18 * cur_fs
                corners = [
                    mat_apply(m, lx0, ly0),
                    mat_apply(m, lx1, ly0),
                    mat_apply(m, lx1, ly1),
                    mat_apply(m, lx0, ly1),
                ]
                xs = [c[0] for c in corners]
                ys = [c[1] for c in corners]
                bx0, bx1, by0, by1 = min(xs), max(xs), min(ys), max(ys)
                text_boxes.append(
                    {
                        "text": txt,
                        "corners": corners,
                        "aabb": (bx0, by0, bx1, by1),
                        "font_size": cur_fs,
                    }
                )
                if bx0 < 0.0 or bx1 > page_w or by0 < 0.0 or by1 > page_h:
                    out_of_page.append(
                        f"'{txt}' bbox=({bx0:.1f},{by0:.1f})..({bx1:.1f},{by1:.1f})"
                    )
                elif (
                    bx0 < margin - 0.2
                    or bx1 > page_w - margin + 0.2
                    or by0 < margin - 0.2
                    or by1 > page_h - margin + 0.2
                ):
                    out_of_frame.append(
                        f"'{txt}' bbox=({bx0:.1f},{by0:.1f})..({bx1:.1f},{by1:.1f})"
                    )

        for child in el:
            walk(child, m, cur_fs, cur_ff, cur_fw)

    walk(root, IDENTITY, None, "", "400")

    # Also verify ALL non-background vector geometry (borders, parts, lines, circles) stays inside printable margin
    prims = _collect_svg_primitives(root)
    geom_oob: list[str] = []
    min_gx, min_gy, max_gx, max_gy = page_w, page_h, 0.0, 0.0
    for shp in prims["shapes"]:
        x0, y0, x1, y1 = shp.bbox
        # Skip full-page white background rect
        if (
            shp.el_tag == "rect"
            and math.isclose(x0, 0.0, abs_tol=0.1)
            and math.isclose(y0, 0.0, abs_tol=0.1)
            and math.isclose(x1, page_w, abs_tol=0.1)
            and math.isclose(y1, page_h, abs_tol=0.1)
            and shp.stroke_width <= 0.01
        ):
            continue
        min_gx, min_gy = min(min_gx, x0), min(min_gy, y0)
        max_gx, max_gy = max(max_gx, x1), max(max_gy, y1)
        if x0 < margin - 0.15 or x1 > page_w - margin + 0.15 or y0 < margin - 0.15 or y1 > page_h - margin + 0.15:
            geom_oob.append(f"<{shp.el_tag}> ({x0:.1f},{y0:.1f})..({x1:.1f},{y1:.1f})")
    for ln in prims["lines"]:
        x0, x1 = min(ln["x1"], ln["x2"]), max(ln["x1"], ln["x2"])
        y0, y1 = min(ln["y1"], ln["y2"]), max(ln["y1"], ln["y2"])
        min_gx, min_gy = min(min_gx, x0), min(min_gy, y0)
        max_gx, max_gy = max(max_gx, x1), max(max_gy, y1)
        if x0 < margin - 0.15 or x1 > page_w - margin + 0.15 or y0 < margin - 0.15 or y1 > page_h - margin + 0.15:
            geom_oob.append(f"<line> ({x0:.1f},{y0:.1f})..({x1:.1f},{y1:.1f})")
    for c in prims["circles"]:
        x0, x1 = c["cx"] - c["r"], c["cx"] + c["r"]
        y0, y1 = c["cy"] - c["r"], c["cy"] + c["r"]
        min_gx, min_gy = min(min_gx, x0), min(min_gy, y0)
        max_gx, max_gy = max(max_gx, x1), max(max_gy, y1)
        if x0 < margin - 0.15 or x1 > page_w - margin + 0.15 or y0 < margin - 0.15 or y1 > page_h - margin + 0.15:
            geom_oob.append(f"<circle> ({x0:.1f},{y0:.1f})..({x1:.1f},{y1:.1f})")

    res.metrics["text_count"] = len(text_boxes)
    res.metrics["non_mono_paint_count"] = len(bad_paints)
    res.metrics["opacity_lt_1_count"] = len(bad_opacities)
    res.metrics["small_font_count"] = len(small_fonts)
    res.metrics["geometry_bounds_mm"] = {
        "x0": round(min_gx, 2),
        "y0": round(min_gy, 2),
        "x1": round(max_gx, 2),
        "y1": round(max_gy, 2),
    }

    if not bad_paints and not bad_opacities:
        res.add("Pure monochrome (#000/#fff, opacity=1)", "PASS", "All fills/strokes are #000/#fff and opacity=1.")
    else:
        parts = []
        if bad_paints:
            uniq = sorted(set(bad_paints))
            parts.append(f"{len(bad_paints)} non-mono paint(s): {', '.join(uniq[:6])}" + (" ..." if len(uniq) > 6 else ""))
        if bad_opacities:
            uniq_o = sorted(set(bad_opacities))
            parts.append(f"{len(bad_opacities)} opacity<1 attr(s): {', '.join(uniq_o[:6])}")
        res.add("Pure monochrome (#000/#fff, opacity=1)", "FAIL", "; ".join(parts))

    if not small_fonts:
        min_fs = min((tb["font_size"] for tb in text_boxes), default=0.0)
        res.add("Minimum font size (>= 2.2 mm)", "PASS", f"Smallest <text> is {min_fs:.2f} mm across {len(text_boxes)} elements.")
    else:
        res.add(
            "Minimum font size (>= 2.2 mm)",
            "FAIL",
            f"{len(small_fonts)} <text> element(s) < 2.2 mm: "
            + "; ".join(small_fonts[:6])
            + (f" (+{len(small_fonts)-6} more)" if len(small_fonts) > 6 else ""),
        )

    bounds_str = f"[{margin:.1f}..{page_w - margin:.1f}, {margin:.1f}..{page_h - margin:.1f}] mm"
    if not out_of_page and not out_of_frame and not geom_oob:
        res.add(
            f"Printable margin bounds ({paper_label})",
            "PASS",
            f"All {len(text_boxes)} <text> boxes & all vector geometry inside {bounds_str} "
            f"(actual geom [{min_gx:.1f}..{max_gx:.1f}, {min_gy:.1f}..{max_gy:.1f}] mm).",
        )
    else:
        detail_parts = []
        if out_of_page:
            detail_parts.append(f"{len(out_of_page)} text outside page: {'; '.join(out_of_page[:4])}")
        if out_of_frame:
            detail_parts.append(f"{len(out_of_frame)} text outside {margin:.1f} mm margin: {'; '.join(out_of_frame[:4])}")
        if geom_oob:
            detail_parts.append(f"{len(geom_oob)} geometry outside {margin:.1f} mm margin: {'; '.join(geom_oob[:4])}")
        res.add(f"Printable margin bounds ({paper_label})", "FAIL", "; ".join(detail_parts))

    # 6. Text-to-text overlaps (Playwright if installed, else exact rotated OBB SAT)
    pw_overlaps = try_playwright_text_overlaps(svg_path, page_w, page_h)
    if pw_overlaps is not None:
        overlap_method = "Playwright DOM getBoundingClientRect()"
        overlaps = pw_overlaps
    else:
        overlap_method = "geometric rotated OBB (SAT)"
        overlaps = []
        for i in range(len(text_boxes)):
            a = text_boxes[i]
            ax0, ay0, ax1, ay1 = a["aabb"]
            for j in range(i + 1, len(text_boxes)):
                b = text_boxes[j]
                bx0, by0, bx1, by1 = b["aabb"]
                # Fast AABB reject
                if ax1 <= bx0 + 0.2 or bx1 <= ax0 + 0.2 or ay1 <= by0 + 0.2 or by1 <= ay0 + 0.2:
                    continue
                depth = obb_overlap_depth(a["corners"], b["corners"])
                if depth > 0.25:
                    overlaps.append(
                        f"'{a['text']}' ({ax0:.1f},{ay0:.1f}) <-> '{b['text']}' ({bx0:.1f},{by0:.1f}) "
                        f"[penetration {depth:.2f} mm]"
                    )
    res.metrics["text_overlap_method"] = overlap_method
    res.metrics["text_overlap_count"] = len(overlaps)
    if not overlaps:
        res.add(f"Text-to-text overlaps ({overlap_method})", "PASS", "Zero text overlaps detected.")
    else:
        res.add(
            f"Text-to-text overlaps ({overlap_method})",
            "FAIL",
            f"{len(overlaps)} overlap(s): "
            + "; ".join(overlaps[:5])
            + (f" (+{len(overlaps)-5} more)" if len(overlaps) > 5 else ""),
        )

    # 7. 100.0 mm calibration scale bar check
    bars = detect_scale_bars(root)
    res.metrics["detected_scale_bars"] = bars
    matching_100 = [b for b in bars if abs(b["total_w_mm"] - TARGET_SCALE_BAR_MM) <= 0.05]
    if matching_100:
        b0 = matching_100[0]
        res.add(
            "100.0 mm calibration scale bar",
            "PASS",
            f"Found {b0['total_w_mm']:.1f} mm scale bar ({b0['segments']} × {b0['segment_w_mm']:.1f} mm "
            f"at x={b0['x0']:.1f}, y={b0['y0']:.1f}).",
        )
    elif bars:
        b0 = max(bars, key=lambda b: b["total_w_mm"])
        res.add(
            "100.0 mm calibration scale bar",
            "FAIL",
            f"Found {b0['total_w_mm']:.1f} mm scale bar ({b0['segments']} × {b0['segment_w_mm']:.1f} mm "
            f"at x={b0['x0']:.1f}, y={b0['y0']:.1f}), expected {TARGET_SCALE_BAR_MM:.1f} mm.",
        )
    else:
        res.add(
            "100.0 mm calibration scale bar",
            "FAIL",
            "No alternating calibration scale bar detected.",
        )

    # 8. Adaptive light/dark mode stylesheet + @page print size check
    check_adaptive_dark_mode(root, res, expected_page_css=spec["page_css"])

    # 9. Paper-size label & metadata hygiene
    forbidden_hits = re.findall(spec["forbidden_size_re"], raw_text, flags=re.IGNORECASE)
    has_required = spec["required_size_token"].lower() in raw_text.lower()
    if not forbidden_hits and has_required:
        res.add(
            f"Paper-size labels ({paper_label})",
            "PASS",
            f"Contains '{spec['required_size_token']}' and zero stale '{spec['forbidden_size_label']}' strings.",
        )
    else:
        errs = []
        if forbidden_hits:
            errs.append(f"found {len(forbidden_hits)} stale '{spec['forbidden_size_label']}' string(s)")
        if not has_required:
            errs.append(f"missing '{spec['required_size_token']}' label")
        res.add(f"Paper-size labels ({paper_label})", "FAIL", "; ".join(errs))

    return res


def check_adaptive_dark_mode(
    root: ET.Element,
    res: SectionResult,
    expected_page_css: str | None = None,
    dark_sibling: Path | None = None,
) -> None:
    """Verify embedded <style> dark-mode strategy and @media print #000/#fff lock (+ @page when required)."""
    css_chunks = ["".join(el.itertext()) for el in root.iter() if local_tag(el.tag) == "style"]
    css = "\n".join(css_chunks)
    has_media = bool(re.search(r"@media\s+screen\s+and\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)", css))
    has_print = bool(re.search(r"@media\s+print\s*\{", css))
    print_idx = css.find("@media print")
    print_blk = css[print_idx:] if print_idx >= 0 else ""
    print_has_upper_fff = "#FFF" in print_blk and "#FFFFFF" in print_blk
    print_has_text_lock = bool(re.search(r"text:not\(\[fill\]\)\s*\{\s*fill\s*:\s*#000", print_blk))

    if dark_sibling is not None and dark_sibling.exists() and not has_media:
        dark_root = ET.parse(dark_sibling).getroot()
        dark_css = "\n".join("".join(el.itertext()) for el in dark_root.iter() if local_tag(el.tag) == "style")
        dark_has_media = bool(re.search(r"prefers-color-scheme\s*:\s*dark", dark_css))
        dark_has_surface = "#1e1e2e" in dark_css.lower()
        dark_has_ink = "#cdd6f4" in dark_css.lower()
        dark_print_idx = dark_css.find("@media print")
        dark_print_blk = dark_css[dark_print_idx:] if dark_print_idx >= 0 else ""
        dark_print_ok = (
            dark_print_idx >= 0
            and "#FFF" in dark_print_blk
            and "#FFFFFF" in dark_print_blk
            and bool(re.search(r"text:not\(\[fill\]\)\s*\{\s*fill\s*:\s*#000", dark_print_blk))
        )
        light_print_ok = has_print and print_has_upper_fff and print_has_text_lock
        res.metrics["adaptive_dark_mode"] = {
            "mode": "static-light-dark-pair",
            "dark_sibling": dark_sibling.name,
            "light_no_media_query": not has_media,
            "dark_no_media_query": not dark_has_media,
            "dark_has_surface_1e1e2e": dark_has_surface,
            "dark_has_ink_cdd6f4": dark_has_ink,
            "has_print_lock": light_print_ok and dark_print_ok,
        }
        if not has_media and not dark_has_media and dark_has_surface and dark_has_ink and light_print_ok and dark_print_ok:
            res.add(
                "Adaptive dark mode & print lock CSS",
                "PASS",
                f"Static light/dark pair ({dark_sibling.name} baked #1e1e2e/#cdd6f4, zero prefers-color-scheme media) + @media print lock present.",
            )
        else:
            issues = []
            if has_media:
                issues.append("light SVG still contains prefers-color-scheme: dark")
            if dark_has_media:
                issues.append(f"{dark_sibling.name} still contains prefers-color-scheme: dark")
            if not dark_has_surface:
                issues.append(f"{dark_sibling.name} missing #1e1e2e paper token")
            if not dark_has_ink:
                issues.append(f"{dark_sibling.name} missing #cdd6f4 ink token")
            if not light_print_ok:
                issues.append("light SVG missing @media print lock")
            if not dark_print_ok:
                issues.append(f"{dark_sibling.name} missing @media print lock")
            res.add("Adaptive dark mode & print lock CSS", "FAIL", "; ".join(issues))
        return

    has_surface = "#1e1e2e" in css.lower()
    has_ink = "#cdd6f4" in css.lower()
    page_ok = True
    if expected_page_css:
        page_pat = r"@page\s*\{\s*size\s*:\s*" + re.escape(expected_page_css) + r"\s*;\s*margin\s*:\s*0\s*;\s*\}"
        page_ok = bool(re.search(page_pat, css, flags=re.IGNORECASE))
    res.metrics["adaptive_dark_mode"] = {
        "has_style_tag": bool(css_chunks),
        "has_media_query": has_media,
        "has_surface_1e1e2e": has_surface,
        "has_ink_cdd6f4": has_ink,
        "has_print_lock": has_print and print_has_upper_fff and print_has_text_lock,
        "has_page_rule": page_ok,
    }
    if has_media and has_surface and has_ink and has_print and print_has_upper_fff and print_has_text_lock and page_ok:
        page_note = f" + @page {{ size: {expected_page_css}; margin: 0; }}" if expected_page_css else ""
        res.add(
            "Adaptive dark mode & print lock CSS",
            "PASS",
            f"@media screen dark (#1e1e2e/#cdd6f4) + @media print (#fff/#000, #FFF/#FFFFFF, text:not([fill])){page_note} present.",
        )
    else:
        missing = []
        if not css_chunks:
            missing.append("<style> element")
        if not has_media:
            missing.append("@media screen and (prefers-color-scheme: dark)")
        if not has_surface:
            missing.append("#1e1e2e paper token")
        if not has_ink:
            missing.append("#cdd6f4 ink token")
        if not has_print:
            missing.append("@media print block")
        if not print_has_upper_fff:
            missing.append("uppercase #FFF/#FFFFFF print selectors")
        if not print_has_text_lock:
            missing.append("@media print text:not([fill]){fill:#000;}")
        if expected_page_css and not page_ok:
            missing.append(f"@page {{ size: {expected_page_css}; margin: 0; }}")
        res.add("Adaptive dark mode & print lock CSS", "FAIL", "Missing: " + ", ".join(missing))


def check_fig01_cornea_clearance(root: ET.Element, res: SectionResult) -> None:
    """Verify FIG 01 cornea outer dome apex <= R_eye (zero collision with concentric R_lid_in)."""
    prims = _collect_svg_primitives(root)
    shapes = prims["shapes"]

    sclera_cx = sclera_cy = r_eye_px = r_lid_in_px = None
    for shp in shapes:
        if shp.el_tag != "path" or not shp.closed or shp.dash:
            continue
        arcs = [s for s in shp.segments if isinstance(s, ArcSeg)]
        if len(arcs) != 2:
            continue
        if "hatch45" in shp.fill:
            r_eye_px = max(a.r for a in arcs)
            outer_a = max(arcs, key=lambda a: a.r)
            sclera_cx, sclera_cy = outer_a.center
        elif "hatch135" in shp.fill:
            r_lid_in_px = min(a.r for a in arcs)

    if sclera_cx is None or r_eye_px is None or r_lid_in_px is None:
        res.add("FIG 01 cornea apex <= R_eye (zero lid collision)", "FAIL", "Could not extract sclera and lid arcs.")
        return

    # Find outer cornea arc: open non-dashed path on +X front of sclera with sw >= 1.5
    cornea_arc: ArcSeg | None = None
    for shp in shapes:
        if shp.el_tag != "path" or shp.closed or shp.dash or shp.stroke_width < 1.5:
            continue
        arcs = [s for s in shp.segments if isinstance(s, ArcSeg)]
        if len(arcs) != 1:
            continue
        a = arcs[0]
        if a.p0[0] > sclera_cx and a.p1[0] > sclera_cx:
            cornea_arc = a
            break

    if cornea_arc is None:
        res.add("FIG 01 cornea apex <= R_eye (zero lid collision)", "FAIL", "Could not extract outer cornea dome arc.")
        return

    pts = _discretize_arc(cornea_arc, step_deg=1.0)
    max_cornea_r_px = max(math.hypot(px - sclera_cx, py - sclera_cy) for px, py in pts)
    scale_px_per_mm = r_eye_px / 15.0
    cornea_apex_mm = max_cornea_r_px / scale_px_per_mm
    r_eye_mm = 15.0
    r_lid_in_mm = r_lid_in_px / scale_px_per_mm
    clearance_mm = r_lid_in_mm - cornea_apex_mm
    res.metrics["fig01_cornea_clearance"] = {
        "cornea_apex_r_mm": round(cornea_apex_mm, 3),
        "r_eye_mm": round(r_eye_mm, 3),
        "r_lid_in_mm": round(r_lid_in_mm, 3),
        "radial_clearance_mm": round(clearance_mm, 3),
    }
    if cornea_apex_mm <= r_eye_mm + 0.05 and clearance_mm >= 0.5:
        res.add(
            "FIG 01 cornea apex <= R_eye (zero lid collision)",
            "PASS",
            f"Cornea apex R={cornea_apex_mm:.2f} mm <= R_eye={r_eye_mm:.2f} mm; "
            f"uniform radial clearance to R_lid_in={r_lid_in_mm:.2f} mm is +{clearance_mm:.2f} mm (zero collision).",
        )
    else:
        res.add(
            "FIG 01 cornea apex <= R_eye (zero lid collision)",
            "FAIL",
            f"Cornea apex R={cornea_apex_mm:.2f} mm exceeds R_eye={r_eye_mm:.2f} mm "
            f"(clearance to R_lid_in={r_lid_in_mm:.2f} mm is {clearance_mm:+.2f} mm).",
        )


def validate_diagram_svg_file(svg_path: Path, expected_w: float, expected_h: float) -> SectionResult:
    res = SectionResult(f"SVG Lint · {svg_path.name}")

    # 1. Valid XML
    try:
        tree = ET.parse(svg_path)
        root = tree.getroot()
    except ET.ParseError as exc:
        res.add("Valid XML", "FAIL", f"XML parse error: {exc}")
        return res
    res.add("Valid XML", "PASS", f"Parsed cleanly ({svg_path.stat().st_size} bytes).")

    # 2. Exact viewBox / width / height
    w_attr = (root.attrib.get("width") or "").strip()
    h_attr = (root.attrib.get("height") or "").strip()
    vb_attr = (root.attrib.get("viewBox") or "").strip()
    vb_nums = [float(v) for v in re.findall(r"[-+]?(?:\d+\.?\d*|\.\d+)", vb_attr)]
    dims_ok = (
        w_attr == str(int(expected_w))
        and h_attr == str(int(expected_h))
        and len(vb_nums) == 4
        and all(
            math.isclose(a, b, abs_tol=1e-6)
            for a, b in zip(vb_nums, (0.0, 0.0, expected_w, expected_h))
        )
    )
    res.metrics["diagram_attributes"] = {"width": w_attr, "height": h_attr, "viewBox": vb_attr}
    if dims_ok:
        res.add(
            "Exact diagram viewBox & dimensions",
            "PASS",
            f'width="{w_attr}", height="{h_attr}", viewBox="{vb_attr}".',
        )
    else:
        res.add(
            "Exact diagram viewBox & dimensions",
            "FAIL",
            f'Expected width="{int(expected_w)}" height="{int(expected_h)}" viewBox="0 0 {int(expected_w)} {int(expected_h)}"; '
            f'got width="{w_attr}" height="{h_attr}" viewBox="{vb_attr}".',
        )

    # 3. Pure monochrome presentation attributes + font size + bounds + OBB text boxes
    bad_paints: list[str] = []
    bad_opacities: list[str] = []
    small_fonts: list[str] = []
    out_of_bounds: list[str] = []
    text_boxes: list[dict[str, Any]] = []
    margin = 8.0

    def walk(
        el: ET.Element,
        mat: Mat2D,
        inh_font_size: float | None,
        inh_font_family: str,
        inh_font_weight: str,
    ) -> None:
        tag = local_tag(el.tag)
        m = mat_mul(mat, parse_transform(el.attrib.get("transform")))
        style_map = parse_style_attr(el.attrib.get("style"))

        for attr in PAINT_ATTRS:
            val = el.attrib.get(attr) or style_map.get(attr)
            if val is not None and not is_monochrome_paint(val):
                bad_paints.append(f"<{tag} {attr}={val!r}>")

        for attr in OPACITY_ATTRS:
            val = el.attrib.get(attr) or style_map.get(attr)
            if val is not None:
                fval = parse_float_attr(val)
                if fval is not None and fval < 1.0 - 1e-9:
                    bad_opacities.append(f"<{tag} {attr}={val!r}>")

        fs = parse_float_attr(el.attrib.get("font-size") or style_map.get("font-size"))
        cur_fs = fs if fs is not None else inh_font_size
        cur_ff = el.attrib.get("font-family") or style_map.get("font-family") or inh_font_family
        cur_fw = str(el.attrib.get("font-weight") or style_map.get("font-weight") or inh_font_weight)

        if tag == "text":
            txt = "".join(el.itertext()).strip()
            x = parse_float_attr(el.attrib.get("x")) or 0.0
            y = parse_float_attr(el.attrib.get("y")) or 0.0
            anchor = (el.attrib.get("text-anchor") or style_map.get("text-anchor") or "start").strip().lower()

            if cur_fs is None:
                small_fonts.append(f"'{txt}' at ({x:.1f},{y:.1f}) missing font-size")
            elif cur_fs < MIN_DIAGRAM_FONT_PX - 1e-9:
                gx, gy = mat_apply(m, x, y)
                small_fonts.append(f"'{txt}' font-size={cur_fs:.1f} px at ({gx:.1f},{gy:.1f})")

            if txt and cur_fs is not None:
                w = estimate_text_width(txt, cur_fs, cur_ff, cur_fw)
                if anchor == "middle":
                    lx0, lx1 = x - w / 2.0, x + w / 2.0
                elif anchor == "end":
                    lx0, lx1 = x - w, x
                else:
                    lx0, lx1 = x, x + w
                ly0 = y - 0.76 * cur_fs
                ly1 = y + 0.18 * cur_fs
                corners = [
                    mat_apply(m, lx0, ly0),
                    mat_apply(m, lx1, ly0),
                    mat_apply(m, lx1, ly1),
                    mat_apply(m, lx0, ly1),
                ]
                xs = [c[0] for c in corners]
                ys = [c[1] for c in corners]
                bx0, bx1, by0, by1 = min(xs), max(xs), min(ys), max(ys)
                text_boxes.append(
                    {
                        "text": txt,
                        "corners": corners,
                        "aabb": (bx0, by0, bx1, by1),
                        "font_size": cur_fs,
                    }
                )
                if (
                    bx0 < margin - 0.5
                    or bx1 > expected_w - margin + 0.5
                    or by0 < margin - 0.5
                    or by1 > expected_h - margin + 0.5
                ):
                    out_of_bounds.append(f"'{txt}' bbox=({bx0:.1f},{by0:.1f})..({bx1:.1f},{by1:.1f})")

        for child in el:
            walk(child, m, cur_fs, cur_ff, cur_fw)

    walk(root, IDENTITY, None, "", "400")

    res.metrics["text_count"] = len(text_boxes)
    res.metrics["non_mono_paint_count"] = len(bad_paints)
    res.metrics["opacity_lt_1_count"] = len(bad_opacities)
    res.metrics["small_font_count"] = len(small_fonts)

    if not bad_paints and not bad_opacities:
        res.add("Pure monochrome (#000/#fff, opacity=1)", "PASS", "All fills/strokes are #000/#fff and opacity=1.")
    else:
        parts = []
        if bad_paints:
            uniq = sorted(set(bad_paints))
            parts.append(f"{len(bad_paints)} non-mono paint(s): {', '.join(uniq[:6])}" + (" ..." if len(uniq) > 6 else ""))
        if bad_opacities:
            uniq_o = sorted(set(bad_opacities))
            parts.append(f"{len(bad_opacities)} opacity<1 attr(s): {', '.join(uniq_o[:6])}")
        res.add("Pure monochrome (#000/#fff, opacity=1)", "FAIL", "; ".join(parts))

    if not small_fonts:
        min_fs = min((tb["font_size"] for tb in text_boxes), default=0.0)
        res.add(
            f"Minimum font size (>= {MIN_DIAGRAM_FONT_PX:.1f} px)",
            "PASS",
            f"Smallest <text> is {min_fs:.1f} px across {len(text_boxes)} elements.",
        )
    else:
        res.add(
            f"Minimum font size (>= {MIN_DIAGRAM_FONT_PX:.1f} px)",
            "FAIL",
            f"{len(small_fonts)} <text> element(s) < {MIN_DIAGRAM_FONT_PX:.1f} px: " + "; ".join(small_fonts[:6]),
        )

    if not out_of_bounds:
        res.add(
            "All <text> inside diagram frame",
            "PASS",
            f"All {len(text_boxes)} <text> boxes inside [{margin:.0f}..{expected_w - margin:.0f}, {margin:.0f}..{expected_h - margin:.0f}] px.",
        )
    else:
        res.add(
            "All <text> inside diagram frame",
            "FAIL",
            f"{len(out_of_bounds)} outside frame: " + "; ".join(out_of_bounds[:4]),
        )

    # Text-to-text overlaps (exact rotated OBB-SAT)
    overlaps: list[str] = []
    for i in range(len(text_boxes)):
        a = text_boxes[i]
        ax0, ay0, ax1, ay1 = a["aabb"]
        for j in range(i + 1, len(text_boxes)):
            b = text_boxes[j]
            bx0, by0, bx1, by1 = b["aabb"]
            if ax1 <= bx0 + 0.5 or bx1 <= ax0 + 0.5 or ay1 <= by0 + 0.5 or by1 <= ay0 + 0.5:
                continue
            depth = obb_overlap_depth(a["corners"], b["corners"])
            if depth > 0.5:
                overlaps.append(
                    f"'{a['text']}' ({ax0:.1f},{ay0:.1f}) <-> '{b['text']}' ({bx0:.1f},{by0:.1f}) "
                    f"[penetration {depth:.2f} px]"
                )
    res.metrics["text_overlap_method"] = "geometric rotated OBB (SAT)"
    res.metrics["text_overlap_count"] = len(overlaps)
    if not overlaps:
        res.add("Text-to-text overlaps (geometric rotated OBB (SAT))", "PASS", "Zero text overlaps detected.")
    else:
        res.add(
            "Text-to-text overlaps (geometric rotated OBB (SAT))",
            "FAIL",
            f"{len(overlaps)} overlap(s): " + "; ".join(overlaps[:5]),
        )

    dark_sibling = svg_path.with_name(f"{svg_path.stem}-dark.svg")
    check_adaptive_dark_mode(root, res, dark_sibling=dark_sibling if dark_sibling.exists() else None)
    if svg_path.name == "concentric-section.svg":
        check_fig01_cornea_clearance(root, res)
    return res


def run_svg_suite() -> list[SectionResult]:
    results: list[SectionResult] = []
    for paper in ("letter", "a4"):
        suffix = PAPER_SPECS[paper]["suffix"]
        for name in SHEET_NAMES:
            p = SVG_DIR / f"{name}{suffix}.svg"
            if p.exists():
                results.append(validate_svg_file(p, paper=paper))
            else:
                r = SectionResult(f"SVG Lint · {name}{suffix}.svg ({PAPER_SPECS[paper]['label']})")
                r.add("File presence", "FAIL", f"Missing required SVG at {p}.")
                results.append(r)
    for name, ew, eh in DIAGRAM_SPECS:
        p = SVG_DIR / f"{name}.svg"
        if p.exists():
            results.append(validate_diagram_svg_file(p, ew, eh))
        else:
            r = SectionResult(f"SVG Lint · {name}.svg")
            r.add("File presence", "WARN", f"Skipped (not found at {p}).")
            results.append(r)
    return results


# ---------------------------------------------------------------------------
# CLI output & exit status
# ---------------------------------------------------------------------------
def format_report(kin_results: list[SectionResult], svg_results: list[SectionResult]) -> str:
    lines: list[str] = []
    lines.append("=" * 78)
    lines.append("LAYER A · PHYSICAL & KINEMATIC VALIDATION")
    lines.append("=" * 78)
    for sec in kin_results:
        badge = "PASS" if sec.passed else "FAIL"
        lines.append(f"\n[{badge}] {sec.title}")
        for chk in sec.checks:
            lines.append(f"  - [{chk.status:4s}] {chk.name}: {chk.detail}")

    lines.append("\n" + "=" * 78)
    lines.append("LAYER B · SVG PRINT & MONOCHROME LINT GATE")
    lines.append("=" * 78)
    for sec in svg_results:
        badge = "PASS" if sec.passed else "FAIL"
        lines.append(f"\n[{badge}] {sec.title}")
        for chk in sec.checks:
            lines.append(f"  - [{chk.status:4s}] {chk.name}: {chk.detail}")

    all_secs = kin_results + svg_results
    total_fail = sum(1 for s in all_secs for c in s.checks if c.status == "FAIL")
    total_warn = sum(1 for s in all_secs for c in s.checks if c.status == "WARN")
    total_pass = sum(1 for s in all_secs for c in s.checks if c.status == "PASS")
    lines.append("\n" + "=" * 78)
    lines.append(f"SUMMARY: {total_pass} PASS · {total_warn} WARN · {total_fail} FAIL")
    lines.append("=" * 78)
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate cardboard eyeball sheet kinematics and SVGs.")
    parser.add_argument("--json", action="store_true", help="Output structured JSON report.")
    parser.add_argument(
        "--include-legacy",
        action="store_true",
        help="Also include the legacy gen.py kinematic audit alongside the active sheets.",
    )
    args = parser.parse_args()

    kin_results = run_kinematic_suite(include_legacy=args.include_legacy)
    svg_results = run_svg_suite()

    if args.json:
        payload = {
            "layer_a_kinematics": [
                {
                    "title": s.title,
                    "passed": s.passed,
                    "metrics": s.metrics,
                    "checks": [{"name": c.name, "status": c.status, "detail": c.detail} for c in s.checks],
                }
                for s in kin_results
            ],
            "layer_b_svg_lint": [
                {
                    "title": s.title,
                    "passed": s.passed,
                    "metrics": s.metrics,
                    "checks": [{"name": c.name, "status": c.status, "detail": c.detail} for c in s.checks],
                }
                for s in svg_results
            ],
        }
        print(json.dumps(payload, indent=2))
    else:
        print(format_report(kin_results, svg_results))

    any_fail = any(not s.passed for s in kin_results + svg_results)
    return 1 if any_fail else 0


if __name__ == "__main__":
    sys.exit(main())
