# PAROL6 redirect inventory: prepared, not applied

**Status, 2026-11-24:** the port landed and is live on joel.build. `/projects/parol6/readme` now exists, and the checker verifies all 31 targets and their fragment IDs against `https://joel.build`. The map data stays at `.brain/data/parol6-redirects/map.json`. Applying any redirect at parol6.build still needs Joel's yes.

`.brain/data/parol6-redirects/map.json` has 663 unique source paths. A `301` or `410` is a proposal, not a live response. Nothing here installs redirects or changes either host. The map does not rank routes by traffic: we have no Search Console data.

| Status | Rows | Rule               | Rows |
| ------ | ---: | ------------------ | ---: |
| `301`  |   67 | `council 3/3`      |   32 |
| `410`  |  179 | `council 2/3`      |   38 |
| `keep` |    3 | `desk IA`          |  135 |
| `none` |  414 | `open: needs Joel` |  458 |

Evidence: [live sitemap](https://parol6.build/sitemap.xml) (123 paths) and [live agent guide](https://parol6.build/llms.txt) (123 same-host paths, fragments and queries stripped), read November 23, 2026 PT, plus the pinned PAROL6 build. The 123 manifest entries supply `pages.route`, `pages.document` (generated backing files, no public redirect), and `pages.markdown` (aliases checked against the source router; `/log.md` is also a named route). The manifest supplies 207 `images` and 66 `data` entries. Vite supplies the baseline browser bundles. Each path keeps all its evidence in one row.

## Do not redirect

- Keep `/confirm`, `/tokenmaxx/confirm` and `/tokenmaxx/unsubscribe` on the old host. Leave token queries and existing GET and POST behavior untouched. The map does not replace the existing `/confirm` handler, which points to `/tokenmaxx/confirm`.
- Bypass `/api/*`, `/mcp`, `/a2a`, `/rpc*` and `/operator/*` without reading request bodies. Also bypass the workshop's `/tokenmaxx/mcp` and `/tokenmaxx/rpc` protocol endpoints. The literal `*` entries describe groups, not request URLs.
- The council calls for independently regenerated `/robots.txt`, `/sitemap.xml` and `/llms.txt` on the new host. No cross-host redirects are proposed for these.

## Open decisions and template audit

All 179 proposed `410`s below need Joel's approval, including their Markdown aliases. The descriptions come from the pinned rendered pages and source, with the live guide and live `/AGENTS.md` as cross-checks. This is a content audit, not a usage estimate.

| Proposed retirement (including aliases) | Rows | What it shows |
| --- | --: | --- |
| `/all-stars`, profiles and `/all-stars.xml` | 106 | Inherited CAFE contributor profiles and Atom feed. |
| `/skills` and published guides | 46 | Inherited agent and software guides. The index points to PAROL6 milestones, but the build instruction lives in lore. Security-audit downloads are in the asset group below. |
| `/tokenmaxx`, `/schedule`, `/prep`, `/links` and `/exercises` under it | 9 | Inherited agent workshop resources, not the robot build. This excludes the confirmation and unsubscribe handlers, protocol endpoints, and artwork. |
| `/systems` and `/systems/motion` | 4 | Inherited workspace docs. Motion describes UI animation and interpolation, not robot motion. |
| `/news` and `/news.xml` | 3 | Inherited CAFE news and Atom feed. |
| `/directory` | 2 | Inherited CAFE project directory. |
| `/prompts` | 2 | Inherited agent prompt library. |
| `/AGENTS.md`, `/vendor/README.md`, `/pins.md` and `/debt.md` | 8 | Inherited workspace rules, vendoring instructions, dependency pins and lint/type exception ledger. Links to PAROL6 pages do not make these build guides. |

`/README.md` is mixed. Its intro and wiki instructions are PAROL6-specific, so it and its Markdown alias point to a proposed `/projects/parol6/readme`, not a `410`. The port keeps README links pointed at the source and does not add this route. Port that material or agree on an equivalent project page before applying those rows. The old template-only `#keep-or-cut` section is not a migration target.

- `/learn` and `/log` (including Markdown aliases) use the desk IA, not a council consensus: `/projects/parol6/learn` and `/projects/parol6/changes`. The log is the site changelog, not the project build log.
- `/VISION.md` and its alias use `/projects/parol6` **pending About**. The council's 2/3 choice was `/about`.
- `/search` and `/search.md`: **no target yet**. Live `joel.build/search` returned `404`; only map them if a site-wide search exists.
- `/llms-full.txt`: no equivalent corpus target. Decide whether to regenerate it independently.
- Assets with no approved mapping: all 66 `/_content/*` data entries, 125 `/og/*` images, 51 `/avatars/*` images, 23 `/skills/security-audit/*` downloads, four `/lore/*` illustrations, three `/assets/*` bundles (baseline plus the live-only JavaScript name), three icons (`/apple-touch-icon.png`, `/favicon.ico`, `/favicon.svg`), and `/tokenmaxx/four-comma-club.jpg`. These 276 rows are `none`, not a blanket `410`. Do not map an asset unless the new host serves the same file. The checked-in `favicon.svg` on joel.build is not byte-identical to the baseline PAROL6 icon.

## Baseline versus live

Built PAROL6 at `dfbbe6059b69fc204619c7264e6320ea537d2ab7` in a scratch clone, with the referenced rat-stack commit objects available locally. The home page and timelapse page HTML on parol6.build loaded `/assets/app-BtAfwaFe.css` and `/assets/app-BUh-oo-i.js`. The baseline emitted the same CSS **name** but `/assets/app-B_sfLGXm.js` instead. The asset names do **not** match as a set; this baseline is not proven to be the deployed version. Inventory the deployed assets again before using any asset rows to change live behavior.

The twelve `#timelapse-*` IDs match between the live PAROL6 HTML and the baseline HTML. There is no plate 2. Browsers can carry the fragment through a `301`, but the link will only land on the right plate if joel.build has the exact ID. The map lists all twelve for the checker.

## Target check on weirdrobots.com

Run `pnpm --filter @rat-stack/site check:parol6-redirects https://weirdrobots.com`. This checker is not part of the build gate. It fetches each distinct target as HTML and requires a direct `200`; it does not follow redirects. It does not make requests to the old host.

On November 23, 2026 PT, the checker decoded all 663 unique sources. All 31 distinct targets returned `404`, so no target fragments could be verified on joel.build. The missing paths were `/projects/parol6` itself and these suffixes under it:

- `build-steps`, `changes`, `concepts`, `glossary`, `learn`, `learning-map`, `lerobot`, `milestones`, `parts`, `print-qc`, `readme`, `roadmap-review`, `skiff-target`, `sources`, `timelapses`, `videos`
- `m1-bench-it`, `m2-one-joint`, `m3-whole-arm`, `m4-pick-and-place`, `m5-touch-the-skiff`, `m6-patch-a-cable`, `m7-play-it`
- `video-m1`, `video-m2`, `video-m3`, `video-m4`, `video-m5`, `video-m6`, `video-m7`

Run the checker again after the port lands and review every open item before requesting Joel's approval. Shipping the port does not itself approve redirect changes on parol6.build.
