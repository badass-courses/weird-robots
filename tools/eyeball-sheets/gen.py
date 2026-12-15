"""Generate print-scale cardboard build sheets and a teardown schematic template.

SVG user units are millimetres on an A4 landscape sheet (297 x 210), so printing
at 100% gives true size. Every sheet carries a 50 mm check bar.

Run from anywhere: python tools/eyeball-sheets/gen.py
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"
W, H = 297, 210
INK = "#3a2a1a"
CARD = "#d9b98a"
PAPER = "#f6efe0"
RED = "#b4412f"
BLUE = "#2f5f8a"
GREEN = "#3f7a4a"
SANS = "ui-sans-serif, system-ui, sans-serif"
MONO = "ui-monospace, monospace"


def text(x, y, s, size=3.2, weight=400, fill=INK, anchor="start", font=SANS):
    s = s.replace("&", "&amp;").replace("<", "&lt;")
    return f'<text x="{x:.2f}" y="{y:.2f}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{s}</text>'


def sheet(title, sub, body, desc, sheet_id):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}mm" height="{H}mm" role="img" aria-labelledby="{sheet_id}-t {sheet_id}-d">
<title id="{sheet_id}-t">{title}</title>
<desc id="{sheet_id}-d">{desc}</desc>
<defs>
<pattern id="{sheet_id}-hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="{INK}" stroke-width="0.35"/></pattern>
<marker id="{sheet_id}-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill="{RED}"/></marker>
</defs>
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="6" y="6" width="{W-12}" height="{H-12}" fill="none" stroke="{INK}" stroke-width="0.5"/>
{text(12, 17, title, 6, 700)}
{text(12, 23.5, sub, 3.4, 400, "#6b5640")}
{body.replace("ARROW", f"url(#{sheet_id}-arrow)").replace("HATCH", f"url(#{sheet_id}-hatch)")}
{scale_bar()}
{text(W-12, H-9, "weirdrobots.com · animatronic eyeball · print at 100%", 2.6, 400, "#6b5640", "end", MONO)}
</svg>
'''


def scale_bar(x=12, y=H - 14):
    parts = [f'<rect x="{x+i*10}" y="{y}" width="10" height="2.2" fill="{INK if i%2==0 else PAPER}" stroke="{INK}" stroke-width="0.3"/>' for i in range(5)]
    parts.append(text(x + 52, y + 2.1, "50 mm: measure this after printing", 2.6, 400, INK, "start", MONO))
    return "\n".join(parts)


def legend(x, y, rows):
    out = [f'<rect x="{x}" y="{y}" width="62" height="{6+len(rows)*6}" fill="#fffaf0" stroke="{INK}" stroke-width="0.35"/>']
    for i, (sym, label) in enumerate(rows):
        yy = y + 6 + i * 6
        if sym == "cut":
            out.append(f'<line x1="{x+4}" y1="{yy-1}" x2="{x+14}" y2="{yy-1}" stroke="{INK}" stroke-width="0.6"/>')
        elif sym == "fold":
            out.append(f'<line x1="{x+4}" y1="{yy-1}" x2="{x+14}" y2="{yy-1}" stroke="{BLUE}" stroke-width="0.5" stroke-dasharray="2 1.2"/>')
        elif sym == "hole":
            out.append(hole(x + 9, yy - 1))
        elif sym == "glue":
            out.append(f'<rect x="{x+4}" y="{yy-3}" width="10" height="4" fill="HATCH" stroke="{INK}" stroke-width="0.3"/>')
        elif sym == "move":
            out.append(f'<path d="M{x+4},{yy-1} L{x+14},{yy-1}" stroke="{RED}" stroke-width="0.6" marker-end="ARROW"/>')
        out.append(text(x + 18, yy, label, 2.7))
    return "\n".join(out)


def hole(x, y, d=4):
    r = d / 2
    return (f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r}" fill="{PAPER}" stroke="{INK}" stroke-width="0.45"/>'
            f'<path d="M{x-r-1:.2f},{y:.2f} H{x+r+1:.2f} M{x:.2f},{y-r-1:.2f} V{y+r+1:.2f}" stroke="{INK}" stroke-width="0.2"/>')


def strip(x, y, length, label, width=12, extra=()):
    """Card strip with brad holes `length` mm apart, measured hole to hole."""
    r = width / 2
    d = f"M{x},{y-r} H{x+length} A{r},{r} 0 0 1 {x+length},{y+r} H{x} A{r},{r} 0 0 1 {x},{y-r} Z"
    out = [f'<path d="{d}" fill="{CARD}" stroke="{INK}" stroke-width="0.6"/>', hole(x, y), hole(x + length, y)]
    for e in extra:
        out.append(hole(x + e, y, 3))
    out.append(text(x + length / 2, y + 1.1, label, 3, 700, INK, "middle"))
    return "\n".join(out)


def circle_intersect(p0, r0, p1, r1, upper=True):
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    d = math.hypot(dx, dy)
    a = (r0 * r0 - r1 * r1 + d * d) / (2 * d)
    h = math.sqrt(max(r0 * r0 - a * a, 0))
    mx, my = p0[0] + a * dx / d, p0[1] + a * dy / d
    s = -1 if upper else 1
    return (mx + s * h * dy / d, my - s * h * dx / d)


# ---------------------------------------------------------------- sheet 1
def four_bar():
    ground, crank, coupler, rocker = 100, 30, 90, 70
    b = []
    b.append(text(12, 36, "1 · CUT", 4, 700, RED))
    b.append(strip(20, 48, ground, "GROUND 100", extra=(50,)))
    b.append(strip(20, 66, coupler, "COUPLER 90", extra=(30, 60)))
    b.append(strip(20, 84, rocker, "ROCKER 70"))
    b.append(strip(20, 102, crank, "CRANK 30"))
    b.append(text(20, 116, "Hole-to-hole lengths matter; strip ends don't.", 2.8))
    b.append(text(20, 121, "Small holes on the coupler: push a pencil through to trace its curve.", 2.8))

    # assembled view, scale 0.9, ground pivots on a hatched base
    s, ox, oy = 0.9, 162, 118
    A = (ox, oy)
    D = (ox + ground * s, oy)
    b.append(text(150, 36, "2 · ASSEMBLE (shown at 90%)", 4, 700, RED))
    b.append(f'<rect x="{A[0]-8}" y="{oy+3}" width="{ground*s+16}" height="5" fill="HATCH" stroke="{INK}" stroke-width="0.4"/>')
    b.append(text(A[0] + ground * s / 2, oy + 13, "pin the GROUND strip to a box lid; it never moves", 2.7, 400, INK, "middle"))
    # sweep ghosts of the rocker and coupler point
    trace = []
    for k in range(0, 360, 6):
        t = math.radians(k)
        B = (A[0] + crank * s * math.cos(t), A[1] - crank * s * math.sin(t))
        C = circle_intersect(B, coupler * s, D, rocker * s, upper=False)
        P = (B[0] + (C[0] - B[0]) * 60 / 90, B[1] + (C[1] - B[1]) * 60 / 90)
        trace.append(P)
        if k % 36 == 0:
            b.append(f'<line x1="{D[0]:.2f}" y1="{D[1]:.2f}" x2="{C[0]:.2f}" y2="{C[1]:.2f}" stroke="{INK}" stroke-opacity="0.18" stroke-width="0.6"/>')
    b.append('<path d="M' + " L".join(f"{x:.2f},{y:.2f}" for x, y in trace) + f' Z" fill="none" stroke="{GREEN}" stroke-width="0.5" stroke-dasharray="1.4 0.9"/>')
    b.append(text(ox + 8, 46, "pencil trace from the 60 mm coupler hole", 2.7, 400, GREEN))
    t = math.radians(60)
    B = (A[0] + crank * s * math.cos(t), A[1] - crank * s * math.sin(t))
    C = circle_intersect(B, coupler * s, D, rocker * s, upper=False)
    for p, q, c in [(A, B, RED), (B, C, CARD), (C, D, CARD)]:
        b.append(f'<line x1="{p[0]:.2f}" y1="{p[1]:.2f}" x2="{q[0]:.2f}" y2="{q[1]:.2f}" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>')
        b.append(f'<line x1="{p[0]:.2f}" y1="{p[1]:.2f}" x2="{q[0]:.2f}" y2="{q[1]:.2f}" stroke="{c}" stroke-width="6" stroke-linecap="round"/>')
    for p in (A, B, C, D):
        b.append(f'<circle cx="{p[0]:.2f}" cy="{p[1]:.2f}" r="1.6" fill="{PAPER}" stroke="{INK}" stroke-width="0.5"/>')
    b.append(f'<path d="M{A[0]+12:.2f},{A[1]-2} A12,12 0 0 0 {A[0]-2:.2f},{A[1]-12}" fill="none" stroke="{RED}" stroke-width="0.6" marker-end="ARROW"/>')
    b.append(text(A[0] - 14, A[1] + 1, "turn", 2.8, 700, RED, "end"))
    b.append(text(A[0] - 14, A[1] + 4.6, "this", 2.8, 700, RED, "end"))
    b.append(text(D[0] + 4, D[1] - 30, "rocker only", 2.8, 700, INK))
    b.append(text(D[0] + 4, D[1] - 26.4, "swings back", 2.8, 700, INK))
    b.append(text(D[0] + 4, D[1] - 22.8, "and forth", 2.8, 700, INK))

    b.append(text(12, 136, "3 · PLAY, THEN ANSWER", 4, 700, RED))
    qs = ["How many degrees does the rocker swing for one full crank turn?",
          "Where is the rocker fastest? Where does it pause (a dead point)?",
          "Swap CRANK 30 for a 65 mm strip. Why can't it turn all the way now? (65 + 100 > 90 + 70)",
          "Which strip is a servo horn, which is a pushrod, which is the eye's arm?"]
    for i, q in enumerate(qs):
        b.append(text(16, 143 + i * 6, f"{i+1}. {q}", 3))
    b.append(legend(222, 132, [("cut", "cut line"), ("hole", "brad hole Ø4"), ("move", "you move this")]))
    return sheet("Cardboard four-bar linkage", "Lesson 0 · the servo-pushrod-arm loop every eye mechanism uses",
                 "\n".join(b), "Print-scale cut sheet for a 100/30/90/70 mm crank-rocker four-bar linkage in card with brass paper fasteners, an assembled view with the coupler curve, and four questions.", "fb")


# ---------------------------------------------------------------- sheet 2
def hand_eye():
    b = []
    # top view of the yaw rig, scale 1:1 (40 mm ball)
    cx, cy = 70, 92
    b.append(text(12, 36, "TOP VIEW · 1:1", 4, 700, RED))
    b.append(f'<rect x="{cx-45}" y="{cy-27}" width="90" height="3" fill="{CARD}" stroke="{INK}" stroke-width="0.5"/>')
    b.append(text(cx + 46, cy - 24.5, "face plate", 2.8))
    b.append(f'<rect x="{cx-17}" y="{cy-27.2}" width="34" height="3.4" fill="{PAPER}"/>')  # opening
    b.append(f'<circle cx="{cx}" cy="{cy}" r="20" fill="#fffdf8" stroke="{INK}" stroke-width="0.6"/>')
    b.append(f'<circle cx="{cx}" cy="{cy-17}" r="6" fill="{BLUE}" opacity="0.8"/>')
    b.append(f'<circle cx="{cx}" cy="{cy-17.6}" r="2.4" fill="{INK}"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="1.6" fill="{RED}"/>')
    b.append(text(cx + 3, cy + 1, "skewer, vertical", 2.6, 700, RED))
    b.append(text(cx + 3, cy + 4.2, "(the only pivot)", 2.6, 400, RED))
    # tiller from back of ball
    tx, ty = cx + 22, cy + 30
    b.append(f'<line x1="{cx}" y1="{cy+19}" x2="{cx}" y2="{cy+30}" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>')
    b.append(f'<line x1="{cx}" y1="{cy+30}" x2="{tx}" y2="{ty}" stroke="#b08a52" stroke-width="3" stroke-linecap="round"/>')
    b.append(text(cx - 3, cy + 27, "craft stick, glued", 2.6, 400, INK, "end"))
    b.append(text(cx - 3, cy + 30.4, "to the ball = eye arm", 2.6, 400, INK, "end"))
    # pushrod to hand lever
    lx, ly = cx + 62, cy + 30
    b.append(f'<line x1="{tx}" y1="{ty}" x2="{lx}" y2="{ly}" stroke="{GREEN}" stroke-width="1.6"/>')
    b.append(text((tx + lx) / 2, ty - 2.5, "straw pushrod", 2.6, 700, GREEN, "middle"))
    b.append(f'<line x1="{lx}" y1="{ly}" x2="{lx}" y2="{ly+24}" stroke="#b08a52" stroke-width="3" stroke-linecap="round"/>')
    b.append(f'<circle cx="{lx}" cy="{ly+24}" r="1.6" fill="{RED}"/>')
    for p in [(tx, ty), (lx, ly)]:
        b.append(f'<circle cx="{p[0]}" cy="{p[1]}" r="1.2" fill="{PAPER}" stroke="{INK}" stroke-width="0.45"/>')
    b.append(f'<path d="M{lx-9},{ly+3} A24,24 0 0 1 {lx+9},{ly+3}" fill="none" stroke="{RED}" stroke-width="0.6" marker-end="ARROW" marker-start="ARROW"/>')
    b.append(text(lx - 4, ly + 25, "hand lever pivots on the base", 2.6, 400, INK, "end"))
    b.append(text(lx - 4, ly + 28.4, "(later: this becomes the servo horn)", 2.6, 400, "#6b5640", "end"))
    b.append(f'<path d="M{cx-14},{cy-34} A30,30 0 0 1 {cx+14},{cy-34}" fill="none" stroke="{RED}" stroke-width="0.6" marker-end="ARROW" marker-start="ARROW"/>')
    b.append(text(cx, cy - 37, "gaze swings left / right", 2.8, 700, RED, "middle"))

    # cut parts on right
    px = 170
    b.append(text(px, 36, "CUT FROM CEREAL-BOX CARD", 4, 700, RED))
    # face plate 100 x 70 with 34 mm window
    b.append(f'<rect x="{px}" y="42" width="100" height="70" fill="{CARD}" stroke="{INK}" stroke-width="0.6"/>')
    b.append(f'<circle cx="{px+50}" cy="77" r="17" fill="{PAPER}" stroke="{INK}" stroke-width="0.6"/>')
    b.append(text(px + 50, 77.8, "Ø34 window", 2.8, 700, INK, "middle"))
    b.append(text(px + 50, 108, "A · FACE PLATE 100 × 70", 3, 700, INK, "middle"))
    b.append(text(px + 50, 116.5, "smaller than the 40 mm ball, so the ball can't fall through", 2.5, 400, INK, "middle"))
    # cheek strips with fold
    for i, y in enumerate([126, 146]):
        b.append(f'<rect x="{px}" y="{y}" width="100" height="14" fill="{CARD}" stroke="{INK}" stroke-width="0.6"/>')
        b.append(f'<line x1="{px+20}" y1="{y}" x2="{px+20}" y2="{y+14}" stroke="{BLUE}" stroke-width="0.5" stroke-dasharray="2 1.2"/>')
        b.append(f'<line x1="{px+80}" y1="{y}" x2="{px+80}" y2="{y+14}" stroke="{BLUE}" stroke-width="0.5" stroke-dasharray="2 1.2"/>')
        b.append(f'<rect x="{px}" y="{y}" width="20" height="14" fill="HATCH" opacity="0.5"/>')
        b.append(f'<rect x="{px+80}" y="{y}" width="20" height="14" fill="HATCH" opacity="0.5"/>')
        b.append(hole(px + 50, y + 7, 3))
        b.append(text(px + 50, y + 12.4, ["B · TOP CHEEK", "C · BOTTOM CHEEK"][i], 2.6, 700, INK, "middle"))
    b.append(text(px, 168, "Fold the glue tabs back and stick them behind A, one cheek above", 2.6))
    b.append(text(px, 172, "the window, one below. Skewer goes: top cheek, ball centre, bottom cheek.", 2.6))

    b.append(text(12, 160, "ALSO: 1 ping-pong ball (40 mm), bamboo skewer, 2 craft sticks, a straw, 2 brads, hot glue.", 3))
    b.append(text(12, 166, "Find the ball's centre: mark the seam all round, then halfway between seam poles.", 3))
    b.append(text(12, 172, "Try: move the tiller tip closer to the ball. Does the eye swing more or less per hand move?", 3, 700))
    b.append(legend(222, 172, [("cut", "cut"), ("fold", "fold"), ("glue", "glue tab")]))
    return sheet("Hand-driven cardboard eye (one axis)", "Lesson 1 · a fixed pivot plus a pushrod, before any electronics",
                 "\n".join(b), "Top view of a ping-pong-ball eye pivoting on a vertical skewer, driven by a craft-stick tiller and straw pushrod from a hand lever, with cut parts for the face plate and two folded cheek strips.", "he")


# ---------------------------------------------------------------- sheet 3
def blink_lid():
    b = []
    cx, cy = 72, 100
    b.append(text(12, 36, "SIDE VIEW · 1:1 · separate rig, ball fixed", 4, 700, RED))
    b.append(f'<circle cx="{cx}" cy="{cy}" r="20" fill="#fffdf8" stroke="{INK}" stroke-width="0.6"/>')
    b.append(f'<rect x="{cx+17}" y="{cy-6}" width="3" height="12" fill="{BLUE}" opacity="0.8"/>')
    # lid band: concentric r 23..25 from 15 deg to 115 deg (open). closed lid ghost rotated down 70
    def arc_band(a0, a1, r0, r1, **kw):
        p = lambda r, a: (cx + r * math.cos(math.radians(a)), cy - r * math.sin(math.radians(a)))
        x0, y0 = p(r1, a0); x1, y1 = p(r1, a1); x2, y2 = p(r0, a1); x3, y3 = p(r0, a0)
        attrs = " ".join(f'{k.replace("_","-")}="{v}"' for k, v in kw.items())
        return f'<path d="M{x0:.2f},{y0:.2f} A{r1},{r1} 0 0 1 {x1:.2f},{y1:.2f} L{x2:.2f},{y2:.2f} A{r0},{r0} 0 0 0 {x3:.2f},{y3:.2f} Z" {attrs}/>'
    b.append(arc_band(-45, 30, 23, 25, fill=CARD, opacity="0.35", stroke=INK, stroke_width="0.3", stroke_dasharray="1 1"))
    b.append(text(cx + 27, cy + 16, "closed (ghost)", 2.6, 400, "#6b5640"))
    b.append(arc_band(25, 115, 23, 25, fill=CARD, stroke=INK, stroke_width="0.6"))
    # ear: radial plate from pivot to lid (drawn as a translucent disc sector outline)
    b.append(f'<path d="M{cx},{cy} L{cx+23*math.cos(math.radians(115)):.2f},{cy-23*math.sin(math.radians(115)):.2f}" stroke="{INK}" stroke-width="0.4" stroke-dasharray="1.2 1"/>')
    b.append(f'<path d="M{cx},{cy} L{cx+23*math.cos(math.radians(25)):.2f},{cy-23*math.sin(math.radians(25)):.2f}" stroke="{INK}" stroke-width="0.4" stroke-dasharray="1.2 1"/>')
    # tail lever back
    tail = (cx - 36, cy - 22)
    b.append(f'<line x1="{cx}" y1="{cy}" x2="{tail[0]}" y2="{tail[1]}" stroke="#b08a52" stroke-width="3" stroke-linecap="round"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="1.8" fill="{RED}"/>')
    b.append(text(cx - 2, cy + 6, "horizontal skewer = lid axis,", 2.6, 700, RED, "middle"))
    b.append(text(cx - 2, cy + 9.4, "through the ball's centre", 2.6, 700, RED, "middle"))
    # rubber band to frame (opens), thread down (closes)
    b.append(f'<path d="M{tail[0]},{tail[1]} q-4,-6 0,-12 q4,-6 0,-12" fill="none" stroke="{GREEN}" stroke-width="0.8"/>')
    b.append(f'<rect x="{tail[0]-12}" y="{tail[1]-27}" width="24" height="3" fill="HATCH" stroke="{INK}" stroke-width="0.4"/>')
    b.append(text(tail[0] + 14, tail[1] - 14, "rubber band holds it open", 2.6, 700, GREEN))
    b.append(f'<line x1="{tail[0]}" y1="{tail[1]}" x2="{tail[0]}" y2="{cy+40}" stroke="{RED}" stroke-width="0.5"/>')
    b.append(f'<path d="M{tail[0]},{cy+30} V{cy+40}" stroke="{RED}" stroke-width="0.7" marker-end="ARROW"/>')
    b.append(text(tail[0] + 2, cy + 38, "pull thread = blink", 2.8, 700, RED))
    b.append(text(cx + 26, cy - 24, "lid band: 2-3 mm gap", 2.6, 700))
    b.append(text(cx + 26, cy - 20.6, "all the way round", 2.6))

    # cut parts
    px = 160
    b.append(text(px, 36, "CUT", 4, 700, RED))
    # ears: card disc segment r25 with hole at center, two off
    for i, ex in enumerate([px + 30, px + 100]):
        ey = 72
        x0, y0 = ex + 25 * math.cos(math.radians(25)), ey - 25 * math.sin(math.radians(25))
        x1, y1 = ex + 25 * math.cos(math.radians(115)), ey - 25 * math.sin(math.radians(115))
        lx, ly = ex - 36, ey - 22
        b.append(f'<path d="M{lx-3:.2f},{ly-4} L{x1:.2f},{y1:.2f} A25,25 0 0 1 {x0:.2f},{y0:.2f} L{ex+5},{ey+5} L{lx+3:.2f},{ly+4} Z" fill="{CARD}" stroke="{INK}" stroke-width="0.6"/>')
        b.append(hole(ex, ey, 3))
        b.append(hole(lx, ly, 2.5))
        b.append(text(ex + 2, ey + 12, ["D · LEFT EAR", "E · RIGHT EAR"][i], 2.7, 700, INK, "middle"))
    b.append(text(px, 96, "Ears sit outside the ball on the skewer. Glue the band between them.", 2.6))
    # band strip: length = arc 90 deg at r24 ~ 37.7 mm, width 44 (spans ball + ears)
    b.append(f'<rect x="{px}" y="104" width="46" height="38" fill="{CARD}" stroke="{INK}" stroke-width="0.6"/>')
    for x in (px + 3, px + 43):
        b.append(f'<line x1="{x}" y1="104" x2="{x}" y2="142" stroke="{BLUE}" stroke-width="0.5" stroke-dasharray="2 1.2"/>')
    b.append(text(px + 23, 122, "F · LID BAND", 2.8, 700, INK, "middle"))
    b.append(text(px + 23, 126, "46 × 38, thin card", 2.5, 400, INK, "middle"))
    b.append(text(px + 52, 112, "Curl it round a 50 mm glass so it", 2.6))
    b.append(text(px + 52, 116, "takes the curve, then fold the 3 mm", 2.6))
    b.append(text(px + 52, 120, "tabs and glue them to the ears.", 2.6))

    b.append(text(12, 152, "Why the skewer must pass through the ball's centre:", 3.2, 700))
    b.append(text(12, 158, "move the pivot 5 mm off centre and the lid gap opens on one side and scrapes on the other.", 3))
    b.append(text(12, 166, "Try: time 10 blinks on your phone's slow-mo. A human blink takes about 0.1-0.15 s.", 3, 700))
    b.append(legend(222, 156, [("cut", "cut"), ("fold", "fold"), ("hole", "hole"), ("move", "pull / motion")]))
    return sheet("Cardboard blinking lid", "Lesson 2 · a lid that shares the eye's centre, with a spring return",
                 "\n".join(b), "Side view of a card lid band pivoting on a horizontal skewer through a fixed ping-pong ball, held open by a rubber band and closed by a pull thread, with cut patterns for two ears and the lid band.", "bl")


# ---------------------------------------------------------------- template
def template():
    b = []
    def box(x, y, w, h, label, hint=""):
        r = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fffaf0" stroke="{INK}" stroke-width="0.45"/>',
             f'<rect x="{x}" y="{y}" width="{w}" height="6" fill="{CARD}" stroke="{INK}" stroke-width="0.45"/>',
             text(x + 2.5, y + 4.4, label, 3, 700)]
        if hint:
            r.append(text(x + w - 2.5, y + 4.4, hint, 2.4, 400, "#6b5640", "end"))
        return "\n".join(r)
    # title block
    b.append(f'<rect x="196" y="10" width="89" height="20" fill="#fffaf0" stroke="{INK}" stroke-width="0.45"/>')
    for i, f in enumerate(["Subsystem", "Source / version", "Date · build #"]):
        b.append(text(198, 15.5 + i * 6, f + ":", 2.6, 700))
        b.append(f'<line x1="224" y1="{16+i*6}" x2="283" y2="{16+i*6}" stroke="{INK}" stroke-width="0.25"/>')
    # A: motion map, big with dot grid
    b.append(box(12, 30, 150, 104, "A · MOTION MAP", "side or top view · mark ground, links, pivots, input, output"))
    for gx in range(17, 160, 5):
        for gy in range(41, 132, 5):
            b.append(f'<circle cx="{gx}" cy="{gy}" r="0.25" fill="#a08a6a"/>')
    # B: DOF
    b.append(box(166, 34, 119, 38, "B · DEGREES OF FREEDOM", "planar"))
    b.append(text(170, 47, "links n (incl. ground) = ____    pin joints j1 = ____", 2.9, 400, INK, "start", MONO))
    b.append(text(170, 54, "slides/cam j2 = ____", 2.9, 400, INK, "start", MONO))
    b.append(text(170, 62, "M = 3(n-1) - 2·j1 - j2 = ____", 3.2, 700, INK, "start", MONO))
    b.append(text(170, 68.5, "Does M match the number of motors? If not, why?", 2.6, 400, "#6b5640"))
    # C: parts table
    b.append(box(166, 76, 119, 58, "C · PART LEDGER", "allows · blocks · carries"))
    cols = [170, 196, 226, 256]
    for x, h in zip(cols, ["part", "allows", "blocks", "load"]):
        b.append(text(x, 88, h, 2.6, 700))
    for i in range(6):
        y = 92 + i * 6.6
        b.append(f'<line x1="168" y1="{y:.1f}" x2="283" y2="{y:.1f}" stroke="{INK}" stroke-width="0.2"/>')
    # D: measurements
    b.append(box(12, 138, 150, 44, "D · MEASURE", "guess first, then measure"))
    heads = ["quantity", "guess", "measured", "units"]
    xs = [15, 70, 100, 135]
    for x, h in zip(xs, heads):
        b.append(text(x, 150, h, 2.6, 700))
    rows = ["input range", "output range", "ratio out/in", "backlash", "clearance (min)"]
    for i, r in enumerate(rows):
        y = 155 + i * 5.4
        b.append(text(15, y, r, 2.6, 400, "#6b5640"))
        b.append(f'<line x1="14" y1="{y+1.5:.1f}" x2="160" y2="{y+1.5:.1f}" stroke="{INK}" stroke-width="0.2"/>')
    # E: change one thing
    b.append(box(166, 138, 56, 44, "E · CHANGE ONE THING"))
    for i, f in enumerate(["changed:", "expected:", "happened:"]):
        b.append(text(169, 150 + i * 11, f, 2.6, 700))
        b.append(f'<line x1="169" y1="{155+i*11}" x2="219" y2="{155+i*11}" stroke="{INK}" stroke-width="0.2"/>')
    # symbol legend
    b.append(box(226, 138, 59, 44, "SYMBOLS"))
    lx, ly = 230, 150
    b.append(f'<rect x="{lx}" y="{ly-2.5}" width="10" height="3" fill="HATCH" stroke="{INK}" stroke-width="0.3"/>' + text(lx + 13, ly, "ground (fixed)", 2.5))
    b.append(f'<circle cx="{lx+5}" cy="{ly+5}" r="1.4" fill="{PAPER}" stroke="{INK}" stroke-width="0.45"/>' + text(lx + 13, ly + 6, "pin joint", 2.5))
    b.append(f'<rect x="{lx+2}" y="{ly+9.5}" width="6" height="3.5" fill="{PAPER}" stroke="{INK}" stroke-width="0.45"/><line x1="{lx}" y1="{ly+11.2}" x2="{lx+10}" y2="{ly+11.2}" stroke="{INK}" stroke-width="0.4"/>' + text(lx + 13, ly + 12, "slider", 2.5))
    b.append(f'<line x1="{lx}" y1="{ly+17}" x2="{lx+10}" y2="{ly+17}" stroke="{INK}" stroke-width="1.6" stroke-linecap="round"/>' + text(lx + 13, ly + 18, "rigid link", 2.5))
    b.append(f'<path d="M{lx},{ly+23} H{lx+10}" stroke="{RED}" stroke-width="0.6" marker-end="ARROW"/>' + text(lx + 13, ly + 24, "input (motor/hand)", 2.5))
    b.append(f'<path d="M{lx},{ly+29} H{lx+10}" stroke="{GREEN}" stroke-width="0.6" stroke-dasharray="1.2 0.8"/>' + text(lx + 13, ly + 30, "output / load path", 2.5))
    return sheet("Teardown schematic template", "One sheet per subsystem: map it, count it, explain it, measure it, change it",
                 "\n".join(b), "Blank A4 worksheet with a dotted motion-map area, a degrees-of-freedom calculation, a part ledger, a guess-then-measure table, a change-one-thing box and a kinematic symbol legend.", "tp")


for name, fn in [("cardboard-four-bar", four_bar), ("cardboard-hand-eye", hand_eye),
                 ("cardboard-blink-lid", blink_lid), ("teardown-template", template)]:
    (OUT / f"{name}.svg").write_text(fn())
print("ok")
