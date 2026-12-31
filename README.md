# Weird Robots

[Weird Robots](https://weirdrobots.com/) is Joel Hooks’ public workshop notebook. Start with a [cardboard eyebrow](https://weirdrobots.com/projects/eyeball/four-bar-linkage), the [Moth Concierge](https://weirdrobots.com/projects/moth-concierge) animation study, or [research on makers and YouTube](https://weirdrobots.com/maker). The reader builds on [rat-stack](https://ratstack.sh).

Find **@weird_robots** on [YouTube](https://www.youtube.com/@weird_robots) and [X](https://x.com/weird_robots).

The canonical origin is defined in [social.ts](apps/site/src/social.ts). See [production and redirects](CUTOVER.md) for the guarded deploy and the optional browser notebook transfer.

## Build

Use Node 24.18.0 and pnpm 11.3.0. To run the workshop locally, start from a fresh checkout.

```sh
git clone https://github.com/badass-courses/weird-robots.git
cd weird-robots
pnpm install --frozen-lockfile
pnpm turbo run check test build --summarize
pnpm dev
```

Open a pull request against `main` for a change. For a build correction, include the page, the step you tried and what happened. The local build uses the committed source and artwork. It needs no production accounts or image generation.

Vite exports directory-index HTML and assets to `apps/web/dist/client/`. Vite also emits the Effect UI SSR Worker separately in `apps/web/dist/server/`. Public pages are indexable. A review host must add its own noindex header.

## Images and sharing

Each page gets a 1200 × 630 PNG. The layout measures its title in the bundled Inter fonts, draws the address in JetBrains Mono and uses a page illustration or a section drawing. Set `preview.headline`, `subtitle`, `art`, `artAlt` or `theme` in a page to tune a print. The three themes are `paper`, `ink` and `split`. Keep detailed dimensions on the full diagrams.

Use the [illustration skill](.agents/skills/napkin-sketches/SKILL.md) to prepare and review new artwork separately. The build runs offline using committed files. It validates each theme pair, SVG descriptions, visible figure captions and the hashes of the artwork used for each print. To review a contact sheet after building, run `uv run tools/og-art/proof.py /tmp/prints.png`. Add page paths to select your own set.

[Visual index](https://weirdrobots.com/visuals.md) · [JSON](https://weirdrobots.com/visuals.json) · [Example page description](https://weirdrobots.com/og/home.json). Each page links to its own JSON with `rel="describedby"`. These files describe the images. The research evidence inventory remains independent.

The deploy script runs `pnpm --filter @rat-stack/site smoke:og` against every page, versioned PNG and corresponding JSON as `Twitterbot/1.0`.

The [Moth Concierge source](tools/wiki-blueprints/WR-0001.html) and the [drawing guides](.agents/skills/napkin-sketches/references/guides/) are bundled here. Run `python3 tools/wiki-blueprints/moth_concierge.py` to regenerate the Moth SVGs. The optional glossary, idea and Steam Deck drawing generators expect the Blueprint Diagrams scripts directory on `PYTHONPATH` with `blueprint_kit.py` and `validate_blueprint.py`. The website build reads the checked-in SVGs directly.

## Agent tools

Connect an MCP client to `https://weirdrobots.com/mcp` using Streamable HTTP. The server supports protocol `2026-07-28` and earlier revisions supported by Effect's Streamable HTTP transport. It exposes the same nine read tools as WebMCP (pattern research plus project curriculum tools), plus five [Skills over MCP](https://github.com/modelcontextprotocol/ext-skills) skills sourced from `skills/` and indexed at `/.well-known/agent-skills/index.json`. There is no sign-in and no write tool. The endpoint requires the Worker; it is not part of the static export.

### Browser tools

WebMCP-capable browsers can read the creation patterns, tagged videos, channel breakdowns, creator matrix, YouTube playbook, and project build curriculum (`list_projects`, `read_project_unit`, `search_curriculum`). The nine tools are read-only. Use `read_pattern_library` for the language index, or pass a path such as `/patterns/series-arc` or `/examples/hhrps41m8eu-952`. They use the same public data as the rendered pages, and the wiki works without WebMCP. Site links in tool results are relative to the wiki origin; YouTube links go directly to the source. A `null` timestamp means the evidence did not record one.

To try the static export locally, enable Chrome’s `chrome://flags/#enable-webmcp-testing` flag or launch Chromium with `--enable-features=WebMCP`. On a supported build, use `await document.modelContext.getTools()` and pass a discovered tool to `document.modelContext.executeTool(tool, args)`.

The previous Chrome WebMCP trial registration applied only to the former origin. Weird Robots detects native browser support. Clients without it can use the Streamable HTTP endpoint. A new trial would require a [registration](https://developer.chrome.com/origintrials/) for the new origin.

The [WebMCP draft](https://webmachinelearning.github.io/webmcp/), [explainer](https://github.com/webmachinelearning/webmcp), [Chrome guide](https://developer.chrome.com/docs/ai/webmcp) and [Chrome Platform Status](https://chromestatus.com/feature/5117755740913664) were checked November 24, 2026. Browser support is experimental.

### Video suggestions

The suggestion form and WebMCP tool are off by default. Set `VITE_SUGGEST_VIDEO=1` for an enabled build. The form appears on `/patterns`. The tool only fills in the URL and reason. A person must press **Submit suggestion** to send it to the same-origin Worker endpoint.

The Worker accepts HTTPS YouTube video and channel links and saves only pending rows in the `SUGGESTIONS` D1 binding. It allows up to 30 submissions per rolling hour and one per canonical URL in that window. Suggestions never enter the download queue. The site has no public read endpoint for suggestions. To disable intake again, remove the flag and rebuild the Worker and static assets; retain D1 and its moderation rows.

## Edit

- Edit the maker wiki in `.brain/resources/wiki/` and the project pages in `.brain/resources/projects/`. The latter also holds the site hub.
- For a shop, add a dated inventory in `.brain/resources/wiki/shops/<slug>.svx` and a matching row in `.brain/data/shops.json`. Cite the same timed example in both. The build fills the comparison table in `shops.svx`. Link an existing channel profile from the inventory to give it a backlink.
- Add a row to `.brain/data/channels.json`. Use a unique slug, an exact source date and figures, the channel URL and “Not recorded.” for unknown fields. The index, detail page and prerender manifest update from that row. The trigger field records a standout title when the research names one; it does not claim causality.
- To override a channel or video tier, add one entry to `.brain/data/tiers.json`: `{"slug":"sea2shed","tier":"S","why":"Your reason"}`. For a video, use its YouTube ID as `slug`. The site marks this as Joel’s placement. Generation writes the combined placements, inputs, unranked records and overrides to `apps/site/dist/tiers.json`.
- Edit watch picks in `.brain/data/watch.json`. Keep the snapshot in `.brain/data/watch-evidence.json` fixed for this research pass. The build checks each pick against it and produces `/watch` and its playlist links.
- Keep the seed evidence in `.brain/data/seed-evidence.json` fixed. It is the public figure-and-URL inventory from the retained seed, by route. New rows don't require changes there.
- Edit the pattern language in `.brain/data/pattern-library.json`. Each pattern has a stable slug, name, scale, context, problem, solution, consequences, reciprocal `up` and `down` lists, and a status. Examples share one ID per video and moment. Use `surface: "title"` with `t: null` for title evidence and `surface: "transcript"` with integer seconds for a checked moment. Use known creator and channel slugs and paraphrase the source. Per-pattern `receipts` preserve different paraphrases for a shared moment and specify leads, sequence IDs, or the shot review surface.
- The evidence bar counts eligible groups from the reviewed `corpus` and counts each maker once. Channel and series groups need two different videos; series also needs the same sequence. Shot evidence needs the spoken device, a frame check, or an authored breakdown that documents the shot. Use `pattern` for two qualifying makers, otherwise `hypothesis` with a non-empty `confirms`. See `apps/site/scripts/pattern-library.ts`.
- A legacy URL can keep its record, stay in `earlierResearch` with a reason, or use a permanent `redirects` entry with a verified target page and optional anchor. Authored video breakdowns take precedence over sampled-upload pages at the same URL.
- The historical tag browser and creator matrix still use `.brain/data/pattern-tags.json`. Short source excerpts identify their source. These tags are separate from library evidence.
- Update `.brain/data/channel-watch-metadata.json` with public watch-page fields for the existing picks. If no watch-page figure is available, the channel breakdown keeps the saved feed's views and publish date and leaves length and chapters unknown. This file does not change `/watch` ranks or playlists.
- Place an inline video on its own line with `<video-player provider="mux" video-id="PLAYBACK_ID" title="Video title" poster-time="55"></video-player>`. Use `provider="youtube"` with the YouTube ID and no poster time for YouTube. Include a direct link after the player for readers without JavaScript. Omit `poster-time` when the source doesn't specify one. For a public Mux caption track, provide `caption-id`, `caption-language` (for example, `en`), and `caption-label` together.
- For DNS, credentials and launch sequencing, read [CUTOVER.md](CUTOVER.md).
