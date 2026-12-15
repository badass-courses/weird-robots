import assert from "node:assert/strict";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Exercise the actual CLI and flock boundary as a child process.
import { spawnSync } from "node:child_process";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Create and remove a real legacy SQLite fixture in a sync test.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Resolve the legacy SQLite fixture path.
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { it } from "@effect/vitest";
import { Effect } from "effect";

import { runVideo } from "./machine.ts";
import { Queue, stages } from "./queue.ts";
import type { Failure, Receipt, Video } from "./queue.ts";

const VIDEO = "abcdefghijk";

// @effect-diagnostics-next-line unstableApiUsage:off -- Follow the repository's pinned Effect test runner.
it("migrates legacy deferred rows without rewinding receipts or making them eligible early", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rea-queue-test-"));
  const database = path.join(dir, "legacy.sqlite");

  try {
    const legacy = new DatabaseSync(database);
    legacy.exec(`
      CREATE TABLE video (
        id TEXT PRIMARY KEY, source TEXT NOT NULL, soundtrack INTEGER NOT NULL,
        completed INTEGER NOT NULL, attempt INTEGER NOT NULL, state TEXT NOT NULL,
        receipts TEXT NOT NULL, error TEXT, created INTEGER NOT NULL,
        updated INTEGER NOT NULL, eligible INTEGER NOT NULL
      ) STRICT;
      INSERT INTO video VALUES (
        '${VIDEO}', '/staged.mp4', 0, 1, 1, 'deferred',
        '{"fetched":{"directory":"/fetched","wallSeconds":1,"peakRssKiB":1,"host":"fixture"}}',
        '{"kind":"deferred","message":"old gate"}', 0, 1, 60_001
      );
    `);
    legacy.close();

    const now = 60_001;
    const queue = new Queue(database, () => now);

    try {
      assert.equal(
        queue.db.prepare("PRAGMA busy_timeout").get()?.timeout,
        5000
      );
      assert.equal(queue.eligible(1, now - 1).length, 0);
      const [row] = queue.eligible(1);
      assert.ok(row);
      assert.equal(row.completed, 1);
      assert.equal(row.attempt, 1);
      assert.equal(row.receipts.fetched?.directory, "/fetched");
      assert.equal(row.lastError?.message, "old gate");
      assert.equal(row.deferrals, 0);
      assert.equal(row.deferredSince, null);
      queue.fail(queue.begin(row), {
        kind: "deferred",
        message: "still gated",
      });
    } finally {
      queue.db.close();
    }

    const reopened = new Queue(database, () => now);

    try {
      const resumed = reopened.get(VIDEO);
      assert.equal(resumed.deferrals, 1);
      assert.equal(resumed.deferredSince, now);
      assert.equal(resumed.attempt, 1);
      assert.equal(reopened.eligible(1, now + 60_000).length, 1);
    } finally {
      reopened.db.close();
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

// @effect-diagnostics-next-line unstableApiUsage:off -- Follow the repository's pinned Effect test runner.
it("the CLI pauses on an old driver without recording a failure; capped status stays failed", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rea-queue-cli-"));
  const config = path.join(dir, "config.json");
  const database = path.join(dir, "queue.sqlite");

  const cli = (verb: string) =>
    spawnSync(
      process.execPath,
      [new URL("cli.ts", import.meta.url).pathname, verb],
      {
        env: {
          ...process.env,
          REA_QUEUE_CONFIG: config,
          PATH: `${dir}:${process.env.PATH ?? ""}`,
        },
        encoding: "utf-8",
      }
    );

  try {
    writeFileSync(
      config,
      JSON.stringify({
        queueRoot: dir,
        sourceRoot: dir,
        parallel: 1,
        placement: { default: "old" },
        hosts: { old: { ssh: "fixture", driver: "/old/dispatch.py" } },
      })
    );
    writeFileSync(
      path.join(dir, "ssh"),
      `#!/bin/sh\nprintf '%s\\n' '{"kind":"retryable","message":"old driver"}'\n`,
      { mode: 0o700 }
    );
    const queue = new Queue(database, () => 0);

    try {
      const original = queue.enqueue(VIDEO, "/fixture.mp4", false);
      const paused = cli("run");
      assert.equal(paused.status, 1, paused.stderr);
      assert.match(
        paused.stdout,
        /Queue paused: Remote preflight protocol mismatch/u
      );
      assert.deepEqual(queue.get(VIDEO), original);

      const previouslyDeferred = queue.fail(queue.begin(original), {
        kind: "deferred",
        message: "existing deferral",
      });

      assert.equal(cli("run").status, 1);
      assert.deepEqual(queue.get(VIDEO), previouslyDeferred);

      for (let count = 1; count < 48; count += 1) {
        queue.fail(queue.begin(queue.get(VIDEO)), {
          kind: "deferred",
          message: "fixture",
        });
      }

      assert.equal(cli("run").stdout.trim(), "[]");
      const status = cli("status");
      assert.equal(status.status, 0, status.stderr);
      assert.deepEqual(JSON.parse(status.stdout), [
        { ...queue.get(VIDEO), nextStage: "fetched" },
      ]);
      assert.equal(queue.get(VIDEO).state, "failed");
      assert.equal(queue.get(VIDEO).deferrals, 48);
    } finally {
      queue.db.close();
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

const fixture = (i: number): Receipt => ({
  directory: `/proof/${i}`,
  host: "fixture",
  peakRssKiB: i,
  wallSeconds: i,
});

const signals = [
  "crash",
  "success",
  "defer",
  "retry",
  "invalid",
  "retry",
  "success",
  "success",
] as const;

type Signal = (typeof signals)[number] | "slow-defer" | "pause-defer" | "reset";

const sequence = (seed: number): Signal[] => {
  let bits = seed;

  return [
    "crash",
    "success",
    ...Array.from({ length: 48 + (seed % 4) }, (): Signal => "defer"),
    "defer",
    "reset",
    "defer",
    "pause-defer",
    ...Array.from({ length: 32 }, (): Signal => "slow-defer"),
    "defer",
    "reset",
    "defer",
    "success",
    ...Array.from({ length: 36 }, () => {
      bits = (bits * 48_271) % 2_147_483_647;

      return signals[bits % signals.length] ?? "success";
    }),
  ];
};

const failureByStep = {
  invalid: "invalid",
  retry: "retryable",
  defer: "deferred",
  success: "deferred",
  "slow-defer": "deferred",
  "pause-defer": "deferred",
} satisfies Record<Exclude<Signal, "crash" | "reset">, Failure["kind"]>;

class DeferralModel {
  count = 0;
  since: number | null = null;
  delay = 60_000;
  last: number | null = null;
  countCaps = 0;
  ageCaps = 0;

  reset() {
    this.count = 0;
    this.since = null;
    this.delay = 60_000;
    this.last = null;
  }

  advance(step: Signal, clock: { value: number }) {
    if (step === "pause-defer") {
      clock.value += 172_800_000;
      this.since = clock.value;
    } else if (step === "slow-defer") {
      assert.notEqual(this.last, null);
      clock.value = (this.last ?? 0) + 2_700_000;
    }
  }

  record(q: Queue, result: Video, clock: { value: number }, context: string) {
    this.count += 1;
    this.since ??= clock.value;
    this.last = clock.value;

    const countCap = this.count === 48;
    const ageCap = clock.value - this.since >= 86_400_000;
    const capped = countCap || ageCap;
    this.countCaps += Number(countCap);
    this.ageCaps += Number(ageCap);
    assert.equal(result.state, capped ? "failed" : "deferred", context);
    assert.deepEqual(
      result.lastError,
      {
        kind: "deferred",
        message: capped ? "deferred too long: injected" : "injected",
      },
      context
    );

    if (capped) {
      assert.equal(q.eligible(1, clock.value + 86_400_000).length, 0, context);
    } else {
      assert.equal(
        q.eligible(1, clock.value + this.delay - 1).length,
        0,
        context
      );
      assert.equal(q.eligible(1, clock.value + this.delay).length, 1, context);
      clock.value += this.delay;
      this.delay = Math.min(this.delay * 2, 1_800_000);
    }

    return capped;
  }
}

const expectedDeferral = (step: Signal, checkpoint: number) =>
  step === "defer" ||
  step === "slow-defer" ||
  step === "pause-defer" ||
  (step === "success" && checkpoint < stages.length);

const assertRetry = (q: Queue, halted: boolean, context: string) => {
  assert.equal(q.get(VIDEO).state, halted ? "failed" : "deferred", context);

  if (halted) {
    assert.equal(q.eligible(1).length, 0, context);
  }

  const reset = q.retry(VIDEO);
  assert.equal(reset.deferrals, 0, context);
  assert.equal(reset.deferredSince, null, context);
  assert.equal(reset.lastDeferredAt, null, context);
  assert.equal(reset.lastError, null, context);
  assert.equal(q.eligible(1).length, 1, context);
};

// @effect-diagnostics-next-line unstableApiUsage:off -- Follow the repository's pinned scoped Effect test API.
it.effect(
  "generated delivery, crash, stale receipt, deferral and manual retry histories match the reference model",
  () =>
    Effect.gen(function* modelTest() {
      let countCaps = 0;
      let ageCaps = 0;

      for (let seed = 1; seed <= 48; seed += 1) {
        const clock = { value: 0 };
        const q = new Queue(":memory:", () => clock.value);

        try {
          q.enqueue(VIDEO, "/staged.mp4", false);

          for (const step of sequence(seed)) {
            q.enqueue(VIDEO, `/different-${step}.mp4`, true);
          }

          let checkpoint = 0;
          let failures = 0;
          let halted = false;
          let crashes = 0;
          const deferrals = new DeferralModel();

          for (const step of sequence(seed)) {
            if (checkpoint === stages.length) {
              break;
            }

            const context = `seed=${seed}, stage=${checkpoint}, step=${step}`;

            if (halted || step === "reset") {
              assertRetry(q, halted, context);
              failures = 0;
              deferrals.reset();
              halted = false;
            }

            if (step === "reset") {
              continue;
            }

            deferrals.advance(step, clock);

            if (step === "crash") {
              const orphan = q.begin(q.get(VIDEO));
              crashes += 1;
              failures += 1;
              halted = failures === 3;
              q.recover();
              assert.equal(
                q.get(VIDEO).lastError?.kind,
                "interrupted",
                context
              );
              const stage = stages[checkpoint];
              assert.ok(stage, context);
              const stale = fixture(checkpoint);

              assert.throws(
                () => q.complete(orphan, stage, stale),
                /Stale/u,
                context
              );
            } else {
              let called = 0;
              const prior = checkpoint;

              const result = yield* runVideo(
                q,
                (_id, stage, source, soundtrack, inputs) => {
                  const index = stage === stages[prior] ? prior : prior + 1;
                  assert.equal(stage, stages[index], context);
                  assert.equal(Object.keys(inputs).length, index, context);
                  assert.equal(source, "/staged.mp4", context);
                  assert.equal(soundtrack, false, context);
                  called += 1;

                  if (step === "success" && called === 1) {
                    return Effect.succeed(fixture(index));
                  }

                  return Effect.fail({
                    kind: failureByStep[step],
                    message: "injected",
                  });
                },
                VIDEO
              );

              if (step === "success") {
                checkpoint += 1;
                failures = 0;
                deferrals.reset();
                assert.equal(
                  called,
                  checkpoint === stages.length ? 1 : 2,
                  context
                );
              } else if (step === "retry") {
                assert.equal(called, 3 - failures, context);
                failures = 3;
                halted = true;
              } else if (step === "invalid") {
                failures += 1;
                halted = true;
              } else {
                assert.equal(called, 1, context);
              }

              if (expectedDeferral(step, checkpoint)) {
                halted = deferrals.record(q, result, clock, context);
              }
            }

            const row = q.get(VIDEO);
            assert.equal(row.completed, checkpoint, context);
            assert.equal(row.attempt, failures, context);
            assert.equal(row.deferrals, deferrals.count, context);
            assert.equal(row.deferredSince, deferrals.since, context);
            assert.equal(row.lastDeferredAt, deferrals.last, context);
            assert.equal(row.state === "failed", halted, context);
            assert.equal(
              row.state === "done",
              checkpoint === stages.length,
              context
            );
            assert.deepEqual(
              row.receipts,
              Object.fromEntries(
                stages
                  .slice(0, checkpoint)
                  .map((stage, i) => [stage, fixture(i)])
              ),
              context
            );
          }

          countCaps += deferrals.countCaps;
          ageCaps += deferrals.ageCaps;
          assert.ok(
            checkpoint > 0 && crashes > 0,
            `seed=${seed} did not cover both progress and interruption`
          );
        } finally {
          q.db.close();
        }
      }

      assert.ok(countCaps > 0, "count cap was never exercised");
      assert.ok(ageCaps > 0, "age cap was never exercised");
    })
);
