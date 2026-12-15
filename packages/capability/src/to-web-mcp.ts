import { Effect, Schema } from "effect";

import { Approval, ApprovalDenied } from "./approval.js";
import type { ApprovalService } from "./approval.js";
import { failureSchemaOf } from "./contract.js";
import type {
  AnyContract,
  Capability,
  FailureOf,
  PlainSchema,
} from "./contract.js";

export const toolJsonSchema = (codec: PlainSchema) => {
  const { schema, definitions } = Schema.toJsonSchemaDocument(codec);

  return Object.keys(definitions).length === 0
    ? schema
    : { ...schema, $defs: definitions };
};

const message = Schema.is(Schema.Struct({ message: Schema.String }));

class WebMcpExecutionError extends Schema.TaggedError<
  WebMcpExecutionError,
  { readonly brand: unique symbol }
>()("WebMcpExecutionError", {
  message: Schema.String,
  cause: Schema.Defect(),
}) {}

const denyApproval: ApprovalService = {
  approve: (capabilityName) =>
    Effect.fail(
      new ApprovalDenied({ capabilityName, reason: "Approval is required" })
    ),
};

export const toWebMcp = <C extends AnyContract>(
  capability: Capability<C>,
  approval = denyApproval
) => {
  const { contract, handler } = capability;

  const run: (
    input: C["input"]["Type"]
  ) => Effect.Effect<C["output"]["Type"], FailureOf<C>["Type"], Approval> =
    handler;

  const { title, readOnly, destructive, consequential, untrustedContent } =
    contract.annotations;

  const isFailure = Schema.is(failureSchemaOf(contract));
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(contract.input));
  const encode = Schema.encodeEffect(Schema.toCodecJson(contract.output));

  return {
    name: contract.name,
    title,
    description: contract.description,
    inputSchema: toolJsonSchema(contract.input),
    outputSchema: toolJsonSchema(contract.output),
    annotations: {
      readOnlyHint: readOnly && !contract.needsApproval,
      consequentialHint:
        contract.needsApproval || destructive || consequential === true,
      untrustedContentHint: untrustedContent ?? false,
    },
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Browser arguments are untrusted until the contract decoder runs.
    execute: (args: unknown, options?: { readonly signal?: AbortSignal }) =>
      Effect.runPromise(
        decode(args).pipe(
          Effect.mapError(
            (cause) =>
              new WebMcpExecutionError({
                cause,
                message: `Invalid input for ${contract.name}`,
              })
          ),
          Effect.flatMap((input) =>
            run(input).pipe(
              Effect.provideService(Approval, approval),
              Effect.mapError(
                (failure) =>
                  new WebMcpExecutionError({
                    cause: failure,
                    message:
                      isFailure(failure) && message(failure)
                        ? failure.message
                        : `Could not run ${contract.name}`,
                  })
              )
            )
          ),
          Effect.flatMap((output) =>
            encode(output).pipe(
              Effect.mapError(
                (cause) =>
                  new WebMcpExecutionError({
                    cause,
                    message: `Invalid output for ${contract.name}`,
                  })
              )
            )
          )
        ),
        { signal: options?.signal }
      ),
  };
};

export type WebMcpTool = ReturnType<typeof toWebMcp>;

export interface WebMcpContext {
  readonly registerTool: (
    tool: WebMcpTool,
    options: { readonly signal: AbortSignal }
  ) => Promise<void> | void;
  readonly unregisterTool?: (name: string) => void;
}

// @effect-diagnostics-next-line asyncFunction:off -- Keep the registrar at the browser Promise/AbortSignal boundary.
export const registerWebMcp = async (
  context: WebMcpContext,
  tools: readonly WebMcpTool[],
  signal: AbortSignal
) => {
  for (const tool of tools) {
    signal.throwIfAborted();
    const registration = context.registerTool(tool, { signal });

    if (context.unregisterTool !== undefined && registration === undefined) {
      signal.addEventListener(
        "abort",
        () => context.unregisterTool?.(tool.name),
        { once: true }
      );
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- Stop on the first failed registration; the caller aborts the partial set.
    await registration;
  }
};
