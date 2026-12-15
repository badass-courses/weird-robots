#!/usr/bin/env bash
# The only production deploy entry point for weirdrobots.com (`pnpm --filter @rat-stack/infra run deploy`; plain `pnpm deploy` is a pnpm built-in).
# Every caller gets the same guards:
#   1. One deployer per host: an exclusive flock, waiting up to 15 min.
#      Harm without it: two alchemy applies on one state can half-update the Worker.
#   2. Clean tree, and the gate runs on this exact HEAD (turbo replays it from cache).
#      Harm without it: shipping a commit no gate ever ran.
#   3. The plan must be exactly "1 to update" with only [Website] changing.
#      Harm without it: a DNS, D1 or binding change shipping by accident.
# On success it records the deployed commit in ~/.cache/jb-deployed.sha, so a watcher can tell when live trails main.
# Refusals say what failed; nothing is retried here.
set -euo pipefail

infra="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$infra/../.." && pwd)"
export VITE_SUGGEST_VIDEO="${VITE_SUGGEST_VIDEO:-1}"

mkdir -p "$HOME/.cache"
exec 9>"$HOME/.cache/jb-deploy.lock"
if ! flock -w 900 9; then
  echo "deploy: refused, another Weird Robots deploy has held $HOME/.cache/jb-deploy.lock for 15 min. Check it, then rerun." >&2
  exit 7
fi

cd "$root"
if [ -n "$(git status --porcelain)" ]; then
  echo "deploy: refused, the working tree is dirty. Commit or stash, then rerun:" >&2
  git status --short | head >&2
  exit 3
fi
head="$(git rev-parse --short HEAD)"
echo "deploy: HEAD $head"

if ! pnpm turbo run check test build --summarize >/tmp/jb-deploy-gate.log 2>&1; then
  echo "deploy: refused, the gate failed on $head (log /tmp/jb-deploy-gate.log):" >&2
  tail -30 /tmp/jb-deploy-gate.log >&2
  exit 5
fi
echo "deploy: gate $(grep -E 'Tasks:' /tmp/jb-deploy-gate.log | tail -1 | tr -s ' ')"

cd "$infra"
plan="$(./node_modules/.bin/alchemy plan --stage production 2>&1 | sed -E 's/[A-Za-z0-9_-]{40,}/<redacted>/g')"
echo "$plan" | grep -E 'INFO: (Plan:|\[)' || true
if ! echo "$plan" | grep -qE 'INFO: \[[^]]+\] (create|update|delete|replace)'; then
  if echo "$plan" | grep -qE 'INFO: \[[^]]+\] noop'; then
    git rev-parse HEAD >"$HOME/.cache/jb-deployed.sha"
    echo "deploy: nothing to deploy, production already matches $head"
    exit 0
  fi
fi
if [ "${ALLOW_ADDITIVE_GRAPHDB:-0}" = "1" ]; then
  if echo "$plan" | grep -E 'INFO: \[[^]]+\] (delete|replace)' >&2; then
    echo "deploy: refused, destructive change (delete/replace) is forbidden even with ALLOW_ADDITIVE_GRAPHDB=1. Nothing was applied." >&2
    exit 6
  fi
  if echo "$plan" | grep -E 'INFO: \[[^]]+\] (create|update)' | grep -vE '\[(GraphDB(Index|Analytics)?(/[^]]+)?|Website(/FATEDB)?)\] (create|update)' >&2; then
    echo "deploy: refused, a resource outside [GraphDB*] and [Website] would change. Nothing was applied." >&2
    exit 6
  fi
else
  if ! echo "$plan" | grep -q 'Plan: 1 to update'; then
    echo "deploy: refused, the plan is not exactly '1 to update'. Nothing was applied:" >&2
    echo "$plan" | tail -20 >&2
    exit 6
  fi
  if echo "$plan" | grep -E 'INFO: \[[^]]+\] (create|update|delete|replace)' | grep -v '\[Website\] update' >&2; then
    echo "deploy: refused, a resource other than [Website] would change. Nothing was applied." >&2
    exit 6
  fi
fi

./node_modules/.bin/alchemy deploy --stage production --yes 2>&1 | sed -E 's/[A-Za-z0-9_-]{40,}/<redacted>/g' | grep -v ' generated /' | tail -30
cd "$root"
pnpm --filter @rat-stack/site smoke:og 2>&1 | tail -2
git rev-parse HEAD >"$HOME/.cache/jb-deployed.sha"
echo "deploy: shipped $head (recorded in $HOME/.cache/jb-deployed.sha)"
