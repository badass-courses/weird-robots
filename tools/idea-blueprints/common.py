"""Shared parametric drawing primitives and light/dark exporter for weirdrobots.com Idea Board schematics."""
from __future__ import annotations

import math

from blueprint_kit import (
    INK,
    PAPER,
    PX_SW,
    BlueprintFigure,
    polar,
)

LIGHT_STYLE = (
    '<style>svg{color-scheme:light;}'
    '@media print{svg{color-scheme:light;}'
    '[fill="#fff"],[fill="#ffffff"],[fill="#FFF"],[fill="#FFFFFF"],[fill="white"]{fill:#fff;}'
    '[stroke="#fff"],[stroke="#ffffff"],[stroke="#FFF"],[stroke="#FFFFFF"],[stroke="white"]{stroke:#fff;}'
    '[fill="#000"],[fill="#000000"],[fill="black"]{fill:#000;}'
    '[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#000;}'
    'text:not([fill]){fill:#000;}}</style>'
)

DARK_STYLE = (
    '<style>svg{color-scheme:dark;}'
    '[fill="#fff"],[fill="#ffffff"],[fill="#FFF"],[fill="#FFFFFF"],[fill="white"]{fill:#1e1e2e;}'
    '[stroke="#fff"],[stroke="#ffffff"],[stroke="#FFF"],[stroke="#FFFFFF"],[stroke="white"]{stroke:#1e1e2e;}'
    '[fill="#000"],[fill="#000000"],[fill="black"]{fill:#cdd6f4;}'
    '[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#cdd6f4;}'
    'text:not([fill]){fill:#cdd6f4;}'
    '@media print{svg{color-scheme:light;}'
    '[fill="#fff"],[fill="#ffffff"],[fill="#FFF"],[fill="#FFFFFF"],[fill="white"]{fill:#fff;}'
    '[stroke="#fff"],[stroke="#ffffff"],[stroke="#FFF"],[stroke="#FFFFFF"],[stroke="white"]{stroke:#fff;}'
    '[fill="#000"],[fill="#000000"],[fill="black"]{fill:#000;}'
    '[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#000;}'
    'text:not([fill]){fill:#000;}}</style>'
)


def to_light_and_dark(svg_adaptive: str) -> tuple[str, str]:
    """Convert adaptive blueprint SVG into explicit light and dark twin SVGs (matching the Weird Robots picture sources)."""
    start = svg_adaptive.index("<style>")
    end = svg_adaptive.index("</style>") + len("</style>")
    light = svg_adaptive[:start] + LIGHT_STYLE + svg_adaptive[end:]
    dark = svg_adaptive[:start] + DARK_STYLE + svg_adaptive[end:]
    return light, dark


def new_idea_fig(
    sid: str,
    fig_code: str,
    title: str,
    right_tag: str,
    desc: str,
    spec_line: str,
) -> BlueprintFigure:
    return BlueprintFigure(
        sid=sid,
        width=880,
        height=360,
        fig_code=fig_code,
        title=title,
        right_tag=right_tag,
        desc=desc,
        spec_lines=[(spec_line, 9.0, 700)],
    )


def panel_divider(fig: BlueprintFigure, x: float = 456.0, y0: float = 64.0, y1: float = 310.0) -> str:
    return fig.line(x, y0, x, y1, PX_SW["thin"], "hidden")


def panel_header(fig: BlueprintFigure, x: float, y: float, badge: str, label: str) -> str:
    bw = max(24.0, len(badge) * 7.2 + 8.0)
    return "\n".join([
        fig.rect(x, y - 12.0, bw, 15.0, PX_SW["thin"], INK),
        fig.text(x + bw / 2, y - 1.5, badge, 9.0, 700, "middle", fill=PAPER),
        fig.text(x + bw + 8.0, y - 1.5, label, 10.0, 700, "start"),
    ])


def pin(fig: BlueprintFigure, x: float, y: float, r: float = 3.5) -> str:
    return fig.circle(x, y, r, PX_SW["med"], PAPER) + fig.circle(x, y, 1.3, 0, INK, "none")


def motor_can(fig: BlueprintFigure, cx: float, cy: float, r: float = 16.0, label: str = "M") -> str:
    return "\n".join([
        fig.circle(cx, cy, r, PX_SW["outline"], PAPER),
        fig.circle(cx, cy, r * 0.65, PX_SW["thin"], PAPER),
        fig.text(cx, cy + 3.2, label, 9.0, 700, "middle"),
    ])


