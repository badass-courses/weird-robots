import { expect, it } from "@effect/vitest";
import redirects from "@rat-stack/site/redirects" with { type: "json" };
import { Effect } from "effect";

import { ReaderNode } from "../../site/src/reader-node.js";
import { SocialMetadataSchema } from "../../site/src/social.js";
import { fetchPage, renderWikiPage } from "../src/entry.server.js";
import { suggestionEnabled } from "../src/suggestion-config.js";

const responseFor = (path: string, method = "GET", headers?: HeadersInit) =>
  Effect.tryPromise(() =>
    fetchPage(
      new Request(`https://weirdrobots.com${path}`, {
        method,
        headers: new Headers(headers),
      })
    )
  );

it.effect("server-renders a nested route that search engines may index", () =>
  Effect.gen(function* ssr() {
    const response = yield* responseFor("/channels/rewildingjude/");
    const html = yield* Effect.tryPromise(() => response.text());

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
    expect(html).toMatch(/<h1\b[^>]*>Rewilding Jude<\/h1>/u);
    expect(html).not.toContain("webmcp-origin-trial");
    expect(html).toContain('<meta name="theme-color" content="#ffffff">');
    expect(html).toContain('localStorage.getItem("joel-build:mode")');
    expect(
      html.indexOf('localStorage.getItem("joel-build:mode")')
    ).toBeLessThan(html.indexOf("</head>"));
    expect(html).toContain('class="theme-toggle"');
    expect(html).not.toContain('name="robots"');
  })
);

