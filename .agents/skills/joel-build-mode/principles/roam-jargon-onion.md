# Roam graph and the jargon onion

**Applies when:** authoring or editing `.brain/resources/` wiki and project pages.

Keep the site an atomic linked graph: **one bench session or concept per calm page**, with a jargon-free top layer and deeper pages unpacking detail only when the reader's hands hit the physical problem. Split dense CAD dimensions, parameter tables, and full BOM/shopping carts onto linked Roam reference pages instead of burying lessons under spec walls, and **never expose rubric labels (`Hook:`, `Outcome:`, `Fast track:`) in published prose**. Never leave isolated per-page `## Terms` glossaries at the bottom of pages; put every domain term in its own atomic glossary page `.brain/resources/wiki/glossary/<slug>.svx` and link its first natural use in prose to `/glossary/<slug>` (never `/glossary#<slug>`). Link to the canonical node instead of duplicating facts, and update links and hubs as you work.

**Why:** Multi-build scroll walls, exposed rubric labels, duplicated paragraphs, and upfront jargon dumps overwhelm builders before they cut a single strip, while atomic glossary and reference pages keep backlink discovery sharp and every lesson calm.

**Example:** `.brain/resources/projects/eyeball/first-servo.svx` teaches only bringing up one safe servo axis — earning `/glossary/brownout`, `/glossary/zeroing`, and `/glossary/software-endstop` right when needed — while linking out to `/projects/eyeball/cad-specs` for millimeter tolerances and SolidCraft JSON. `apps/site/scripts/glossary-first-use.ts` flags unlinked first-use terms and `backlink-context.ts` surfaces incoming mentions.

**Held by:** `apps/site/scripts/glossary-first-use.ts`; `apps/site/scripts/backlink-context.ts`; `apps/site/test/static-export.test.ts`; `.agents/skills/write-a-roam-wiki-page/SKILL.md`.

**Prior art:** Joel's jargon-onion rule (2026-11-15) and `rat-stack`'s `write-a-wiki-page`; adapted to pstack leaf format (`LICENSE-pstack`).
