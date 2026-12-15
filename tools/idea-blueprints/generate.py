#!/usr/bin/env python3
"""Generate all 45 Mode B monochrome light+dark blueprint SVGs for weirdrobots.com/projects/ideas."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import blueprint_kit

from common import to_light_and_dark
from track_air_water_soft import BUILDERS as B1
from track_arms_machines import BUILDERS as B3
from track_balance_swarm_hands import BUILDERS as B2
from track_shop_automation import BUILDERS as B4

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "apps/web/public/ideas/blueprints"
VALIDATOR = Path(blueprint_kit.__file__).with_name("validate_blueprint.py")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    all_builders = {**B1, **B2, **B3, **B4}
    assert len(all_builders) == 45, f"Expected 45 builders, got {len(all_builders)}"

    cache_base = Path(os.environ.get("TMPDIR") or (Path.home() / ".cache"))
    cache_base.mkdir(parents=True, exist_ok=True)
    adaptive_tmp = Path(tempfile.mkdtemp(prefix="idea-bp-check-", dir=cache_base))
    tmp_paths: list[str] = []

    try:
        for slug, fn in sorted(all_builders.items()):
            adaptive_svg = fn()
            # Validate adaptive SVG with official blueprint-diagrams validator
            tmp_file = adaptive_tmp / f"{slug}.svg"
            tmp_file.write_text(adaptive_svg, encoding="utf-8")
            tmp_paths.append(str(tmp_file))

            light_svg, dark_svg = to_light_and_dark(adaptive_svg)
            (OUT_DIR / f"{slug}.svg").write_text(light_svg, encoding="utf-8")
            (OUT_DIR / f"{slug}-dark.svg").write_text(dark_svg, encoding="utf-8")

        print(f"Generated {len(all_builders)} light+dark blueprint pairs in {OUT_DIR}")

        if VALIDATOR.exists():
            res = subprocess.run(
                [sys.executable, str(VALIDATOR), "--mode", "figure", *tmp_paths],
                text=True,
                capture_output=True,
            )
            print(res.stdout)
            if res.stderr:
                print(res.stderr, file=sys.stderr)
            if res.returncode != 0:
                sys.exit(res.returncode)
        else:
            print(f"WARNING: validator not found at {VALIDATOR}", file=sys.stderr)
    finally:
        shutil.rmtree(adaptive_tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
