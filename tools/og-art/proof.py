#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Proof the published prints offline, using the same versioned files a reader gets."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "apps/web/dist/client"
DEFAULTS = [
    "/", "/studio", "/projects/eyeball", "/projects/eyeball/four-bar-linkage",
    "/projects/moth-concierge", "/projects/ideas/electropup",
    "/projects/parol6", "/gear", "/channels",
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="Destination PNG file")
    parser.add_argument("routes", nargs="*", default=DEFAULTS, help="Paths such as / or /gear")
    args = parser.parse_args()
    index = json.loads((PUBLIC / "visuals.json").read_text())
    records = {entry["route"]: entry for entry in index}
    cols = min(len(args.routes), 3)
    rows = (len(args.routes) + cols - 1) // cols
    result = Image.new("RGB", (cols * 610 + 10, rows * 325 + 10), "#454555")
    for i, route in enumerate(args.routes):
        if route not in records:
            parser.error(f"Unknown route {route}")
        url = urlsplit(records[route]["card"])
        source = (PUBLIC / url.path.lstrip("/")).resolve()
        if not source.is_relative_to(PUBLIC / "og"):
            parser.error(f"Invalid source for {route}")
        version = hashlib.sha256(source.read_bytes()).hexdigest()[:16]
        if url.query != f"v={version}":
            parser.error(f"Stale card for {route}. Rebuild the export.")
        with Image.open(source) as image:
            card = image.convert("RGB").resize((600, 315), Image.Resampling.LANCZOS)
            result.paste(card, (10 + i % cols * 610, 10 + i // cols * 325))
    result.save(args.out, "PNG")


if __name__ == "__main__":
    main()
