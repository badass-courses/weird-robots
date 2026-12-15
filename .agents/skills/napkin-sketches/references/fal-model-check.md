# Check the Nano Banana 3 editor

Use the Executor v2 wrapper on your path or set `EXECUTOR_V2` to its executable path. Keep credentials, account IDs, request bodies and temporary download links out of the repo. Send only the public guide and public prompt.

```sh
work=$(mktemp -d)
uv run .agents/skills/napkin-sketches/scripts/generate_napkin.py sketch-four-bar --out-dir "$work" --check
```

The script discovers the account with `search fal.images` and reads the current model list from `tools.fal.images.spend_today`. It requires an exact `google/nano-banana-3/edit` entry for guides or `google/nano-banana-3` for `--spot`, with a 2K price. Check the [fal editor schema](https://fal.ai/models/google/nano-banana-3/edit/api) if a field changes. The listed price is an estimate. The completed edit may report a different usage cost.

For an authorized guided render, `--generate` repeats the check and calls `tools.fal.images.generate_image` once with a base64 PNG guide in `image_urls`, `aspect_ratio: "3:2"`, `resolution: "2K"`, `thinking_level: "high"`, `background: "transparent"`, `output_format: "png"` and `num_images: 1`. The text-only and SVG layering endpoints serve different tasks. Never fall back to another model or submit directly to a queue.

A timeout can outlive the caller. Check for the saved PNG and a completed managed request before spending again. A `.requested` marker prevents duplicate submissions to the same scratch directory. Use `--raw` for a saved image or a new directory for an intentional second edit.
