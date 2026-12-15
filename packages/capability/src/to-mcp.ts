import { Effect, Layer, Schema } from "effect";
import * as McpServer from "effect/ai/McpServer";
import * as Tool from "effect/ai/Tool";
import * as Toolkit from "effect/ai/Toolkit";

import type { AnyCapability, InputSchema } from "./contract.js";

type ReadCapability = Pick<AnyCapability, "_tag"> & {
  readonly contract: AnyCapability["contract"] & {
    readonly needsApproval: false;
  };
  readonly handler: (
    input: never
  ) => Effect.Effect<unknown, { readonly message: string }>;
};

export const toMcp = (capabilities: readonly ReadCapability[]) => {
  const definitions = capabilities.map(({ contract, handler }) => {
    const { name, input, output, description, annotations } = contract;

    const tool = Tool.make(name, {
      description,
      parameters: input,
      success: output,
      failure: Schema.String,
      failureMode: "return",
    })
      .annotate(Tool.Readonly, annotations.readOnly)
      .annotate(Tool.Destructive, annotations.destructive)
      .annotate(Tool.Idempotent, annotations.idempotent)
      .annotate(Tool.OpenWorld, annotations.openWorld);

    const run = (args: InputSchema["Type"]) =>
      // SAFETY: the toolkit decodes arguments against the same capability's input schema before calling this paired handler.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The heterogeneous capability list erases the handler's input type.
      handler(args as never);

    return {
      tool:
        annotations.title === undefined
          ? tool
          : tool.annotate(Tool.Title, annotations.title),
      handle: (args: InputSchema["Type"]) =>
        run(args).pipe(Effect.mapError(({ message }) => message)),
    };
  });

  const toolkit = Toolkit.make(...definitions.map(({ tool }) => tool));

  return McpServer.toolkit(toolkit).pipe(
    Layer.provide(
      toolkit.toLayer(
        Object.fromEntries(
          definitions.map(({ tool, handle }) => [tool.name, handle])
        )
      )
    )
  );
};
