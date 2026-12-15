#!/usr/bin/env bash
# Two single-sided physical pages. Preserve the SVG millimetres in PDF points.
set -euo pipefail
cd "$(dirname "$0")"
python3 sheet_cardboard_four_bar.py
python3 validate_cardboard.py
cd ../../apps/web/public/eyeball
for size in '' '-a4'; do
  rsvg-convert -f pdf -o "first-build$size.pdf" "cardboard-four-bar$size.svg" "rocker-mat$size.svg"
done
