import { watchActor } from "@rat-stack/capability/actor-watch";
import {
  createEffectActor,
  createEffectLogic,
  join,
  setupEffect,
} from "@xstate/effect";
import { Effect, Result, Schema } from "effect";
import { types } from "xstate";

import { stages } from "./queue.ts";
import type { Failure, Pause, Queue, Receipt, Stage } from "./queue.ts";

export type Execute = (
  id: string,
  stage: Stage,
  source: string,
  soundtrack: boolean,
  inputs: Partial<Record<Stage, Receipt>>
) => Effect.Effect<Receipt, Failure | Pause>;

const StageInput = Schema.Struct({
  id: Schema.String,
  stage: Schema.Literals(stages),
});

const StartInput = Schema.Struct({
  id: Schema.String,
  stage: Schema.NullOr(Schema.Literals(stages)),
});

type Target = Stage | "settled";

interface Checkpoint {
  target: Target;
  pause: Pause | null;
}

export const runVideo = (queue: Queue, execute: Execute, id: string) => {
  const checkpoint = createEffectLogic({
    schemas: { input: StageInput },
    effect: ({ input }) =>
      Effect.gen(function* checkpointStage() {
        const before = queue.get(input.id);

        if (stages[before.completed] !== input.stage) {
          return yield* Effect.die(
            new Error("Actor/queue checkpoint disagreed")
          );
        }

        const claimed = queue.begin(before);

        const result = yield* Effect.result(
          execute(
            input.id,
            input.stage,
            claimed.source,
            claimed.soundtrack,
            claimed.receipts
          )
        );

        const after = Result.match(result, {
          onSuccess: (receipt) => ({
            row: queue.complete(claimed, input.stage, receipt),
            pause: null,
          }),
          onFailure: (failure) => {
            if (failure.kind === "paused") {
              queue.release(claimed, before);

              return { row: before, pause: failure };
            }

            return { row: queue.fail(claimed, failure), pause: null };
          },
        });

        const target: Target =
          after.pause === null && after.row.state === "ready"
            ? (stages[after.row.completed] ?? "settled")
            : "settled";

        return { target, pause: after.pause } satisfies Checkpoint;
      }),
  });

  const actorSetup = setupEffect({
    actors: { checkpoint },
    schemas: {
      actions: {},
      context: types<{
        id: string;
        stage: Stage | null;
        pause: Pause | null;
      }>(),
      guards: {},
      input: StartInput,
    },
  });

  const machine = actorSetup.createMachine({
    context: ({ input }) => ({ ...input, pause: null }),
    initial: "resume",
    states: {
      resume: {
        always: ({ context }) => ({ target: context.stage ?? "settled" }),
      },
      ...Object.fromEntries(
        stages.map((stage) => [
          stage,
          {
            invoke: {
              src: "checkpoint" as const,
              input: ({ context }: { context: { id: string } }) => ({
                id: context.id,
                stage,
              }),
              onDone: ({ event }: { event: { output: Checkpoint } }) => ({
                target: event.output.target,
                context: { pause: event.output.pause },
                reenter: true,
              }),
            },
          },
        ])
      ),
      settled: { type: "final" },
    },
  });

  return Effect.scoped(
    Effect.gen(function* runVideoActor() {
      const row = queue.get(id);

      const stage =
        row.state === "ready" || row.state === "deferred"
          ? (stages[row.completed] ?? null)
          : null;

      const actor = yield* createEffectActor(machine, { input: { id, stage } });

      yield* watchActor("rea-video-queue", actor);

      // @effect-diagnostics-next-line anyUnknownInErrorContext:off -- XState's join exposes unknown defects, not stage failures.
      yield* join(actor).pipe(Effect.orDie);

      const { pause } = actor.getSnapshot().context;

      return pause === null ? queue.get(id) : yield* Effect.fail(pause);
    })
  );
};
