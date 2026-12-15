#!/usr/bin/env python3
"""Submit the Effect UI form to a disposable local Worker with a local D1 binding."""

import argparse
import json
import subprocess
from urllib.parse import urlsplit
from uuid import uuid4


def run(origin):
    session = f"suggestion-{uuid4().hex}"
    command = ["agent-browser", "--session", session, "--allowed-domains", urlsplit(origin).hostname]

    def browser(*args):
        result = subprocess.run([*command, *args, "--json"], capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(result.stderr or result.stdout)
        return json.loads(result.stdout)["data"]

    try:
        browser("open", f"{origin}/patterns")
        browser("wait", "--fn", "document.querySelector('#reader-effect-ui')?.dataset.hydrated === 'true'")
        form_is_local = browser("eval", f"""location.origin === {json.dumps(origin)} &&
          document.querySelector('#suggest-video')?.action === {json.dumps(origin + '/api/suggest-video')} &&
          document.querySelector('#suggest-video')?.method === 'post'""")["result"]
        if form_is_local is not True:
            raise RuntimeError("Suggestion form does not post to the approved local Worker")

        browser("fill", "#suggestion-url", f"https://www.youtube.com/@localqa{uuid4().hex[:12]}")
        browser("fill", "#suggestion-why", "Disposable local browser regression test.")
        browser("click", "#suggest-video button[type=submit]")
        browser("wait", "--fn", "location.pathname === '/api/suggest-video' && document.readyState === 'complete'")
        proof = browser("eval", """({origin: location.origin,
          status: performance.getEntriesByType('navigation')[0]?.responseStatus,
          body: document.body.textContent.trim()})""")["result"]
        expected = {"origin": origin, "status": 201, "body": "Thanks. Your suggestion was saved for review."}
        if proof != expected:
            raise RuntimeError(f"Unexpected local suggestion response: {proof!r}")

        print(f"{proof['status']} {proof['body']}")
    finally:
        subprocess.run([*command, "close"], capture_output=True, check=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="A portless .localhost URL for your disposable local Worker")
    args = parser.parse_args()
    origin = urlsplit(args.origin)
    if (
        origin.scheme != "http" or not origin.hostname or not origin.hostname.endswith(".localhost")
        or origin.username or origin.password or origin.path not in ("", "/") or origin.query or origin.fragment
    ):
        parser.error("Use a plain HTTP .localhost origin and a disposable local D1 binding")
    run(args.origin.rstrip("/"))
