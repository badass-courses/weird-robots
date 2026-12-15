# Blueprint sheet lane brief

Goal: redraw one weirdrobots.com eyeball build sheet as a **black-and-white monochrome technical blueprint** (patent / engineering drawing look), true scale on A4 landscape.

## Files

- `style.py` (read-only, shared): drawing kit. Import with `from style import *`. Its docstring lists the line-type language. Use `sheet(...)` to wrap your body: it adds the frame, zone refs, title block and check bar. Body placeholders `"ARROW"`, `"TICK"`, `"HATCH"`, `"XHATCH"`, `"GRID"` are rewritten for you.
- `gen.py` (read-only): the old colour version. Use it as the **content source**. Keep every instruction, dimension, part and question unless it is wrong.
- Your file: `sheet_<name>.py`. Define `build() -> str`, and add `if __name__ == "__main__":` that writes `../../apps/web/public/eyeball/<name>.svg` (resolve it relative to `__file__`). Touch no other file. If `style.py` lacks something, add a local helper in your own file.

## Rules

- Use only `#000` and `#fff`. No grey fills, no opacity, no colour. Meaning comes from line type, hatch, and solid vs outline.
- Keep geometry in mm and true scale where the sheet says 1:1. Cut parts are 1:1 with hole-to-hole dimensions shown using `dim()`.
- Keep inside the safe area `X0..X1, Y0..Y1` (14..283 by 14..176). The title block sits bottom right (x ≥ 176, y ≥ 174), and the check bar sits bottom left at y ≈ 184.
- Label every part. Text must not touch or cross a line, a hole, or other text. Keep at least 1 mm of clear space. Put labels on leaders, not on top of geometry.
- Minimum text size is 2.2 mm (≈6.2 pt). Body notes should be 2.6 mm or more.
- Put numbered steps in `heading(x, y, n, title)`. Include a `legend()` with only the line types you use.
- No dead bands: use the page in a balanced way.
- The sheet must make sense when printed on a mono laser printer.

## Loop until clean

```sh
cd tools/eyeball-sheets
mkdir -p /tmp/bp
python sheet_<name>.py && xmllint --noout ../../apps/web/public/eyeball/<name>.svg
rsvg-convert -w 1800 -b white ../../apps/web/public/eyeball/<name>.svg -o /tmp/bp/<name>.png
```

Inspect the PNG at print resolution. Look for collisions, clipped text, ambiguous instructions, incorrect geometry and wasted space. Print at actual size and measure the check bar before recording a physical result.