def rotor_disk(fig: BlueprintFigure, cx: float, cy: float, r: float = 32.0, cw: bool = True, label: str = "") -> str:
    # Blade sweep dashed circle + hub + curved spin arrow
    a0 = 25.0 if cw else 155.0
    a1 = -55.0 if cw else 235.0
    p0 = polar(cx, cy, r + 6.0, a0)
    p1 = polar(cx, cy, r + 6.0, a1)
    sweep = 1 if cw else 0
    arc = f"M{p0[0]:.1f},{p0[1]:.1f} A{r+6:.1f},{r+6:.1f} 0 0 {sweep} {p1[0]:.1f},{p1[1]:.1f}"
    parts = [
        fig.circle(cx, cy, r, PX_SW["thin"], PAPER, dash="hidden"),
        fig.line(cx - r * 0.85, cy, cx + r * 0.85, cy, PX_SW["heavy"]),
        fig.circle(cx, cy, 4.0, PX_SW["med"], INK),
        fig.path(arc, PX_SW["med"], "none", marker_end="OPEN_ARROW"),
    ]
    if label:
        parts.append(fig.text(cx, cy + r + 15.0, label, 9.0, 700, "middle"))
    return "\n".join(parts)


def arc_arrow(
    fig: BlueprintFigure,
    cx: float,
    cy: float,
    r: float,
    a0_deg: float,
    a1_deg: float,
    both: bool = False,
) -> str:
    p0 = polar(cx, cy, r, a0_deg)
    p1 = polar(cx, cy, r, a1_deg)
    sweep = 0 if a1_deg > a0_deg else 1
    large = 1 if abs(a1_deg - a0_deg) > 180.0 else 0
    d = f"M{p0[0]:.1f},{p0[1]:.1f} A{r:.1f},{r:.1f} 0 {large} {sweep} {p1[0]:.1f},{p1[1]:.1f}"
    return fig.path(
        d,
        PX_SW["med"],
        "none",
        marker_start="OPEN_ARROW" if both else None,
        marker_end="OPEN_ARROW",
    )


def ground_strip(fig: BlueprintFigure, x0: float, x1: float, y: float, h: float = 8.0) -> str:
    return "\n".join([
        fig.line(x0, y, x1, y, PX_SW["outline"]),
        fig.hatched_rect(x0, y, x1 - x0, h, "HATCH45", PX_SW["hair"]),
    ])


def block_box(
    fig: BlueprintFigure,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    sub: str = "",
    hatched: bool = False,
) -> str:
    parts = [
        fig.hatched_rect(x, y, w, h, "HATCH45", PX_SW["outline"])
        if hatched
        else fig.rect(x, y, w, h, PX_SW["outline"], PAPER)
    ]
    if sub:
        parts.append(fig.text(x + w / 2, y + h / 2 - 2.0, title, 9.5, 700, "middle"))
        parts.append(fig.text(x + w / 2, y + h / 2 + 11.0, sub, 9.0, 400, "middle"))
    else:
        parts.append(fig.text(x + w / 2, y + h / 2 + 3.5, title, 9.5, 700, "middle"))
    return "\n".join(parts)


def cg_symbol(fig: BlueprintFigure, cx: float, cy: float, r: float = 6.0) -> str:
    # Classic quadrant CG symbol
    d1 = f"M{cx:.1f},{cy:.1f} L{cx+r:.1f},{cy:.1f} A{r:.1f},{r:.1f} 0 0 1 {cx:.1f},{cy+r:.1f} Z"
    d2 = f"M{cx:.1f},{cy:.1f} L{cx-r:.1f},{cy:.1f} A{r:.1f},{r:.1f} 0 0 1 {cx:.1f},{cy-r:.1f} Z"
    return "\n".join([
        fig.circle(cx, cy, r, PX_SW["med"], PAPER),
        fig.path(d1, 0, INK, "none"),
        fig.path(d2, 0, INK, "none"),
    ])


def wave_path(x0: float, x1: float, y: float, amp: float = 4.0, cycles: int = 8) -> str:
    pts = []
    steps = cycles * 8
    for i in range(steps + 1):
        u = i / steps
        x = x0 + u * (x1 - x0)
        yy = y + amp * math.sin(u * cycles * 2.0 * math.pi)
        pts.append(f"{x:.1f},{yy:.1f}")
    return "M" + " L".join(pts)


def link_bar(
    fig: BlueprintFigure,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    width: float = 10.0,
) -> str:
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    if L < 1e-3:
        return ""
    nx, ny = -dy / L * (width / 2), dx / L * (width / 2)
    pts = [
        (x0 + nx, y0 + ny),
        (x1 + nx, y1 + ny),
        (x1 - nx, y1 - ny),
        (x0 - nx, y0 - ny),
    ]
    d = "M" + " L".join(f"{px:.1f},{py:.1f}" for px, py in pts) + " Z"
    return fig.path(d, PX_SW["outline"], PAPER) + pin(fig, x0, y0, 3.0) + pin(fig, x1, y1, 3.0)


def gear_circle(fig: BlueprintFigure, cx: float, cy: float, r: float, teeth: int = 12) -> str:
    pts = []
    for i in range(teeth * 2):
        ang = (i / (teeth * 2)) * 2.0 * math.pi
        rr = r + 2.8 if i % 2 == 0 else r - 1.8
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    d = "M" + " L".join(f"{px:.1f},{py:.1f}" for px, py in pts) + " Z"
    return fig.path(d, PX_SW["med"], PAPER) + fig.circle(cx, cy, r * 0.4, PX_SW["thin"], PAPER)
