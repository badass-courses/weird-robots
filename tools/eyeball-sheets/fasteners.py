"""Actual layer order for the four-bar model, drawn as enlarged side views."""
from pathlib import Path

out = Path(__file__).resolve().parents[2] / "apps/web/public/eyeball"


def render(ink, page):
    marks = [f"""<svg xmlns="http://www.w3.org/2000/svg" width="720" height="470" viewBox="0 0 720 470">
<title>Which way does the paper fastener go?</title>
<desc>Left base pin points up, right base pin points down. Both moving pins point up through two strips only.</desc>
<defs><pattern id="flute" width="16" height="18" patternUnits="userSpaceOnUse"><path d="M0 9q4 -15 8 0t8 0" fill="none" stroke="{ink}" stroke-width="1.5"/></pattern></defs>
<path fill="{page}" d="M0 0h720v470H0z"/>
<g font-family="DejaVu Sans Mono,monospace" font-size="18" fill="{ink}">"""]
    def label(x, y, words, size=18):
        marks.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="700">{words}</text>')

    def layer(x, y, name, base=False):
        fill = "url(#flute)" if base else page
        marks.append(f'<rect x="{x}" y="{y}" width="156" height="18" stroke="{ink}" stroke-width="2" fill="{fill}"/>')
        marks.append(f'<path d="M{x+156} {y+9}h13" stroke="{ink}" stroke-width="1.5"/>')
        label(x+177, y+15, name, 16)

    def pin(x, y, height, up):
        anchor = y+height if up else y
        marks.append(f'<g transform="translate({x},{anchor}) scale(1,{1 if up else -1})"><path d="M-23 1Q-23 16 0 16T23 1Z M-5 0v-{height+7}h10V0Z M-54 -{height+7}h108v6H-54Z"/></g>')
        sign = -1 if up else 1
        marks.append(f'<path d="M{x-99} {anchor}v{height*sign}l-8 {-10*sign}m8 {10*sign}l8 {-10*sign}" fill="none" stroke="{ink}" stroke-width="3"/>')

    label(28,36,"TWO PINS THROUGH THE BOX",22)
    for x, left in [(52,True),(400,False)]:
        label(x,77,"LEFT  /  PUSH UP" if left else "RIGHT  /  PUSH DOWN")
        layer(x,110,"CRANK" if left else "ROCKER")
        layer(x,136,"GROUND")
        layer(x,162,"MAT + BOX",True)
        pin(x+78,110,70,left)
    marks.append(f'<path d="M26 224H694" stroke="{ink}" stroke-dasharray="6 4"/>')
    label(28,264,"TWO PINS THROUGH MOVING STRIPS ONLY",22)
    for x, left in [(52,True),(400,False)]:
        label(x,305,"LEFT  /  PUSH UP" if left else "RIGHT  /  PUSH UP")
        layer(x,338,"COUPLER")
        layer(x,364,"CRANK" if left else "ROCKER")
        pin(x+78,338,44,True)
    label(52,440,"Lift the loose ends clear of the box to pin them.",18)
    return "\n".join(marks+["</g></svg>"])


for suffix, ink, page in [("", "#000", "#fff"), ("-dark", "#fff", "#181825")]:
    (out / f"fasteners{suffix}.svg").write_text(render(ink, page))
