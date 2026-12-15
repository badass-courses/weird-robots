---
name: napkin-sketches
description: Draw Weird Robots napkin sketches with Nano Banana 3 on fal. Use for pre-build guesses, glossary illustrations, mechanism comparisons, and paired light and dark ballpoint art on weirdrobots.com.
---

# Draw a bench question

Use a napkin when Joel can understand the problem by tracing a line with his finger. Keep cutting patterns, dimensions, wiring, CAD and simulations in the checked geometry of `blueprint-diagrams`. The sketch can ask what happens if a pin moves. The sheet tells you where to put it.

Use **Nano Banana 3** through managed fal. For a guided illustration choose `google/nano-banana-3/edit`. A spot without a guide uses `google/nano-banana-3`. Generate one transparent PNG. Derive both site themes from that same drawing so pins, labels and arrows stay put when the reader switches modes.

## Prepare the guide

Read the page and its primary sources. List the parts, connections, labels, units and open questions. For a prediction, leave the answer out of the picture, prompt, alt text and caption. Label a hypothetical wiring mistake directly on the drawing.

[The drawing index](references/briefs.json) pairs each brief with a [saved guide](references/guides/). These are the original guides, including the corrected PWM timing sketch. A fresh clone contains all of them.

Run from the repo root. The default command works offline once the Python dependencies are installed. Inspect both the guide and the prompt.

```sh
tool=.agents/skills/napkin-sketches/scripts/generate_napkin.py
work=$(mktemp -d)
slug=sketch-four-bar
uv run "$tool" "$slug" --out-dir "$work"
```

For a new illustration, supply `--guide /path/to/guide.png --brief /path/to/brief.txt` on the preparation and generation calls. Use only public material. See [ballpoint technique](references/bic-techniques.md) for guide colors and [the shared prompt](references/ballpoint.txt) for the pen and paper treatment.

## Prepare a spot illustration

Add a short named entry in [illustrations.json](../../../apps/site/assets/illustrations.json). Write a public `subject` and meaningful `alt`. Choose `ink` for line art or `studio` for a full-color concept render. Any model-made hardware needs a caption that makes its status clear. Use a fresh scratch directory.

```sh
slug=side-eye
uv run "$tool" "$slug" --spot --out-dir "$work"
uv run "$tool" "$slug" --spot --out-dir "$work" --check
```

Review the prepared text before adding `--generate` to the spot command. A studio cutout takes one WebP for both backgrounds. Both ink files use the same pixels for opacity.

## Request a guided edit

Follow [the model check](references/fal-model-check.md) to configure the managed wrapper. Check the exact endpoint and price first. Only the last line below requests a paid render.

```sh
uv run "$tool" "$slug" --out-dir "$work" --check
uv run "$tool" "$slug" --out-dir "$work" --generate
```

The script saves the original PNG, scales it to 1536 × 1024 and runs [the compositor](scripts/recomposite_napkin.py). The compositor checks margins and alpha, removes underpainting and maps blue and red strokes to the two theme palettes. For a saved first-edition sketch on white tissue, add `--paper` to `--raw` to recover just the pen marks. For a saved spot, add `--spot`. If only the color treatment changes, process the saved PNG locally for free.

```sh
uv run "$tool" "$slug" --out-dir "$work" --raw "$work/raw-$slug.png"
```

## Review and publish

1. Open **both** PNGs in `$work/preview` on their white and slate backgrounds. Check the margins, transparent interior, ink separation and small labels. Check the compressed WebPs at reading size too.
2. Trace each connection. Count pivots and pins, check arrows, and compare every dimension, sign and unit with the lesson. A model can miscopy a guide. Correct the brief or guide and inspect any replacement just as closely.
3. Copy only approved WebPs to `apps/web/public/eyeball`, `parol6` or `art`. Keep raw files, run details and proofs outside the repository. Record the source and date in `PROVENANCE.md`. Add a new guided drawing’s folder, brief and guide to the drawing index.
4. Use one image with an informative alt and a visible caption. Put the dark source first. The reader honors a manual theme, uses the OS default without JavaScript and prints the light version. Keep a picture in a paragraph after the opening words so Markdown links in the paragraph still parse.
5. Use `preview.art` to steer a card. The renderer reads the published WebP or SVG directly. For precise SVGs, retain the original source and validate geometry, labels and units. Treat any output from `google/nano-banana-3/svg-layering` as a draft and remove external font imports and references before review.

```html
<figure class="idea-photo napkin-sketch">
  <picture class="ink">
    <source
      media="screen and (prefers-color-scheme: dark)"
      srcset="/eyeball/sketch-four-bar-dark.webp"
    />
    <img
      src="/eyeball/sketch-four-bar-light.webp"
      width="1536"
      height="1024"
      alt="Two cranks of different lengths connect to the same linkage."
      loading="lazy"
    />
  </picture>
  <figcaption>Which crank can make a full turn?</figcaption>
</figure>
```

Run the offline checks and build the export. Review the proofs at full size and at phone width.

```sh
uv run .agents/skills/napkin-sketches/scripts/test_napkins.py
pnpm turbo run check test build --summarize
uv run tools/og-art/proof.py "$work/cards.png" / /studio /projects/eyeball
```
