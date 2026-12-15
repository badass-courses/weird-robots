---
name: write-a-roam-wiki-page
description: Author or revise weirdrobots.com Roam-style atomic wiki and project pages with backlinks, first-use glossary links, video fallbacks, and public provenance.
---

# Write a Roam wiki page

Keep `weirdrobots.com` an atomic, linked public graph. Every page teaches one concrete build, concept, creator, or pattern from checked sources. See `references/svx-and-data-contracts.md` for schemas, routes, and build commands.

## 1. Keep nodes atomic and link as you work

- Give one page one clear subject (one bench session, concept, creator breakdown, or pattern). **One bench session = one calm atomic page** — never stack multiple multi-hour builds onto a single scroll wall.
- Split dense CAD dimensions, SolidCraft parameter blocks, and full BOM/shopping carts onto dedicated linked Roam reference pages (such as `/projects/<project>/cad-specs` and `/projects/<project>/bench-kit`) so lesson prose stays calm and focused.
- Link to the canonical page instead of copying explanations or stats across files.
- Update related project pages, cross-links, and `.brain/resources/projects/hub.svx` in the same merge whenever you add a page or top-level section.
- Rely on the build graph for incoming context (`apps/site/scripts/backlink-context.ts`), and add explicit forward links (`Previous · Next` footers for sequential builds) where a reader needs the next step.

## 2. Respect the jargon onion

- Keep `/` (`hub.svx`) and top-level project intros plain and jargon-free.
- Earn jargon one concept at a time: explain the physical intuition in plain English first right when the builder's hands hit the problem, then name the term and link it. Never fire half a dozen unfamiliar technical terms into an opening sentence.
- Never leave isolated per-page `## Terms` glossaries at the bottom of wiki or project pages. Give every domain term its own atomic Roam glossary page in `.brain/resources/wiki/glossary/<slug>.svx` and link its first natural use in prose to `/glossary/<slug>` (never `/glossary#<slug>`).
- Atomic `/glossary/<slug>` pages rely on the rendered `Glossary` breadcrumb for back-navigation. Do **not** repeat a redundant `Part of [Glossary](/glossary).` line at the top; start directly with the opening definition sentence under frontmatter.
- Keep `.brain/resources/wiki/glossary/index.svx` as a standard A–Z bare-link index: a one-line intro, an A–Z letter jump bar (`[B](#b) · ...`), and `## <Letter>` sections with bare `- [Term](/glossary/<slug>)` entries in strict alphabetical order — no topic buckets and no duplicated inline definitions.
- Link every glossary term on its first use (`[term](/glossary/<slug>)`) or define it in the same sentence. `apps/site/scripts/glossary-first-use.ts` flags unlinked first uses.

## 3. Write plain, outcome-oriented prose

- Use plain, human, outcome-oriented English with active verbs, concrete nouns, and one claim per sentence.
- Hunt down suspect or unestablished insider phrases (`bring-up`, `slop`, `deliberate break`, `workholding`, `equatorial`, `horizon`, `shared spine`, bare `spline`, `witness notch`) and replace them with clear words in context unless the term is already established and linked in `/glossary/<slug>`.
- Keep zero filming or camera-clip jargon (`cold camera clip`, `on camera`, `macro lens`, `record a clip`) out of build sessions; `## Done check` is always a pure physical bench test.
- Use the canonical bench-session headings on atomic build pages: `## Sketch it out` (placed **above** `<blueprint-sim>` or answer schematics so builders commit a guess on paper before testing — never _"picture it in your head"_ and never spoil the answer up top), `## Set up your bench`, `## Build it on the bench`, `## Done check` (debrief exact answers here), and `## If it goes sideways`.
- Write like a calm, experienced craftsperson at the workbench — **never expose template or rubric labels** (`**Hook:**`, `**Outcome:**`, `**Fast track:**`, `4C/ID`, `saw-tooth`, or repeated robotic section boilerplate) in published learner prose.
- Aim for 20 words or fewer per sentence; keep descriptive sentences under 25 words.
- Cut contrast-hedge bloat ("not just X, it's Y"), throat-clearing, and filler transitions.
- Prefer short lists over dense paragraphs; keep Joel's voice intact inside direct quotes.
- Use one H1 per rendered view: page `title` comes from frontmatter, so body headings start at `##`.
- Use zero-JS GFM callouts sparingly (1–3 per page max, never callout soup) for hardware stops, file traps, bench tips, scoped notes, and anti-spoiler debriefs:
  - `> [!DANGER] Optional title` — electrical, mechanical, or pre-power stop gates (renders `<aside class="callout" data-tone="danger">`).
  - `> [!WARNING] Optional title` — file traps, polarity/current warnings, or non-obvious hazards (`data-tone="warning"`).
  - `> [!TIP] Optional title` — calibration checks and bench shortcuts (`data-tone="tip"`).
  - `> [!NOTE] Optional title` — scope boundaries and build-order constraints (`data-tone="note"`).
  - `> [!CHECK] Optional title` — collapsible anti-spoiler guess debriefs inside `## Done check` (renders `<details class="callout" data-tone="check">`, defaulting to `"Check your guess"`).

## 4. Embed video with no-JS fallbacks

- Place `<video-player>` on its own line:
  - Mux: `<video-player provider="mux" video-id="PLAYBACK_ID" title="Video title" poster-time="55"></video-player>`
  - YouTube: `<video-player provider="youtube" video-id="YOUTUBE_ID" title="Video title"></video-player>`
- Omit `poster-time` unless the source specifies one; never use `poster-time` with YouTube.
- Follow every `<video-player>` immediately with a plain Markdown link so readers without JavaScript still get the video.

## 5. Enforce public provenance

- Cite the public source URL and research date for every published figure or claim (`Nov 28, 2026` format for `found` in frontmatter).
- Write `"Not recorded."` for missing figures; never invent timestamps, view counts, or quotes.
- Keep private hostnames, tailnet addresses, credentials, Patreon-only CAD, raw transcripts, and verbatim paid-book dumps out of `.brain/` and `apps/web/public/`.

## 6. Graduate sketches and ideas deliberately

- Rough concepts, half-baked mechanisms, and unverified build candidates start in `.brain/resources/projects/ideas.svx` (or a project's `sketches-and-ideas` section).
- Graduate an idea into its own `.brain/resources/projects/<slug>.svx` page only once it has at least one concrete artifact: a validated cardboard sheet, parametric CAD, measured bench check, or cited public evidence.
- When an idea graduates, link the new page from `.brain/resources/projects/hub.svx` and back from `ideas.svx`.

## 7. Verify before handing off

1. Run `pnpm --filter @rat-stack/site generate` and read all glossary first-use or content warnings.
2. Run `pnpm turbo run check test build --summarize` (when no parallel lane is mutating `.brain/`).
3. Review the generated page after `.brain/` edits, including its links and any media.
4. Confirm every new link, SVG/3MF asset path, and `hub.svx` entry resolves cleanly.
