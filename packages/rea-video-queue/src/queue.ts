import { DatabaseSync } from "node:sqlite";

import { Schema } from "effect";

export const stages = [
  "fetched",
  "archived",
  "separated",
  "shots",
  "asr",
  "measures",
  "tags",
  "checked",
  "published-private",
] as const;

export type Stage = (typeof stages)[number];

export const FailureSchema = Schema.Struct({
  kind: Schema.Literals(["deferred", "retryable", "invalid", "interrupted"]),
  message: Schema.String,
});

export type Failure = typeof FailureSchema.Type;

export const PauseSchema = Schema.Struct({
  kind: Schema.Literal("paused"),
  message: Schema.String,
});

export type Pause = typeof PauseSchema.Type;

export const ReceiptSchema = Schema.Struct({
  directory: Schema.String,
  wallSeconds: Schema.Finite,
  peakRssKiB: Schema.Finite,
  host: Schema.String,
});

export type Receipt = typeof ReceiptSchema.Type;

const StateSchema = Schema.Literals([
  "ready",
  "running",
  "deferred",
  "failed",
  "done",
]);

const RowSchema = Schema.Struct({
  id: Schema.String,
  source: Schema.String,
  soundtrack: Schema.Int,
  completed: Schema.Int,
  attempt: Schema.Int,
  deferrals: Schema.Int,
  deferredSince: Schema.NullOr(Schema.Int),
  lastDeferredAt: Schema.NullOr(Schema.Int),
  state: StateSchema,
  receipts: Schema.fromJsonString(Schema.Record(Schema.String, ReceiptSchema)),
  error: Schema.NullOr(Schema.fromJsonString(FailureSchema)),
  created: Schema.Int,
  updated: Schema.Int,
});

const decodeRow = Schema.decodeUnknownSync(RowSchema);

export interface Video {
  id: string;
  source: string;
  soundtrack: boolean;
  completed: number;
  attempt: number;
  deferrals: number;
  deferredSince: number | null;
  lastDeferredAt: number | null;
  state: "ready" | "running" | "deferred" | "failed" | "done";
  receipts: Partial<Record<Stage, Receipt>>;
  lastError: Failure | null;
  created: number;
  updated: number;
}

export const maxAttempts = 3;

const deferralBudget = {
  count: 48,
  ageMs: 24 * 60 * 60_000,
  initialDelayMs: 60_000,
  maxDelayMs: 30 * 60_000,
};

export const validId = /^[A-Za-z0-9_-]{11}$/u;

// @effect-diagnostics-next-line globalDate:off -- Epoch timestamps are persisted and comparable across controller process restarts.
const systemNow = () => Date.now();

