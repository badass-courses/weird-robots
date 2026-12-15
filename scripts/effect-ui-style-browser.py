#!/usr/bin/env python3
"""Check screenshot parity for representative pages in two local static exports."""

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4


ROUTES = (
    "/",
    "/playbook/",
    "/examples/mwibtbumd1q-0/",
    "/patterns/by-creator/",
    "/maker/",
    "/fields/",
    "/glossary/",
    "/method/",
    "/skills/",
    "/studio/",
    "/channels/sea2shed/",
    "/watch/",
    "/projects/parol6/timelapses/",
    "/references/",
)


def check(before, after):
    session = f"style-parity-{uuid4().hex}"
    domains = ",".join(urlsplit(origin).hostname for origin in (before, after))
    command = ["agent-browser", "--session", session, "--allowed-domains", domains]

    def browser(*args):
        result = subprocess.run([*command, *args, "--json"], capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(result.stderr or result.stdout)
        return json.loads(result.stdout)["data"]

    with tempfile.TemporaryDirectory(prefix="effect-ui-style-") as scratch:
        def screenshot(origin, path, filename):
            browser("open", origin + path)
            browser("wait", "--fn", """document.fonts.status === 'loaded' &&
              [...document.images].filter(img => img.getBoundingClientRect().top < innerHeight &&
                new URL(img.src).origin === location.origin).every(img => img.complete && img.naturalWidth > 0)""")
            browser("wait", "--fn", "!document.querySelector('[data-foldkit-app]')")
            if origin == after:
                browser("wait", "--fn", "document.querySelector('#reader-effect-ui')?.dataset.hydrated === 'true'")
            target = Path(scratch) / filename
            browser("screenshot", str(target))
            return hashlib.sha256(target.read_bytes()).hexdigest()

        try:
            for width, height in ((1440, 900), (390, 844)):
                browser("set", "viewport", str(width), str(height))
                for route in ROUTES:
                    base = screenshot(before, route, "before.png")
                    head = screenshot(after, route, "after.png")
                    if base != head:
                        raise RuntimeError(f"Screenshot changed: {route} at {width}×{height}")
                    print(f"{width}x{height}\t{route}\t{head}")
        finally:
            subprocess.run([*command, "close"], capture_output=True, check=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", help="A .localhost origin serving the pre-migration export")
    parser.add_argument("after", help="A .localhost origin serving the Effect UI export")
    args = parser.parse_args()
    for url in (args.before, args.after):
        origin = urlsplit(url)
        if origin.scheme != "http" or not origin.hostname or not origin.hostname.endswith(".localhost"):
            parser.error("Use named local HTTP origins for both static exports")
    check(args.before.rstrip("/"), args.after.rstrip("/"))
