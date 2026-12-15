"""Turn a single NB3 drawing into registered transparent ink for both themes."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageFilter


def check_edges(alpha: Image.Image, slug: str) -> None:
    # Ignore the barely visible alpha noise NB3 can leave around a cutout.
    bounds = alpha.point(lambda a: 255 if a > 48 else 0).getbbox()
    if bounds is None:
        raise ValueError(f"Empty image in {slug}")
    left, top, right, bottom = bounds
    if min(left, top, alpha.width - right, alpha.height - bottom) < 8:
        raise ValueError(f"Clipped image in {slug}. Leave a clear margin on every side.")


def ink_channels(raw: Image.Image, style: str) -> tuple[np.ndarray, np.ndarray]:
    r, g, b, alpha = np.asarray(raw, dtype=np.float32).transpose(2, 0, 1) / 255
    if style == "paper":
        # The first edition was drawn on embossed tissue. Use only chromatic
        # strokes inside the paper edge. Neutral folds and shadows disappear.
        interior = raw.getchannel("A").filter(ImageFilter.MinFilter(5))
        blue = np.maximum(b - r, b - g)
        red = r - np.minimum(g, b)
        chroma = np.maximum(blue, red)
        gate = np.clip((chroma - 0.055) / 0.095, 0, 1)
        density = np.maximum(1 - np.minimum(r, g), chroma * 1.35)
        alpha = np.clip((density - 0.04) * 1.45, 0, 1) * gate * (np.asarray(interior) > 205)
        # Warm tissue edges can read as a faint red line. Retain low-density
        # halos only next to a real stroke, including small handwritten ticks.
        stroke = Image.fromarray((255 * alpha).astype(np.uint8))
        alpha *= np.asarray(stroke.filter(ImageFilter.MaxFilter(9))) > 92
    else:
        # Keep native stroke opacity. Transparent ink sometimes has a little
        # white underpainting, which would turn into a solid fill in the dark.
        alpha = alpha * np.clip((1 - np.minimum(r, g)) * 1.4, 0, 1)
    pink = np.clip((r - b - 0.015) / 0.09, 0, 1)
    if style == "ink":
        pink.fill(0)
    return np.where(alpha < 0.025, 0, alpha ** 0.88), pink


def tint(opacity: np.ndarray, accent: np.ndarray, pen: str, pink: str) -> Image.Image:
    blue_rgb = np.array(ImageColor.getrgb(pen), dtype=np.float32)
    red_rgb = np.array(ImageColor.getrgb(pink), dtype=np.float32)
    rgb = blue_rgb + (red_rgb - blue_rgb) * accent[..., None]
    rgba = np.dstack((rgb, 255 * opacity))
    return Image.fromarray(np.rint(rgba).astype(np.uint8))


def recomposite_napkin(
    raw_path: Path,
    out_dir: Path,
    slug: str,
    *,
    style: str = "ballpoint",
    preview_dir: Path | None = None,
) -> None:
    with Image.open(raw_path) as image:
        raw = image.convert("RGBA")
    check_edges(raw.getchannel("A"), slug)
    if style == "studio":
        # A full-color cutout works on either background. Ship it once.
        raw.putalpha(raw.getchannel("A").point(lambda a: 0 if a < 5 else a))
        variants = {"": raw}
    elif style in ("ballpoint", "paper", "ink"):
        alpha, pink = ink_channels(raw, style)
        if alpha.mean() > 0.45 or alpha.max() < 0.75:
            raise ValueError(f"Inspect the ink coverage of {slug} before publishing.")
        variants = {
            "-light": tint(alpha, pink, "#192450", "#c8006e"),
            "-dark": tint(alpha, pink, "#b7d0ff", "#ff78bd"),
        }
    else:
        raise ValueError(f"Unknown illustration style {style!r}")

    out_dir.mkdir(parents=True, exist_ok=True)
    for suffix, drawing in variants.items():
        check_edges(drawing.getchannel("A"), slug)
        drawing.save(
            out_dir / f"{slug}{suffix}.webp",
            "WEBP", lossless=style != "studio", quality=90, method=6,
        )
    if preview_dir is not None:
        preview_dir.mkdir(parents=True, exist_ok=True)
        for suffix, bg in [("-light", "#ffffff"), ("-dark", "#181825")]:
            name = slug if style == "studio" else slug + suffix
            with Image.open(out_dir / f"{name}.webp") as webp:
                proof = Image.new("RGB", webp.size, bg)
                proof.paste(webp, mask=webp.getchannel("A"))
                proof.save(preview_dir / f"{slug}{suffix}.png")
