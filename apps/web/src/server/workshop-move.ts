import { siteHost, socialOrigin } from "../../../site/src/social.js";
import { notebookKeys } from "../features/bench-notebook.js";

const oldHost = "joel.build";

const movePath = "/move-notes";

const keys = [...notebookKeys, "joel_build_skills_done_v1", "joel-build:mode"];

const saveScript = `
document.querySelector("button").onclick = () => {
  try {
    const entries = keys.map(k => [k,localStorage.getItem(k)]).filter(([,v]) => v !== null);
    if (!entries.length) {
      statusLine.textContent = "No entries in this browser. Try the device and browser you used at the bench.";
      return;
    }
    const file = new Blob([JSON.stringify({workshop:1, data:Object.fromEntries(entries)})], {type:"application/json"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "weird-robots-notes.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    statusLine.textContent = "Keep the file private. Now open Weird Robots and choose the file.";
  } catch {
    statusLine.textContent = "Your browser blocked access to site data. Your original entries are unchanged.";
  }
};`;

const loadScript = `
document.querySelector("input").onchange = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  let copied = 0, kept = 0;
  try {
    if (file.size > 32 * 1024 * 1024) throw new Error();
    const {workshop, data} = JSON.parse(await file.text());
    if (workshop !== 1 || !data || typeof data !== "object") throw new Error();
    const found = keys.filter(k => typeof data[k] === "string");
    if (!found.length) throw new Error();
    for (const key of found) {
      if (localStorage.getItem(key) !== null) { kept++; continue; }
      localStorage.setItem(key, data[key]);
      copied++;
    }
    statusLine.textContent = "Copied " + copied + " entries. Kept " + kept + " existing entries. Open the notebook to check them.";
  } catch {
    statusLine.textContent = "Copied " + copied + " entries. Check the backup file and available browser storage, then try again. Keep the original.";
  }
};`;

const notebookMove = (old: boolean, head: boolean) => {
  const controls = old
    ? `<p>Use the browser where you wrote your notes. Save a private copy of the six eye sessions, your skill checks and your theme. The originals stay here.</p>
<button type="button">Save my backup</button>
<p>Next, <a href="${socialOrigin}${movePath}">open Weird Robots to restore it</a>.</p>`
    : `<p>First, <a href="https://${oldHost}${movePath}">save your backup on the old site</a> using the browser you used at the bench.</p>
<p>Choose the JSON file to fill in missing entries. Anything already saved here takes priority.</p>
<label>Restore a backup <input type="file" accept=".json,application/json"></label>`;

  return new Response(
    head
      ? null
      : `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Move my bench notes · Weird Robots</title>
<style>html{color-scheme:light dark}body{margin:8vh auto;max-width:34em;padding:1em;font:1.15em/1.5 system-ui}button,input{font:inherit;padding:.4em;max-width:100%;box-sizing:border-box}output{display:block;font-weight:bold}</style>
</head><body><main><h1>Move my bench notes</h1>${controls}
<noscript>Allow JavaScript to read this browser’s local storage.</noscript>
<output aria-live="polite"></output><p>The file stays on your device. Nothing is uploaded.</p>
<a href="${socialOrigin}/projects/eyeball">Back to the notebook</a></main>
<script>const keys = ${JSON.stringify(keys)}, statusLine = document.querySelector("output");${old ? saveScript : loadScript}</script>
</body></html>`,
    {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex",
      },
    }
  );
};

export const workshopMove = (url: URL, method: string) => {
  const { hostname, pathname, search } = url;
  const read = method === "GET" || method === "HEAD";

  const transfer =
    read &&
    pathname === movePath &&
    (hostname === siteHost || hostname === oldHost);

  if (url.protocol === "http:" && (hostname === siteHost || transfer)) {
    return new Response(null, {
      status: read ? 301 : 308,
      headers: { Location: `https://${hostname}${pathname}${search}` },
    });
  }

  if (transfer) {
    return notebookMove(hostname === oldHost, method === "HEAD");
  }

  if (hostname === oldHost || hostname === `www.${siteHost}`) {
    return new Response(null, {
      status: read ? 301 : 308,
      headers: { Location: `${socialOrigin}${pathname}${search}` },
    });
  }

  if (read && pathname === "/og.png") {
    return new Response(null, {
      status: 301,
      headers: { Location: "/og/projects/moth-concierge.png" },
    });
  }

  return null;
};
