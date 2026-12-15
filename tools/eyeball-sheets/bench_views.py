"""Single-view bench illustrations. Regenerate with python3 bench_views.py."""
from math import hypot
from sheet_diagrams import (
    OUT_DIR, INK, PAPER, adaptive_style, d_circle as circle, d_line as line,
    d_path as path, d_rect as rect, d_text as text, wrap_diagram,
)


def write(name, title, desc, height, parts):
    frame = [rect(0, 0, 420, height, 0), text(18, 27, title, 15, 700),
             line(18, 39, 402, 39, 1)]
    svg = wrap_diagram(name, 420, height, title, desc, "\n".join(frame + parts))
    # An external image can't read the site's manual theme selection.
    # Split the shared screen/print CSS into fixed pairs, retaining both print locks.
    screen, print_rules = adaptive_style().split("@media print")
    dark = screen.split("dark){", 1)[1][:-1]
    for suffix, rules in [("", ""), ("-dark", dark)]:
        style = "<style>" + rules + "@media print" + print_rules
        (OUT_DIR / f"{name}{suffix}.svg").write_text(svg.replace(adaptive_style(), style))


def arm(a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    length = hypot(dx, dy)
    ux, uy = dx/length, dy/length
    pts = [(a[0]+u*ux-v*uy, a[1]+u*uy+v*ux)
           for u, v in [(-17,-17), (length+17,-17), (length+17,17), (-17,17)]]
    return path("M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in pts)+"Z", 2, PAPER)


def eyebrow():
    # One closed pose at 2.2 px/mm, crank vertical. Upper circle intersection.
    scale = 2.2
    a, b, d = (81,241), (81,241-30*scale), (81+100*scale,241)
    dx, dy = d[0]-b[0], d[1]-b[1]
    length = hypot(dx, dy)
    along = (length**2 + (90*scale)**2 - (70*scale)**2)/(2*length)
    rise = ((90*scale)**2 - along**2)**0.5
    c = (b[0]+(along*dx+rise*dy)/length, b[1]+(along*dy-rise*dx)/length)
    parts = [arm(a,d), arm(a,b), arm(d,c), arm(b,c)]
    for x,y in [a,b,c,d]:
        parts.extend([circle(x,y,7,2), circle(x,y,2,1,INK)])
    parts.extend([
        text(191,247,"GROUND",14,700,"middle"),
        text(82,111,"COUPLER",14,700), line(137,114,162,141,1),
        text(14,211,"Turn",14,700), path("M51 206H61m-6 -6 6 6-6 6",1.5),
        path("M226 161Q283 125 368 156L370 172Q300 144 226 172Z",2,INK),
        rect(278,136,15,39,1.5,PAPER,INK,"fine"),
        path("M286 136V68H311",1.2), text(317,73,"Tape",14,700),
        text(324,209,"ROCKER",14,700),line(320,204,298,204,1),
        text(210,294,"Keep tape clear of both right pins.",14,400,"middle")])
    write("brow","1.1   /   Eyebrow in place","One assembled pose seen from above.",314,parts)


def eye():
    # Section at the axle. Collar and gaps exaggerated to show the order.
    parts = [rect(48,90,150,7),rect(48,289,150,7),rect(114,56,10,275),
             circle(119,193,90,2),line(119,103,119,283,1.5,"hidden"),
             path("M35 161Q58 193 35 225A90 90 0 0 1 35 161Z",1,INK),
             rect(107,283,24,6,1,INK)]
    for x,y,end,word in [(124,64,64,"Skewer"),(198,93,93,"B / top shelf"),
                         (209,193,193,"Ball turns"),(131,285,258,"Tape collar"),
                         (198,293,308,"C / bottom shelf")]:
        parts += [path(f"M{x} {y}L221 {end}H237",1.2),text(243,end+5,word,14,700)]
    parts += [text(17,358,"Glue the ball to the skewer only.",14,700)]
    write("eye-stack","1.2   /   Side view at the axle","Gaps enlarged. Face plate omitted.",380,parts)


def lid():
    parts = [circle(210,190,94,1.4,PAPER,INK,"hidden"),rect(99,72,222,51,2),
             rect(96,72,6,191),rect(318,72,6,191)]
    for x in (102,301):
        for y in range(72,120,10):
            parts.append(rect(x,y,17,10,1,PAPER,INK,"fine"))
    parts += [text(210,104,"F / curved band",14,700,"middle"),
              text(54,97,"D",16,700),line(72,92,96,92),
              text(354,97,"E",16,700),line(324,92,349,92),
              rect(52,186,316,8),rect(86,180,9,20,1,INK),rect(325,180,9,20,1,INK),
              text(210,166,"Skewer",14,700,"middle"),line(210,170,210,186,1),
              rect(73,247,274,6,1,INK),path("M205 241v17m5 -17v17m5 -17v17M210 247V212m-6 6 6-6 6 6",2),
              text(210,302,"55 mm rear crossbar",14,700,"middle"),
              path("M128 253L104 279V297H122",1.2),
              text(210,333,"Thread pulls up at the middle.",14,400,"middle")]
    write("lid-frame","1.3   /   Lid from behind","Tabs fold inward. Wrap collars outside both ears. Stand omitted.",353,parts)


def wiring():
    parts = [text(20,66,"Pico / USB",15,700),text(400,66,"PCA9685 / logic",15,700,"end")]
    for i,(left,right) in enumerate([("3V3 OUT","VCC"),("GP4","SDA"),("GP5","SCL"),("GND","GND")]):
        y=93+i*26
        parts += [text(20,y+5,left,14),line(102,y,326,y),text(400,y+5,right,14,700,"end")]
    parts += [text(210,206,"Leave header V+ and OE empty.",14,700,"middle"),
              line(18,223,402,223,1),text(18,249,"Motor supply",15,700),
              text(402,249,"Screw terminals",15,700,"end"),
              text(18,290,"+5 V",14,700),line(61,285,87,285),rect(87,272,53,26),
              text(113,290,"5 A",14,700,"middle"),text(113,317,"Fuse",13,400,"middle"),
              path("M140 285H172L205 268 M210 285H354",2),
              circle(172,285,3),circle(210,285,3),text(193,317,"OFF",13,700,"middle"),
              text(402,290,"V+",14,700,"end"),text(18,366,"GND",14,700),
              line(61,361,354,361),text(402,366,"GND",14,700,"end"),
              path("M271 285V319 M250 319H292 M250 328H292 M271 328V361",2),
              circle(271,285,3,1,INK),circle(271,361,3,1,INK),
              text(287,313,"+",16,700),text(290,347,"− stripe",13,700),
              text(210,394,"1000 µF / 16 V across V+ and GND",14,400,"middle"),
              text(210,419,"Both GND pins share one ground.",14,400,"middle"),
              line(18,435,402,435,1),text(18,463,"CH0",15,700),
              text(210,463,"GND  /  V+  /  PWM",14,400,"middle"),text(402,463,"MG90S",15,700,"end"),
              text(210,491,"Match labels. Unplug before wiring.",14,700,"middle")]
    write("one-servo","2.1   /   One motor, power off","Connection map, not physical pin order. Use a regulated 5 V supply.",512,parts)


def links():
    parts = [text(18,67,"Channel",14,700),text(402,67,"Movement",14,700,"end")]
    for i,(label,motion) in enumerate([("Yaw","Left / right"),("Pitch","Up / down"),("Upper lid","Top edge"),("Lower lid","Bottom edge")]):
        y = 103+61*i
        parts += [text(18,y-2,"CH"+str(i),14,700),text(18,y+15,label,13),
                  rect(104,y-18,31,36),circle(119,y,7),
                  line(119,y,144,y-12,4),line(144,y-12,235,y+6,2),
                  line(235,y+6,249,y-11,4),circle(144,y-12,4),
                  circle(235,y+6,4),circle(249,y-11,5),text(402,y+4,motion,14,700,"end")]
    parts += [line(18,327,402,327,1),text(210,354,"Motor arm → rod → moving part",14,700,"middle"),
              text(210,381,"Trace each path from the back.",14,400,"middle")]
    write("four-links","2.2   /   Which rod moves what?","Functional map. Rows do not specify mounting locations or horn angles.",401,parts)


if __name__ == "__main__":
    eyebrow()
    eye()
    lid()
    wiring()
    links()
