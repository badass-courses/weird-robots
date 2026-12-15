# Public provenance boundary

**Applies when:** publishing anything to `weirdrobots.com`, `.brain/`, or `skills/`.

Keep the Worker, static site, `.brain/` content tree, and public `skills/` strictly public: never include private hostnames, tailnet topology, credentials, Patreon-only CAD, raw transcripts, or verbatim paid-book dumps. Cite a public source and research date for every published figure.

**Why:** Everything under `.brain/resources/`, `apps/web/public/`, and `skills/` ships to public web visitors and unauthenticated MCP clients.

**Example:** `PROVENANCE.md` records dated public YouTube snapshots without private notes, and `skills/*/SKILL.md` carries only `{ name, description }` single-line frontmatter and public `https://weirdrobots.com` links.

**Held by:** `AGENTS.md`; `scripts/check-skills-frontmatter.mjs`; `apps/web/test/mcp.test.ts`; `PROVENANCE.md`.

**Prior art:** Adapted from `rat-stack-mode`'s `scope-private-data.md` and `pstack` (`LICENSE-pstack`).
