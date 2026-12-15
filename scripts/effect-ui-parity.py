#!/usr/bin/env python3
"""Compare public HTML and startup JS for two weirdrobots.com static exports."""

import argparse
import difflib
import gzip
from functools import cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit


BOOLEAN_ATTRS = {"checked", "controls", "disabled", "open", "playsinline", "required", "selected"}


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.in_body = False
        self.script = None
        self.visible = []
        self.document = []
        self.javascript = set()
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "body":
            self.in_body = True
        if tag == "script":
            self.script = attrs.get("type", "script")
            src = attrs.get("src")
            if src:
                self.javascript.add(src)
                if self.script != "module":
                    self.document.append((tag, pairs))
        elif tag == "link" and attrs.get("rel") == "modulepreload":
            self.javascript.add(attrs["href"])
        elif tag == "link" and attrs.get("rel") == "stylesheet":
            self.document.append((tag, "stylesheet"))
        elif tag in {"title", "meta", "link"} or (
            self.in_body
            and attrs.get("id") not in {"root", "reader-effect-ui"}
        ):
            self.document.append((tag, sorted(
                (key, "" if value is None or key in BOOLEAN_ATTRS else value) for key, value in pairs
                if not key.startswith("data-foldkit-")
            )))

    def handle_endtag(self, tag):
        if tag == "script":
            self.script = None
        elif tag == "body":
            self.in_body = False

    def handle_data(self, data):
        if self.script == "application/ld+json":
            self.document.append(("json-ld", data))
        elif self.script is None and self.in_body:
            self.visible.append(data)
        elif self.script is None and data.strip():
            self.document.append(("head-text", data.strip()))

    def sizes(self, root):
        chunks = [asset_sizes(root / urlsplit(url).path.lstrip("/"))
                  for url in self.javascript if urlsplit(url).path.endswith(".js")]
        return sum(raw for raw, _ in chunks), sum(zip_size for _, zip_size in chunks)

    def snapshot(self):
        return [" ".join("".join(self.visible).split()), *map(repr, self.document)]


@cache
def asset_sizes(path):
    raw = path.read_bytes()
    return len(raw), len(gzip.compress(raw, mtime=0))


def report(before, after, sizes):
    before_pages = {f.relative_to(before) for f in before.rglob("index.html")}
    after_pages = {f.relative_to(after) for f in after.rglob("index.html")}
    for file in sorted(before_pages ^ after_pages):
        print(f"Route {'removed' if file in before_pages else 'added'}: {file}")

    failures = len(before_pages ^ after_pages)
    with sizes.open("w") as output:
        print(
            "route\traw_before\traw_after\tgzip_before\tgzip_after"
            "\thtml_gzip_before\thtml_gzip_after\ttransfer_gzip_before\ttransfer_gzip_after",
            file=output,
        )
        for file in sorted(before_pages & after_pages):
            before_html = (before / file).read_bytes()
            after_html = (after / file).read_bytes()
            a, b = (Page(html.decode("utf-8")) for html in (before_html, after_html))
            route = "/" if file.parent == Path(".") else f"/{file.parent}"
            raw_a, gzip_a = a.sizes(before)
            raw_b, gzip_b = b.sizes(after)
            html_a, html_b = (len(gzip.compress(html, mtime=0))
                              for html in (before_html, after_html))
            print(route, raw_a, raw_b, gzip_a, gzip_b, html_a, html_b,
                  gzip_a + html_a, gzip_b + html_b, sep="\t", file=output)
            baseline, candidate = a.snapshot(), b.snapshot()
            if baseline != candidate:
                failures += 1
                print("\n".join(difflib.unified_diff(
                    baseline, candidate, f"base{route}", f"head{route}", lineterm=""
                )))

    print(f"Compared {len(before_pages & after_pages)} routes; {failures} have parity diffs.")
    return int(failures != 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("sizes", type=Path, help="Write per-route JS sizes as TSV")
    args = parser.parse_args()
    raise SystemExit(report(args.before, args.after, args.sizes))
