#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Offline checks for public napkin assets and the managed NB3 workflow."""

import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import generate_napkin as art
from PIL import Image, ImageDraw


class Napkins(unittest.TestCase):
    def test_one_transparent_nb3_edit(self):
        request = art.render_input("Two pivots", b"guide")
        self.assertEqual(request["endpoint"], "google/nano-banana-3/edit")
        self.assertEqual(
            request["input"],
            {
                "image_urls": ["data:image/png;base64,Z3VpZGU="],
                "prompt": "Two pivots",
                "num_images": 1,
                "resolution": "2K",
                "aspect_ratio": "3:2",
                "background": "transparent",
                "output_format": "png",
                "thinking_level": "high",
            },
        )

    def test_no_fallback_if_edit_is_missing(self):
        schema = {
            "path": "tools.fal.images.spend_today",
            "input": 'accountId: "acc_test"',
        }
        other = {"google/nano-banana-3": {"res": {"2K": 0.11}}}
        with (
            patch.object(art, "executor", return_value={"items": [schema]}),
            patch.object(art, "call", return_value={"models": other}) as call,
        ):
            with self.assertRaisesRegex(ValueError, "unavailable"):
                art.preflight()
            call.assert_called_once_with("spend_today", "acc_test", {})

    def test_timeout_keeps_the_request_marker(self):
        with tempfile.TemporaryDirectory() as folder:
            argv = ["generate_napkin.py", "napkin-pwm-pulse-width", "--out-dir", folder]
            with (
                patch.object(art, "preflight", return_value="test") as check,
                patch.object(
                    art, "generate", side_effect=ValueError("timeout")
                ) as send,
                patch("sys.argv", argv),
            ):
                art.main()
                check.assert_not_called()
                send.assert_not_called()
                argv.append("--generate")
                with self.assertRaisesRegex(ValueError, "timeout"):
                    art.main()
                with patch("sys.stderr"), self.assertRaises(SystemExit):
                    art.main()
                check.assert_called_once()
                send.assert_called_once()

    def test_clipped_edge_with_clear_corners(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "raw.png"
            image = Image.new("RGBA", (150, 100))
            ImageDraw.Draw(image).rectangle((0, 10, 130, 90), fill="white")
            image.save(path)
            with self.assertRaisesRegex(ValueError, "Clipped image"):
                art.recomposite_napkin(path, path.parent, "clipped")
            self.assertFalse(list(path.parent.glob("*.webp")))

    def test_briefs_guides_and_published_art_match(self):
        index = json.loads((art.REFS / "briefs.json").read_text())["drawings"]
        public = art.ROOT / "apps/web/public"
        expected = set()
        for slug, row in index.items():
            with self.subTest(slug=slug):
                guide, brief = art.original_guide(slug)
                self.assertEqual(guide.size, art.SIZE)
                self.assertTrue(brief.strip())
                folder = row["folder"]
                for theme in ("light", "dark"):
                    name = f"{folder}/{slug}-{theme}.webp"
                    expected.add(name)
                    with Image.open(public / name) as image:
                        self.assertEqual(
                            (image.format, image.mode, image.size),
                            ("WEBP", "RGBA", art.SIZE),
                        )
                        alpha = image.getchannel("A")
                        self.assertEqual(alpha.getextrema(), (0, 255))
                        for x in (0, image.width - 1):
                            for y in (0, image.height - 1):
                                self.assertEqual(alpha.getpixel((x, y)), 0)
                self.assert_registered(public / folder, slug)
        files = {
            p.relative_to(public).as_posix()
            for prefix in ("napkin-", "sketch-")
            for p in public.glob(f"*/{prefix}*.webp")
        }
        self.assertEqual(files, expected)
        used = set()
        for page in (art.ROOT / ".brain/resources").rglob("*.svx"):
            for fig in re.findall(
                r'<figure class="idea-photo napkin-sketch">(.*?)</figure>',
                page.read_text(),
                re.DOTALL,
            ):
                self.assertEqual(fig.count('<picture class="ink">'), 1, page)
                self.assertEqual(fig.count("<img "), 1, page)
                self.assertEqual(fig.count("<source "), 1, page)
                light, = re.findall(r'<img src="/([^"]+)"', fig)
                dark, = re.findall(r'<source media="screen and \(prefers-color-scheme: dark\)" srcset="/([^"]+)"', fig)
                self.assertTrue(light.endswith("-light.webp"), page)
                self.assertEqual(dark, light.replace("-light.", "-dark."), page)
                self.assertEqual(len(re.findall(r'alt="([^"]+)"', fig)), 1, page)
                self.assertRegex(fig, r"<figcaption>.+?</figcaption>")
                used.update([light, dark])
        self.assertEqual(used, expected)

    def assert_registered(self, folder, slug):
        with Image.open(folder / f"{slug}-light.webp") as light, Image.open(
            folder / f"{slug}-dark.webp"
        ) as dark:
            alpha = light.getchannel("A")
            self.assertEqual(alpha.tobytes(), dark.getchannel("A").tobytes())
            self.assertLess(sum(alpha.histogram()[48:]), light.width * light.height * 0.45)
            self.assertNotEqual(light.tobytes(), dark.tobytes())

    def test_spot_illustrations(self):
        payload = art.render_input("A raised eyebrow")
        self.assertEqual(payload["endpoint"], "google/nano-banana-3")
        self.assertNotIn("image_urls", payload["input"])
        index = json.loads((art.ROOT / "apps/site/assets/illustrations.json").read_text())
        folder = art.ROOT / "apps/web/public/art"
        names = set()
        for slug, item in index.items():
            with self.subTest(spot=slug):
                self.assertTrue(item["subject"].strip() and item["alt"].strip())
                self.assertIn(item["style"], ["studio", "ink"])
                if item["style"] == "ink":
                    self.assert_registered(folder, slug)
                    names.update([f"{slug}-light.webp", f"{slug}-dark.webp"])
                else:
                    names.add(f"{slug}.webp")
        self.assertEqual({file.name for file in folder.glob("*.webp")}, names)
        for name in names:
            with Image.open(folder / name) as image:
                self.assertEqual((image.size, image.mode), (art.SIZE, "RGBA"))
                self.assertEqual(image.getchannel("A").getextrema(), (0, 255))

    def test_old_paper_and_native_ink_leave_the_center_open(self):
        with tempfile.TemporaryDirectory() as folder:
            dest = Path(folder)
            raw = dest / "source.png"
            for style in ["paper", "ballpoint", "ink"]:
                img = Image.new("RGBA", (180, 120))
                draw = ImageDraw.Draw(img)
                if style == "paper":
                    draw.rectangle((12, 12, 164, 105), fill="#eeeeee")
                draw.ellipse((25, 25, 140, 90), outline="#192450", width=4)
                img.save(raw)
                art.recomposite_napkin(raw, dest, style, style=style)
                self.assert_registered(dest, style)
                with Image.open(dest / f"{style}-light.webp") as result:
                    self.assertEqual(result.getpixel((70, 50))[3], 0)
                    self.assertGreater(result.getpixel((25, 58))[3], 180)
            art.recomposite_napkin(raw, dest, "model", style="studio")
            self.assertTrue((dest / "model.webp").exists())
            self.assertFalse((dest / "model-dark.webp").exists())


if __name__ == "__main__":
    unittest.main()
