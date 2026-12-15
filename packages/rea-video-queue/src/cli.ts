// @effect-diagnostics-next-line nodeBuiltinImport:off -- CLI boundary owns OS dispatch and flock.
import { spawn } from "node:child_process";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read the config before replacing the command process with flock.
import { mkdirSync, readFileSync } from "node:fs";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Resolve config paths even for non-Effect CLI commands.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Effect, Option, Result, Schema } from "effect";

import { runVideo } from "./machine.ts";
import type { Execute } from "./machine.ts";
import {
  FailureSchema,
  PauseSchema,
  Queue,
  ReceiptSchema,
  stages,
  validId,
} from "./queue.ts";
import type { Failure, Pause, Receipt, Video } from "./queue.ts";

const driver = fileURLToPath(new URL("../worker/dispatch.py", import.meta.url));

const absolute = Schema.String.check(
  Schema.makeFilter((value) => path.isAbsolute(value))
);

const readConfig = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      queueRoot: absolute,
      sourceRoot: absolute,
      parallel: Schema.optionalKey(
        Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
      ),
    })
  )
);

type Config = ReturnType<typeof readConfig>;

type Request =
  | { verb: "enqueue"; ids: string[]; soundtrack: boolean }
  | { verb: "status" }
  | { verb: "run"; max: number }
  | { verb: "retry" | "drop"; id: string };

const parse = ([verb = "", ...args]: string[]): Request => {
  switch (verb) {
    case "enqueue": {
      const ids = args.filter((a) => a !== "--soundtrack");

      if (ids.length > 0 && ids.every((id) => validId.test(id))) {
        return { verb, ids, soundtrack: args.includes("--soundtrack") };
      }

      break;
    }

    case "run": {
      const max = args.length === 0 ? 100 : Number(args[1]);

      if (
        (args.length === 0 || (args.length === 2 && args[0] === "--max")) &&
        Number.isSafeInteger(max) &&
        max > 0
      ) {
        return { verb, max };
      }

      break;
    }

    case "status": {
      if (args.length === 0) {
        return { verb };
      }

      break;
    }

    case "retry":
    case "drop": {
      const [id] = args;

      if (id !== undefined && args.length === 1 && validId.test(id)) {
        return { verb, id };
      }

      break;
    }

    default: {
      break;
    }
  }

  throw new Error(
    "Usage: enqueue <id…> [--soundtrack] | run [--max N] | status | retry <id> | drop <id>"
  );
};

const decodeReceipt = Schema.decodeUnknownOption(
  Schema.fromJsonString(ReceiptSchema)
);

const decodeFailure = Schema.decodeUnknownOption(
  Schema.fromJsonString(FailureSchema)
);

const decodePause = Schema.decodeUnknownOption(
  Schema.fromJsonString(PauseSchema)
);

const decodeStage = (
  output: string,
  code: number | null,
  signal: NodeJS.Signals | null
) => {
  const receipt = code === 0 ? decodeReceipt(output) : Option.none();

  if (Option.isSome(receipt)) {
    return Effect.succeed(receipt.value);
  }

  const pause = code === 0 ? decodePause(output) : Option.none();

  if (Option.isSome(pause)) {
    return Effect.fail(pause.value);
  }

  return Effect.fail(
    Option.getOrElse(decodeFailure(output), (): Failure => ({
      kind: "retryable",
      message: `Stage adapter exited without receipt (${code ?? signal})`,
    }))
  );
};

const invoke =
  (configPath: string, workRoot: string): Execute =>
  (id, stage, source, soundtrack, inputs) =>
    Effect.callback<Receipt, Failure | Pause>((resume) => {
      const request = JSON.stringify({
        id,
        stage,
        source,
        soundtrack,
        inputs,
        workRoot,
      });

      const child = spawn("python3", ["-B", driver, configPath], {
        stdio: ["pipe", "pipe", "inherit"],
      });

      let output = "";

      child.stdin.on("error", () => {
        child.kill();
      });
      child.stdin.end(request);
      child.stdout.setEncoding("utf-8");
      child.stdout.on("data", (data: string) => {
        output += data;
      });
      child.on("error", (error) => {
        resume(Effect.fail({ kind: "invalid", message: error.message }));
      });
      child.on("close", (code, signal) => {
        resume(decodeStage(output, code, signal));
      });

      return Effect.sync(() => {
        child.kill();
      });
    });

