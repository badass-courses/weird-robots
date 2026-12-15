"""Reframe Joel's WR-0001 drawing for the notebook. No network or model calls.

Read the bundled original WR-0001 sheet, or pass the same sheet by path.
"""
from hashlib import sha256
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

OUT = Path(__file__).resolve().parents[2] / 'apps/web/public/blueprints'
source_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("WR-0001.html")
sheet = source_path.read_bytes()
if sha256(sheet).hexdigest() != "a95c65fb3e9f015b0a13774b526c9409c759a430adfecbb56331ce3ef89afbcb":
    raise ValueError('Expected WR-0001 at 7e6f9e2. Review changes before updating the drawing.')
source = sheet.decode()
sprite, *panes = re.findall(r'<svg .*?</svg>', source, flags=re.S)
markers = sprite.split('>', 1)[1].removesuffix('</svg>')
drafting = source.split('/* svg drafting classes */')[1].split('@media')[0]
animation = source[source.index('.anim-only{display:none}'):].split('</style>')[0]
# The HTML stamp and the HTML-only running distance counter are outside the four views.
animation = '\n'.join(line for line in animation.splitlines()
                      if not line.startswith(('.stamp', '.tick', '.a-tick', '.pane-plan',
                                              '@keyframes wr-stamp', '@keyframes wr-tick')))
description = ('The tripod lures one moth onto its lantern, carries it from the floor lamp to the '
               'front door, presses the lever and lets it go. Front, side, route and lantern section.')
light = dict(paper='#fff', ink='#181825', muted='#5c5f77', **{'rule-strong': '#6c6f85'})
night = dict(paper='#1e1e2e', ink='#cdd6f4', muted='#a6adc8', **{'rule-strong': '#9399b2'})

def draw(suffix, columns, colors, motion=True, front_only=False):
    count = 1 if front_only else len(panes)
    w, h = columns * 400, count // columns * 470
    css = drafting + (animation if motion else '.anim-only{display:none}')
    css = css.replace('var(--mono)', '"JetBrains Mono","DejaVu Sans Mono",monospace')
    css = css.replace('.pane-svg *{vector-effect:non-scaling-stroke}', '')
    group = []
    for i, pane in enumerate(panes[:count]):
        x, y = i % columns * 400, i // columns * 470
        group.append(pane.replace('<svg ', f'<svg x="{x}" y="{y}" width="400" height="470" ', 1))
        group.append(f'<rect x="{x}" y="{y}" width="400" height="470" fill="none" stroke="var(--ink)"/>')
    desc = 'A three-legged lantern with a tiny THIS WAY placard.' if front_only else description
    result = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-labelledby="name desc">'
              f'<title id="name">WR-0001 · Moth Concierge</title><desc id="desc">{desc}</desc>'
              f'<style>{css}</style>{markers}{"".join(group)}</svg>\n')
    for token, color in colors.items():
        result = result.replace(f'var(--{token})', color)
    ET.fromstring(result)
    (OUT / f'moth-concierge{suffix}.svg').write_text(result)

for theme, palette in [('', light), ('-dark', night)]:
    draw(theme, 2, palette)
    draw('-mobile' + theme, 1, palette)
draw('-still', 2, light, motion=False)
draw('-front', 1, light, motion=False, front_only=True)