it.effect(
  "attaches the Effect UI handoff and reader assets to plain pages",
  () =>
    Effect.gen(function* readerEntries() {
      const playbook = yield* responseFor("/playbook");
      const migrated = yield* Effect.tryPromise(() => playbook.text());

      expect(migrated).toContain('id="reader-effect-ui-handoff"');
      expect(migrated).toContain('src="/src/client/effect-ui/entry.ts"');
      expect(migrated).toContain(
        'property="og:url" content="https://weirdrobots.com/playbook"'
      );
      expect(migrated).not.toContain("data-foldkit-app");

      const studio = yield* responseFor("/studio");
      const studioHtml = yield* Effect.tryPromise(() => studio.text());

      expect(studioHtml).toContain('id="reader-effect-ui-handoff"');
      expect(studioHtml).toContain('src="/src/client/effect-ui/entry.ts"');
      expect(studioHtml).not.toContain("data-foldkit-app");

      const references = yield* responseFor("/references");
      const referenceHtml = yield* Effect.tryPromise(() => references.text());

      expect(referenceHtml).toContain('id="reader-effect-ui-handoff"');
      expect(referenceHtml).toContain('src="/src/client/effect-ui/entry.ts"');
      expect(referenceHtml).not.toContain("data-foldkit-app");

      const head = yield* responseFor("/playbook", "HEAD");

      expect(head.status).toBe(200);
      expect(head.body).toBeNull();
      expect(head.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    })
);

it.effect(
  "selects the skills entry only for a reader containing a skill tree",
  () =>
    Effect.gen(function* fallback() {
      const video = ReaderNode.Video({
        source: { provider: "youtube", id: "dQw4w9WgXcQ", title: "Example" },
      });

      const skillTree = ReaderNode.SkillTree({ graph: "skills" });

      const blueprintSim = ReaderNode.BlueprintSim({
        sim: {
          kind: "four-bar",
          fallback: "/blueprints/four-bar.svg",
          title: "Four-bar linkage",
          caption: "Linkage diagram",
        },
      });

      const cases = [
        {
          child: video,
          entry: "entry.ts",
          marker: 'aria-label="Play: Example"',
        },
        {
          child: skillTree,
          entry: "skills-entry.ts",
          marker: 'aria-label="Interactive skill tree"',
        },
        {
          child: blueprintSim,
          entry: "blueprints-entry.ts",
          marker:
            '<img class="blueprint-sim-fallback" src="/blueprints/four-bar.svg" alt="Four-bar linkage" loading="lazy"',
        },
      ] as const;

      for (const { child, entry, marker } of cases) {
        const response = yield* renderWikiPage({
          social: SocialMetadataSchema.make({
            description: "Example video",
            imageAlt: "Example video poster",
            imagePath: "/og/fixture.png",
          }),
          path: "/patterns/series-arc",
          title: "Series arc",
          found: "",
          related: [],
          nodes: [
            ReaderNode.Element({
              tag: "section",
              attributes: [],
              children: [child],
            }),
          ],
        });

        const html = yield* Effect.tryPromise(() => response.text());

        expect(response.status).toBe(200);
        expect(html).toContain(`src="/src/client/effect-ui/${entry}"`);
        expect(html).not.toContain('data-foldkit-app="app"');
        expect(html).toContain('id="reader-effect-ui-handoff"');
        expect(html).toContain(marker);
      }
    })
);

it.effect(
  "keeps the suggestion form on the patterns index behind its flag",
  () =>
    Effect.gen(function* patternForm() {
      const index = yield* responseFor("/patterns");
      const detail = yield* responseFor("/patterns/series-arc");
      const patterns = yield* Effect.tryPromise(() => index.text());
      const seriesArc = yield* Effect.tryPromise(() => detail.text());

      expect(patterns).toContain('id="reader-effect-ui-handoff"');
      expect(patterns.includes('action="/api/suggest-video"')).toBe(
        suggestionEnabled
      );
      expect(patterns.includes('id="suggest-video"')).toBe(suggestionEnabled);
      expect(patterns.includes("Submit suggestion")).toBe(suggestionEnabled);
      expect(seriesArc).toContain('id="reader-effect-ui-handoff"');
      expect(seriesArc).not.toContain('id="suggest-video"');
    })
);

it.effect(
  "permanently redirects each retired pattern without dropping fragments",
  () =>
    Effect.gen(function* checkRedirects() {
      expect(Object.keys(redirects)).toHaveLength(5);

      for (const [from, target] of Object.entries(redirects)) {
        const get = yield* responseFor(from);
        const head = yield* responseFor(`${from}/`, "HEAD");

        for (const response of [get, head]) {
          expect(response.status, from).toBe(301);
          expect(response.headers.get("Location"), from).toBe(target);
        }
      }
    })
);

it.effect("does not serve a document to an asset or JSON request", () =>
  Effect.gen(function* negotiate() {
    const file = yield* responseFor("/assets/missing%2Ejs");
    expect(file.status).toBe(404);
    expect(file.body).toBeNull();
    expect(file.headers.get("Vary")).toBeNull();

    const image = yield* responseFor("/playbook", "GET", {
      "Sec-Fetch-Dest": "image",
    });

    expect(image.status).toBe(404);
    expect(image.headers.get("Vary")).toBe("Sec-Fetch-Dest");

    const refused = yield* responseFor("/playbook", "GET", {
      Accept: "*/*;q=1, text/html;q=0",
    });

    expect(refused.status).toBe(404);
    expect(refused.headers.get("Vary")).toBe("Accept, Sec-Fetch-Dest");

    const accepted = yield* responseFor("/playbook", "GET", {
      Accept: "text/*;q=0.8",
    });

    expect(accepted.status).toBe(200);
    expect(accepted.headers.get("Vary")).toBe("Accept, Sec-Fetch-Dest");
  })
);

it.effect("rejects missing routes and non-reader methods", () =>
  Effect.gen(function* rejectedRequests() {
    const notFound = yield* responseFor("/not-a-page");
    const notFoundHead = yield* responseFor("/not-a-page", "HEAD");
    const xssNotFound = yield* responseFor("/<script>alert(1)</script>");
    const post = yield* responseFor("/", "POST");

    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("Content-Type")).toContain("text/html");
    expect(notFound.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(notFoundHead.status).toBe(404);
    expect(notFoundHead.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(notFoundHead.body).toBeNull();

    const html = yield* Effect.tryPromise(() => notFound.text());
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain("404 — Detached at layer 0");
    expect(html).toContain("<code>/not-a-page</code>");
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/projects/ideas"');
    expect(html).toContain('href="/projects"');
    expect(html).toContain('href="/skills"');
    expect(html).toContain("DWG 404");

    expect(xssNotFound.status).toBe(404);
    const xssHtml = yield* Effect.tryPromise(() => xssNotFound.text());
    expect(xssHtml).not.toContain("<script>alert(1)</script>");
    expect(xssHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    expect(post.status).toBe(405);
    expect(post.headers.get("Allow")).toBe("GET, HEAD");
  })
);

it.effect(
  "moves all old web links before the static asset layer, preserving the exact path and query",
  () =>
    Effect.gen(function* verifyHosts() {
      let calls = 0;

      const bindings = {
        ASSETS: {
          fetch: (request: Request) => {
            calls += 1;

            return Promise.resolve(
              new Response("static", {
                status: request.url.endsWith("unknown") ? 404 : 200,
              })
            );
          },
        },
      };

      for (const host of ["joel.build", "www.weirdrobots.com"]) {
        for (const path of [
          "/",
          "/projects/eyeball/?a=a%20b&a=c",
          "/og/home.png?v=2",
          "//example.org/test",
          "/lost%20file",
          "/.well-known/agent-skills/index.json",
        ]) {
          const response = yield* Effect.promise(() =>
            fetchPage(new Request(`https://${host}${path}`), bindings)
          );

          expect(response.status).toBe(301);
          expect(response.headers.get("Location")).toBe(
            `https://weirdrobots.com${path}`
          );
        }

        const post = yield* Effect.promise(() =>
          fetchPage(
            new Request(`https://${host}/mcp`, { method: "POST" }),
            bindings
          )
        );

        expect(post.status).toBe(308);
        expect(post.headers.get("Location")).toBe(
          "https://weirdrobots.com/mcp"
        );
      }

      expect(calls).toBe(0);

      const home = yield* Effect.promise(() =>
        fetchPage(new Request("https://weirdrobots.com/"), bindings)
      );

      expect(yield* Effect.promise(() => home.text())).toBe("static");

      const missing = yield* Effect.promise(() =>
        fetchPage(new Request("https://weirdrobots.com/unknown"), bindings)
      );

      expect(missing.status).toBe(404);
      expect(missing.headers.get("X-Robots-Tag")).toBe("noindex");
      expect(calls).toBe(2);
      const original = yield* responseFor("/og.png");
      expect(original.headers.get("Location")).toBe(
        "/og/projects/moth-concierge.png"
      );
    })
);

it.effect("provides a private one-way backup page at each origin", () =>
  Effect.gen(function* verifyNotebookMove() {
    const old = yield* Effect.promise(() =>
      fetchPage(new Request("https://joel.build/move-notes"))
    );

    const current = yield* responseFor("/move-notes");

    for (const page of [old, current]) {
      expect(page.status).toBe(200);
      expect(page.headers.get("Cache-Control")).toBe("no-store");
      expect(page.headers.get("X-Robots-Tag")).toBe("noindex");
      expect(page.headers.get("Content-Security-Policy")).toContain(
        "default-src 'none'"
      );
    }

    const save = yield* Effect.promise(() => old.text());
    const restore = yield* Effect.promise(() => current.text());
    expect(save).toContain("Save my backup");
    expect(save).not.toContain("localStorage.setItem");
    expect(restore).toContain('type="file"');
    expect(restore).toContain("joel_build_skills_done_v1");
    expect(restore).toContain("joel-build:eye:v1:four-bar-linkage:note");
  })
);

it.effect(
  "keeps workshop data on HTTPS and the backup reader on its original host",
  () =>
    Effect.gen(function* verifyHttps() {
      for (const [requestUrl, target, method, code] of [
        [
          "http://weirdrobots.com/projects?build=1",
          "https://weirdrobots.com/projects?build=1",
          "GET",
          301,
        ],
        [
          "http://weirdrobots.com/mcp",
          "https://weirdrobots.com/mcp",
          "POST",
          308,
        ],
        [
          "http://joel.build/move-notes",
          "https://joel.build/move-notes",
          "GET",
          301,
        ],
        [
          "http://www.weirdrobots.com/skills",
          "https://weirdrobots.com/skills",
          "HEAD",
          301,
        ],
        [
          "http://joel.build/projects/eyeball",
          "https://weirdrobots.com/projects/eyeball",
          "GET",
          301,
        ],
      ] as const) {
        const response = yield* Effect.promise(() =>
          fetchPage(new Request(requestUrl, { method }))
        );

        expect(response.status).toBe(code);
        expect(response.headers.get("Location")).toBe(target);
      }
    })
);
