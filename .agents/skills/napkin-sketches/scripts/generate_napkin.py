#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Prepare a drawing offline, request one NB3 render, or process a saved edit."""

import argparse
import base64
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

from PIL import Image
from recomposite_napkin import recomposite_napkin

SKILL = Path(__file__).resolve().parents[1]
REFS = SKILL / "references"
ROOT = SKILL.parents[2]
SPOT_MODEL = "google/nano-banana-3"
MODEL = SPOT_MODEL + "/edit"
SIZE = (1536, 1024)
EXECUTOR = os.environ.get("EXECUTOR_V2", "executor-v2-mcp.sh")


def original_guide(slug: str) -> tuple[Image.Image, str]:
    """Read the original guide bundled with the public drawing brief."""
    index = json.loads((REFS / "briefs.json").read_text())
    item = index["drawings"].get(slug)
    if not item:
        raise ValueError(
            "Unknown drawing. Supply --guide and --brief for a new sketch."
        )
    with Image.open(REFS / item["guide"]) as src:
        return src.copy(), "\n".join(item["brief"])


def render_input(prompt: str, guide: bytes | None = None) -> dict:
    fields = {
        "prompt": prompt,
        "aspect_ratio": "3:2",
        "resolution": "2K",
        "thinking_level": "high",
        "background": "transparent",
        "output_format": "png",
        "num_images": 1,
    }
    if guide is not None:
        fields["image_urls"] = [
            "data:image/png;base64," + base64.b64encode(guide).decode("ascii")
        ]
    return {"endpoint": MODEL if guide is not None else SPOT_MODEL, "input": fields}


def executor(*args: str) -> dict:
    # Keep discovery, request metadata and temporary download URLs out of logs.
    try:
        proc = subprocess.run([EXECUTOR, *args], capture_output=True, check=False)
    except FileNotFoundError:
        raise ValueError(
            "Set EXECUTOR_V2 to the managed Executor wrapper path."
        ) from None
    if proc.returncode:
        raise ValueError(
            f"Executor {args[1]} failed. Check the managed tool before retrying."
        )
    return json.loads(proc.stdout)


def call(tool: str, account: str, payload: dict) -> dict:
    with tempfile.NamedTemporaryFile("w") as request:
        json.dump({"accountId": account, "input": payload}, request)
        request.flush()
        result = executor(
            "call", f"tools.fal.images.{tool}", "--input-file", request.name
        )
    run = result["execution"]
    if not run.get("ok"):
        kind = run.get("error", {}).get("kind", "failed")
        raise ValueError(
            f"Executor {tool} {kind}. Check for a completed request before retrying."
        )
    return run["value"]["value"]


def preflight(model: str = MODEL) -> str:
    items = executor("search", "fal.images")["items"]
    schema = next(
        (x["input"] for x in items if x["path"] == "tools.fal.images.spend_today"), ""
    )
    ids = set(re.findall(r"\bacc_[a-z0-9-]+", schema))
    if len(ids) != 1:
        raise ValueError(
            "Cannot identify one managed fal account. Check the live tool schema."
        )
    account = ids.pop()
    models = call("spend_today", account, {})["models"]
    price = models.get(model, {}).get("res", {}).get("2K")
    if price is None or not isinstance(price, (int, float)) or price < 0:
        raise ValueError(
            f"{model} at 2K is unavailable. Check Executor's current list."
        )
    print(f"{model} · 2K · listed ${price:.3f} per image, usage may vary", flush=True)
    return account


def generate(account: str, payload: dict, raw: Path) -> None:
    result = call("generate_image", account, payload)
    if result.get("endpoint") != payload["endpoint"] or len(result.get("images", [])) != 1:
        raise ValueError("Expected one Nano Banana 3 render. Check the managed result.")
    url = result["images"][0]["url"]
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".fal.media"):
        raise ValueError("Unexpected download host. Check the managed result.")
    try:
        with urlopen(url, timeout=90) as response:
            data = response.read()
    except OSError:
        raise ValueError(
            "Download failed after generation. Check the existing result first."
        ) from None
    with raw.open("xb") as output:
        output.write(data)
    cost = result.get("other", {}).get("usage", {}).get("cost")
    if isinstance(cost, (int, float)):
        print(f"Reported cost ${cost:.4f}")