const runQueued = Effect.fn("reaVideo.runQueued")(function* runQueued(
  queue: Queue,
  config: Config,
  configPath: string,
  max: number
) {
  queue.recover();

  const execute = invoke(configPath, config.queueRoot);
  let pause: Pause | undefined;

  const rows = yield* Effect.forEach(
    queue.eligible(max),
    (row) =>
      Effect.gen(function* runClaim() {
        if (pause !== undefined) {
          return null;
        }

        const result = yield* Effect.result(runVideo(queue, execute, row.id));

        return Result.match(result, {
          onSuccess: (video) => video,
          onFailure: (reason) => {
            pause ??= reason;

            return null;
          },
        });
      }),
    { concurrency: config.parallel ?? 6 }
  );

  if (pause !== undefined) {
    process.exitCode = 1;

    return { error: `Queue paused: ${pause.message}` };
  }

  const settled = rows.filter((row) => row !== null);

  if (settled.some((row) => row.state === "failed")) {
    process.exitCode = 1;
  }

  return settled;
});

type Reply =
  | Video
  | Video[]
  | { id: string; dropped: boolean }
  | { error: string };

const dispatch = (
  queue: Queue,
  config: Config,
  configPath: string,
  args: Request
): Reply | Promise<Reply> => {
  switch (args.verb) {
    case "enqueue": {
      return args.ids.map((id) =>
        queue.enqueue(
          id,
          path.join(config.sourceRoot, id, `${id}.mp4`),
          args.soundtrack
        )
      );
    }

    case "status": {
      return queue
        .list()
        .map((row) => ({ ...row, nextStage: stages[row.completed] ?? null }));
    }

    case "retry": {
      queue.recover();

      return queue.retry(args.id);
    }

    case "drop": {
      queue.recover();

      return { id: args.id, dropped: queue.drop(args.id) };
    }

    case "run": {
      return Effect.runPromise(runQueued(queue, config, configPath, args.max));
    }

    default: {
      return { error: "Unknown command" };
    }
  }
};

// @effect-diagnostics-next-line asyncFunction:off -- Node CLI entry point closes its SQLite handle after dispatch.
const main = async (): Promise<Reply> => {
  const locked = process.argv[2] === "--under-lock";
  const argv = process.argv.slice(locked ? 3 : 2);
  const request = parse(argv);

  const configPath = path.resolve(
    process.env.REA_QUEUE_CONFIG ?? "rea-queue.json"
  );

  const config = readConfig(readFileSync(configPath, "utf-8"));

  process.umask(0o077);
  mkdirSync(config.queueRoot, { recursive: true, mode: 0o700 });

  if (!locked && request.verb !== "enqueue" && request.verb !== "status") {
    if (process.execve === undefined) {
      throw new Error("The queue requires Linux Node 24 with process.execve");
    }

    process.execve("/usr/bin/flock", [
      "flock",
      "--no-fork",
      "--nonblock",
      "--conflict-exit-code",
      "75",
      path.join(config.queueRoot, "controller.lock"),
      process.execPath,
      import.meta.filename,
      "--under-lock",
      ...argv,
    ]);
    throw new Error("Unable to exec the flock controller");
  }

  const queue = new Queue(path.join(config.queueRoot, "queue.sqlite"));

  try {
    return await dispatch(queue, config, configPath, request);
  } finally {
    queue.db.close();
  }
};

try {
  const result = await main();
  process.stdout.write(`${JSON.stringify(result)}\n`);
} catch (error) {
  process.stdout.write(
    `${JSON.stringify({ error: error instanceof Error ? error.message : String(error) })}\n`
  );
  process.exitCode = 1;
}