export class Queue {
  readonly db: DatabaseSync;
  readonly now: () => number;
  constructor(path: string, now = systemNow) {
    this.now = now;
    this.db = new DatabaseSync(path, { timeout: 5000 });
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS video (
        id TEXT PRIMARY KEY, source TEXT NOT NULL, soundtrack INTEGER NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0, attempt INTEGER NOT NULL DEFAULT 0,
        state TEXT NOT NULL DEFAULT 'ready', receipts TEXT NOT NULL DEFAULT '{}',
        error TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL, eligible INTEGER NOT NULL DEFAULT 0,
        deferrals INTEGER NOT NULL DEFAULT 0, deferredSince INTEGER, lastDeferredAt INTEGER
      ) STRICT;
    `);
    this.migrateDeferrals();
  }
  private migrateDeferrals(): void {
    const columns = () =>
      new Set(
        this.db
          .prepare("PRAGMA table_info(video)")
          .all()
          .map((column) => column.name)
      );

    if (columns().has("lastDeferredAt")) {
      return;
    }

    this.db.exec("BEGIN IMMEDIATE");

    try {
      const existing = columns();

      if (!existing.has("deferrals")) {
        this.db.exec(`
          ALTER TABLE video ADD COLUMN deferrals INTEGER NOT NULL DEFAULT 0;
          ALTER TABLE video ADD COLUMN deferredSince INTEGER;
        `);
      }

      if (!existing.has("lastDeferredAt")) {
        this.db.exec("ALTER TABLE video ADD COLUMN lastDeferredAt INTEGER");
      }

      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      this.db.close();
      throw error;
    }
  }
  enqueue(id: string, source: string, soundtrack: boolean): Video {
    if (!validId.test(id)) {
      throw new Error(`Invalid video id: ${id}`);
    }

    const now = this.now();
    this.db
      .prepare(
        "INSERT OR IGNORE INTO video(id,source,soundtrack,created,updated) VALUES (?,?,?,?,?)"
      )
      .run(id, source, Number(soundtrack), now, now);

    return this.get(id);
  }
  private static video({
    error,
    soundtrack,
    ...row
  }: typeof RowSchema.Type): Video {
    return { ...row, lastError: error, soundtrack: soundtrack === 1 };
  }
  get(id: string): Video {
    const row = this.db.prepare("SELECT * FROM video WHERE id=?").get(id);

    if (!row) {
      throw new Error(`Unknown video: ${id}`);
    }

    return Queue.video(decodeRow(row));
  }
  list(): Video[] {
    return this.db
      .prepare("SELECT * FROM video ORDER BY created,id")
      .all()
      .map((row) => Queue.video(decodeRow(row)));
  }
  eligible(max: number, now = this.now()): Video[] {
    return this.db
      .prepare(
        "SELECT * FROM video WHERE state IN ('ready','deferred') AND eligible<=? ORDER BY created,id LIMIT ?"
      )
      .all(now, max)
      .map((row) => Queue.video(decodeRow(row)));
  }
  recover(): void {
    const error = JSON.stringify({
      kind: "interrupted",
      message: "Controller exited before stage checkpoint",
    });

    this.db
      .prepare(
        "UPDATE video SET state=CASE WHEN attempt>=? THEN 'failed' ELSE 'ready' END,error=?,updated=? WHERE state='running'"
      )
      .run(maxAttempts, error, this.now());
  }
  begin(video: Video): Video {
    const change = this.db
      .prepare(
        "UPDATE video SET state='running',attempt=attempt+1,updated=? WHERE id=? AND completed=? AND attempt=? AND attempt<? AND state IN ('ready','deferred')"
      )
      .run(this.now(), video.id, video.completed, video.attempt, maxAttempts);

    if (change.changes !== 1) {
      throw new Error(`Stale stage claim: ${video.id}`);
    }

    return this.get(video.id);
  }
  release(claimed: Video, before: Video): void {
    const change = this.db
      .prepare(
        "UPDATE video SET state=?,attempt=?,updated=? WHERE id=? AND completed=? AND attempt=? AND state='running'"
      )
      .run(
        before.state,
        before.attempt,
        before.updated,
        claimed.id,
        claimed.completed,
        claimed.attempt
      );

    if (change.changes !== 1) {
      throw new Error(`Stale stage release: ${claimed.id}`);
    }
  }
  complete(video: Video, stage: Stage, receipt: Receipt): Video {
    if (stages[video.completed] !== stage) {
      throw new Error(`Out-of-order stage: ${stage}`);
    }

    const next = video.completed + 1;
    const state = next === stages.length ? "done" : "ready";
    this.updateRunning(
      video,
      "completed=?,state=?,receipts=?,error=NULL,attempt=0,eligible=0,deferrals=0,deferredSince=NULL,lastDeferredAt=NULL",
      next,
      state,
      JSON.stringify({ ...video.receipts, [stage]: receipt })
    );

    return this.get(video.id);
  }
  fail(video: Video, failure: Failure, now = this.now()): Video {
    if (failure.kind === "deferred") {
      const deferrals = video.deferrals + 1;

      const ticking =
        video.lastDeferredAt !== null &&
        now - video.lastDeferredAt <= 2 * deferralBudget.maxDelayMs;

      const since = ticking ? (video.deferredSince ?? now) : now;

      const expired =
        deferrals >= deferralBudget.count ||
        now - since >= deferralBudget.ageMs;

      const delay = Math.min(
        deferralBudget.initialDelayMs * 2 ** (deferrals - 1),
        deferralBudget.maxDelayMs
      );

      const error = expired
        ? { ...failure, message: `deferred too long: ${failure.message}` }
        : failure;

      this.updateRunning(
        video,
        "state=?,error=?,attempt=?,eligible=?,deferrals=?,deferredSince=?,lastDeferredAt=?",
        expired ? "failed" : "deferred",
        JSON.stringify(error),
        video.attempt - 1,
        expired ? 0 : now + delay,
        deferrals,
        since,
        now
      );
    } else {
      const failed = failure.kind === "invalid" || video.attempt >= maxAttempts;

      this.updateRunning(
        video,
        "state=?,error=?,eligible=0",
        failed ? "failed" : "ready",
        JSON.stringify(failure)
      );
    }

    return this.get(video.id);
  }
  private updateRunning(
    video: Video,
    update: string,
    ...args: (string | number)[]
  ): void {
    const change = this.db
      .prepare(
        `UPDATE video SET ${update},updated=? WHERE id=? AND completed=? AND attempt=? AND state='running'`
      )
      .run(...args, this.now(), video.id, video.completed, video.attempt);

    if (change.changes !== 1) {
      throw new Error(`Stale stage completion: ${video.id}`);
    }
  }
  retry(id: string): Video {
    this.db
      .prepare(
        "UPDATE video SET state='ready',attempt=0,error=NULL,eligible=0,deferrals=0,deferredSince=NULL,lastDeferredAt=NULL,updated=? WHERE id=? AND state IN ('failed','deferred')"
      )
      .run(this.now(), id);

    return this.get(id);
  }
  drop(id: string): boolean {
    return (
      this.db
        .prepare("DELETE FROM video WHERE id=? AND state!='running'")
        .run(id).changes === 1
    );
  }
}