def process(raw: Path, dest: Path, slug: str, style: str = "ballpoint") -> None:
    with Image.open(raw) as image:
        if image.format != "PNG" or image.mode != "RGBA":
            raise ValueError("Expected a transparent RGBA PNG from Nano Banana 3.")
        w, h = image.size
        if w * 2 != h * 3 or w < SIZE[0]:
            raise ValueError(
                f"Expected a 3:2 landscape render at least {SIZE[0]} px wide."
            )
        scaled = image.resize(SIZE, Image.Resampling.LANCZOS)
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "scaled.png"
        scaled.save(path)
        recomposite_napkin(path, dest, slug, preview_dir=dest / "preview", style=style)
    print(f"Review both {slug} previews in {dest / 'preview'}.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug")
    parser.add_argument(
        "--out-dir", type=Path, required=True, help="Scratch folder outside the repo"
    )
    parser.add_argument("--paper", action="store_true", help="Extract the ink of a first-edition --raw napkin")
    parser.add_argument("--spot", action="store_true", help="Illustrate an entry in illustrations.json without a guide")
    parser.add_argument("--guide", type=Path, help="New 1536×1024 public guide PNG")
    parser.add_argument(
        "--brief", type=Path, help="Public text with labels and geometry"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check", action="store_true", help="Check availability without generating"
    )
    mode.add_argument("--generate", action="store_true", help="Request one paid render")
    mode.add_argument("--raw", type=Path, help="Reprocess a saved NB3 PNG offline")
    args = parser.parse_args()
    slug = args.slug
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        parser.error("Use a lowercase slug with hyphens.")
    if bool(args.guide) != bool(args.brief) or (args.raw and args.guide):
        parser.error("Use --guide with --brief, or --raw alone.")
    if args.paper and (not args.raw or args.spot):
        parser.error("Use --paper only with a saved first-edition --raw sketch.")
    style = "paper" if args.paper else "ballpoint"
    if args.spot:
        spots = json.loads((ROOT / "apps/site/assets/illustrations.json").read_text())
        if slug not in spots or args.guide:
            parser.error("Use --spot with a slug from illustrations.json and no guide.")
        style = spots[slug]["style"]
    dest = args.out_dir.resolve()
    if dest.is_relative_to(ROOT):
        parser.error("Use a scratch folder outside the repository.")
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    if args.raw:
        process(args.raw, dest, slug, style)
        return

    raw = dest / f"raw-{slug}.png"
    marker = dest / f"{slug}.requested"
    if args.generate and (
        raw.exists() or marker.exists() or any(dest.glob(f"{slug}-*.webp"))
    ):
        parser.error(
            "Prior request or render found. Use --raw or a fresh folder for a new edit."
        )

    if args.spot:
        guide = None
        brief = spots[slug]["subject"]
    elif args.guide:
        with Image.open(args.guide) as src:
            if src.format != "PNG":
                parser.error("Supply a PNG guide.")
            guide = src.convert("RGB")
            guide.info.clear()
        brief = args.brief.read_text().strip()
    else:
        guide, brief = original_guide(slug)
    if (guide is not None and guide.size != SIZE) or not brief.strip():
        parser.error("Check the 1536×1024 guide and nonempty brief.")

    path = dest / f"{slug}-guide.png"
    prompt_path = dest / f"{slug}-prompt.txt"
    if args.guide and (
        args.guide.resolve() == path or args.brief.resolve() == prompt_path
    ):
        parser.error("Keep source files separate from the prepared guide and prompt.")
    if guide is not None:
        guide.save(path, optimize=True)
    prompt = (REFS / f"{style}.txt").read_text().strip() + "\n\n" + brief + "\n"
    prompt_path.write_text(prompt)
    payload = render_input(prompt, path.read_bytes() if guide is not None else None)
    if not args.generate:
        if args.check:
            preflight(payload["endpoint"])
        print(f"Prepared {prompt_path}. No image requested.")
        return

    # An interrupted request may already have been billed. Never auto-retry it.
    account = preflight(payload["endpoint"])
    marker.touch(mode=0o600, exist_ok=False)
    generate(account, payload, raw)
    process(raw, dest, slug, style)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        main()
    except (ValueError, OSError, KeyError) as error:
        raise SystemExit(str(error)) from None
