# Weird Robots production

Joel approved moving the website on December 15, 2026. The public home is [weirdrobots.com](https://weirdrobots.com/). The source is [badass-courses/weird-robots](https://github.com/badass-courses/weird-robots). The production Worker, state directory and database identifiers keep their original names.

## What serves a request

The `JoelBuild` production stack on the production host manages one `Website` Worker named `joel-build`. All three web hosts are Cloudflare Worker custom domains in the same account. The two zones differ, so the stack infers each zone separately. Keep all three bindings. Removing a hostname can remove its proxied record.

| Host | Behaviour |
| --- | --- |
| `weirdrobots.com` | Serve the exported site and dynamic endpoints |
| `www.weirdrobots.com` | Redirect to the apex |
| `joel.build` | Redirect to the new apex, except the new, private backup helper at `/move-notes` |

The Worker checks the host before serving static assets. Plain HTTP upgrades to HTTPS so each notebook has one storage origin. A 301 preserves the path and query for GET and HEAD. A 308 preserves the method for other requests. Browsers carry fragments across these redirects. The canonical host reads the static asset binding first for ordinary documents and files, then uses the application routes and the illustrated 404 for misses. Keep `runWorkerFirst` enabled while these hosts share a Worker.

Local storage belongs to the original origin. To move progress, [save a backup](https://joel.build/move-notes) in the original browser, then [restore it](https://weirdrobots.com/move-notes). The browser copies only the six pairs of note and completion keys, the skill checks and theme. Existing entries win and the original data stays in place.

The archived `weirdrobots` Worker originally served drawing WR-0001. The drawing now lives at [Moth Concierge](https://weirdrobots.com/projects/moth-concierge). Keep the old drawing sources and local state for recovery. Do not reattach the archived stack as part of routine work.

## Deploy from a clean main

1. Check `pnpm turbo run check test build --summarize`. Commit through the full lefthook hook, then push main to GitHub and mirror it to Walgit. Both remotes must point to the same commit.
2. On the production host, run these commands inside the existing production checkout. Keep its local Alchemy state in place.

   ```sh
   git pull --ff-only
   pnpm install --frozen-lockfile
   pnpm --filter @rat-stack/infra run deploy
   ```

3. The script takes the host lock, gates the exact commit and permits only a single Website update. Stop on a refused plan. Investigate other changes with the owning desk. Keep D1, graph storage, zone configuration, mail and unrelated records intact. Keep credentials and state outside Git. Never run a raw deploy or plain `pnpm deploy`.
4. Verify the canonical home, a deep link, a versioned card, its JSON, a printable sheet and a genuine missing path. Check both aliases with a query string. The script runs `smoke:og` and records the shipped SHA after a successful apply and smoke. For a no-op plan, run `pnpm --filter @rat-stack/site smoke:og` separately to verify the live release.

## Recovery

For content or code regressions, revert the affected edit while retaining the current hostname bindings and follow the same deploy path. A pre-migration stack definition would drop the new hostnames. Any further DNS or ownership changes require explicit approval. Coordinate one writer and use a changeset preview and an in-place Worker custom-domain transfer. Check for existing record conflicts and verify each hostname after the transfer. Never detach a live domain to free it or destroy a stack to recover a page.

See Cloudflare’s [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) and [static assets routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). The pinned Alchemy provider is `@alchemy.run/cloudflare@2.0.0-beta.87`. Its Worker reconciler reads current bindings and rejects hostnames owned by another Worker.
