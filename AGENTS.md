# Weird Robots

The public site is weirdrobots.com. Keep the legacy host and www redirects, the archived drawing and the existing stack names. See `CUTOVER.md`.

This wiki builds from `.brain/resources/wiki/**/*.svx` and `.brain/data/channels.json`. Keep research public, cite the source and research date, and preserve reported figures and unknowns. Add channels by editing only the data file. Read `README.md` and `PROVENANCE.md` before changing the content pipeline.

Every slice that ships a new page or section must update the home page (`.brain/resources/projects/hub.svx`) in the same merge. The static-export gate requires home links to every top-level section and the creator matrix.

Keep the rat-stack pins exact. Check with `pnpm turbo run check test build --summarize`. Use the full lefthook pre-commit hook. Never use `--no-verify` or disable hooks.

**Vitest inner loop (5.1+).** From the package you are editing, run `pnpm exec vitest run --changed` for tests affected by uncommitted changes, or `pnpm exec vitest run --changed origin/main` for tests affected by changes on your branch. Use `pnpm exec vitest run --since-last-run` to run tests whose dependencies changed since they last ran, plus tests that failed last time. Vitest stores the record in `node_modules/.vite/vitest/`. Run the full suite before committing or shipping. Never add these flags to CI, hooks, or the gate; those always run the full suite.

The Worker composes public content only. No private adapters, credentials, or operational notes belong in the wiki tree.

## Publishing

The shared repository is [badass-courses/weird-robots](https://github.com/badass-courses/weird-robots). Keep this repository public-safe, including its history. Keep private notes, local network details, credentials and generated state out of commits. Only the public resource and data trees belong under `.brain/`.

For site changes Joel requests, run the complete gate and commit through the full hook. Push main to GitHub and mirror the exact commit to Walgit. On the production host, fast-forward the deployment checkout and run `pnpm --filter @rat-stack/infra run deploy`. Verify the changes live with HTTP and check the recorded revision against main. See [CUTOVER.md](CUTOVER.md). Collaborators can build and test locally without deploy access.

The deploy script is the sole production entry point. It locks the checkout, gates the exact commit, checks that only the Website will change, deploys, runs `smoke:og` and records the shipped revision. Investigate a refusal before continuing. Never invoke raw Alchemy deploy or plain `pnpm deploy`. DNS changes and destructive infrastructure changes require explicit approval because they can break the site or erase stored suggestions.
