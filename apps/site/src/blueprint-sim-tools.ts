import { defineContract } from "@rat-stack/capability/contract";
import { implement } from "@rat-stack/capability/implement";
import { toWebMcp } from "@rat-stack/capability/to-web-mcp";
import type { WebMcpTool } from "@rat-stack/capability/to-web-mcp";
import { Effect, Schema } from "effect";

import { BlueprintSimKind } from "./reader-node.js";

export type BlueprintSimKindValue = typeof BlueprintSimKind.Type;

export const BlueprintDeliberateBreakScenario = Schema.Literals([
  "crank_65mm_lockup",
  "short_tiller_bind",
  "pivot_offset_5mm",
  "mannequin_stare",
  "scale_24mm_collapse",
  "stale_write_refused",
  "one_sided_seam_refused",
  "claim_trespass_refused",
  "undo_others_refused",
]);

export type BlueprintDeliberateBreakScenarioValue =
  typeof BlueprintDeliberateBreakScenario.Type;

export const BLUEPRINT_SCENARIOS_BY_KIND: Readonly<
  Record<
    BlueprintSimKindValue,
    readonly BlueprintDeliberateBreakScenarioValue[]
  >
> = {
  "eyeball-quad": [],
  "four-bar": ["crank_65mm_lockup"],
  "hand-eye": ["short_tiller_bind"],
  "blink-lid": ["pivot_offset_5mm"],
  "concentric-section": ["mannequin_stare", "scale_24mm_collapse"],
  "jumper-xray": [],
  "box-swarm": [
    "stale_write_refused",
    "one_sided_seam_refused",
    "claim_trespass_refused",
    "undo_others_refused",
  ],
};

const BlueprintReadoutTone = Schema.Literals(["normal", "warn", "fault"]);

const BlueprintReadoutSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  value: Schema.String,
  tone: BlueprintReadoutTone,
});

const BlueprintStatusBannerSchema = Schema.Struct({
  tone: Schema.Literals(["ok", "warn", "fault"]),
  text: Schema.String,
});

const BlueprintControlSchema = Schema.Struct({
  id: Schema.String,
  type: Schema.Literals(["range", "toggle", "action"]),
  label: Schema.String,
  min: Schema.optionalKey(Schema.Finite),
  max: Schema.optionalKey(Schema.Finite),
  step: Schema.optionalKey(Schema.Finite),
  unit: Schema.optionalKey(Schema.String),
  options: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        value: Schema.Finite,
        label: Schema.String,
      })
    )
  ),
});

const BlueprintSimSummarySchema = Schema.Struct({
  kind: BlueprintSimKind,
  title: Schema.String,
  params: Schema.Record(Schema.String, Schema.Finite),
  controls: Schema.Array(BlueprintControlSchema),
  scenarios: Schema.Array(BlueprintDeliberateBreakScenario),
  readouts: Schema.Array(BlueprintReadoutSchema),
  statusBanner: Schema.NullOr(BlueprintStatusBannerSchema),
});

export class BlueprintSimUnavailable extends Schema.TaggedError<
  BlueprintSimUnavailable,
  { readonly brand: unique symbol }
>()("BlueprintSimUnavailable", {
  message: Schema.String,
}) {}

export interface MountedBlueprintReadout {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly tone?: "normal" | "warn" | "fault" | undefined;
}

export interface MountedBlueprintFrame {
  readonly readouts: readonly MountedBlueprintReadout[];
  readonly statusBanner?:
    | {
        readonly tone: "ok" | "warn" | "fault";
        readonly text: string;
      }
    | undefined;
}

export type MountedBlueprintControl =
  | {
      readonly type: "range";
      readonly id: string;
      readonly label: string;
      readonly min: number;
      readonly max: number;
      readonly step: number;
      readonly unit?: string | undefined;
    }
  | {
      readonly type: "toggle";
      readonly id: string;
      readonly label: string;
      readonly options: readonly {
        readonly value: number;
        readonly label: string;
      }[];
    }
  | {
      readonly type: "action";
      readonly id: string;
      readonly label: string;
    };

export interface MountedBlueprintController {
  readonly kind: BlueprintSimKindValue;
  readonly title: string;
  readonly controls: readonly MountedBlueprintControl[];
  readonly getParams: () => Readonly<Record<string, number>>;
  readonly setParams: (
    patch: Readonly<Record<string, number>>
  ) => MountedBlueprintFrame;
  readonly runAction: (actionId: string) => MountedBlueprintFrame;
  readonly getFrame: () => MountedBlueprintFrame;
}

export interface BlueprintSimHost {
  readonly list: () => readonly MountedBlueprintController[];
  readonly get: (
    kind: BlueprintSimKindValue
  ) => MountedBlueprintController | undefined;
}

const normalizeReadouts = (readouts: readonly MountedBlueprintReadout[]) =>
  readouts.map((readout) => ({
    id: readout.id,
    label: readout.label,
    value: readout.value,
    tone: readout.tone ?? ("normal" as const),
  }));

const normalizeControl = (
  control: MountedBlueprintControl
): typeof BlueprintControlSchema.Type => {
  if (control.type === "range") {
    return control.unit === undefined
      ? {
          id: control.id,
          type: "range",
          label: control.label,
          min: control.min,
          max: control.max,
          step: control.step,
        }
      : {
          id: control.id,
          type: "range",
          label: control.label,
          min: control.min,
          max: control.max,
          step: control.step,
          unit: control.unit,
        };
  }

  if (control.type === "toggle") {
    return {
      id: control.id,
      type: "toggle",
      label: control.label,
      options: control.options.map((option) => ({
        value: option.value,
        label: option.label,
      })),
    };
  }

  return {
    id: control.id,
    type: "action",
    label: control.label,
  };
};

const listBlueprintSimsContract = defineContract("list_blueprint_sims", {
  annotations: {
    idempotent: true,
    readOnly: true,
    title: "List interactive blueprint simulators",
  },
  description:
    "List the interactive kinematic blueprint simulators mounted on the current page, including their controls, current parameters, live readouts, and supported deliberate-break scenarios.",
  failure: BlueprintSimUnavailable,
  input: Schema.Struct({}),
  output: Schema.Struct({
    sims: Schema.Array(BlueprintSimSummarySchema),
  }),
});

const setSimParamsContract = defineContract("set_sim_params", {
  annotations: {
    idempotent: true,
    readOnly: false,
    title: "Set blueprint simulator parameters",
  },
  description:
    "Update one or more numeric parameters on a mounted blueprint simulator on the current page and return the updated live readouts and status banner.",
  failure: BlueprintSimUnavailable,
  input: Schema.Struct({
    kind: BlueprintSimKind,
    params: Schema.Record(Schema.String, Schema.Finite),
  }),
  output: Schema.Struct({
    kind: BlueprintSimKind,
    params: Schema.Record(Schema.String, Schema.Finite),
    readouts: Schema.Array(BlueprintReadoutSchema),
    statusBanner: Schema.NullOr(BlueprintStatusBannerSchema),
  }),
});

const inspectClearanceContract = defineContract("inspect_clearance", {
  annotations: {
    idempotent: true,
    readOnly: true,
    title: "Inspect blueprint simulator clearances",
  },
  description:
    "Inspect live clearance, transmission angle, wall thickness, and fault/warning status for a mounted blueprint simulator on the current page.",
  failure: BlueprintSimUnavailable,
  input: Schema.Struct({
    kind: BlueprintSimKind,
  }),
  output: Schema.Struct({
    kind: BlueprintSimKind,
    params: Schema.Record(Schema.String, Schema.Finite),
    hasFault: Schema.Boolean,
    hasWarning: Schema.Boolean,
    readouts: Schema.Array(BlueprintReadoutSchema),
    statusBanner: Schema.NullOr(BlueprintStatusBannerSchema),
  }),
});

const triggerDeliberateBreakContract = defineContract(
  "trigger_deliberate_break",
  {
    annotations: {
      idempotent: true,
      readOnly: false,
      title: "Trigger a deliberate-break scenario on a blueprint simulator",
    },
    description:
      "Trigger a named deliberate-break scenario (crank_65mm_lockup, short_tiller_bind, pivot_offset_5mm, mannequin_stare, or scale_24mm_collapse) on a mounted blueprint simulator and return its resulting fault/warning readouts.",
    failure: BlueprintSimUnavailable,
    input: Schema.Struct({
      kind: BlueprintSimKind,
      scenario: BlueprintDeliberateBreakScenario,
    }),
    output: Schema.Struct({
      kind: BlueprintSimKind,
      scenario: BlueprintDeliberateBreakScenario,
      params: Schema.Record(Schema.String, Schema.Finite),
      readouts: Schema.Array(BlueprintReadoutSchema),
      statusBanner: Schema.NullOr(BlueprintStatusBannerSchema),
    }),
  }
);

const missingSimError = (kind: BlueprintSimKindValue) =>
  new BlueprintSimUnavailable({
    message: `No '${kind}' blueprint simulator is mounted on this page.`,
  });

export const createBlueprintSimWebMcpTools = (
  host: BlueprintSimHost
): readonly WebMcpTool[] => [
  toWebMcp(
    implement(listBlueprintSimsContract, () =>
      Effect.sync(() => ({
        sims: host.list().map((controller) => {
          const frame = controller.getFrame();

          return {
            kind: controller.kind,
            title: controller.title,
            params: { ...controller.getParams() },
            controls: controller.controls.map(normalizeControl),
            scenarios: [...BLUEPRINT_SCENARIOS_BY_KIND[controller.kind]],
            readouts: normalizeReadouts(frame.readouts),
            statusBanner: frame.statusBanner ?? null,
          };
        }),
      }))
    )
  ),
  toWebMcp(
    implement(setSimParamsContract, ({ kind, params }) =>
      Effect.suspend(() => {
        const controller = host.get(kind);

        if (controller === undefined) {
          return Effect.fail(missingSimError(kind));
        }

        const frame = controller.setParams(params);

        return Effect.succeed({
          kind: controller.kind,
          params: { ...controller.getParams() },
          readouts: normalizeReadouts(frame.readouts),
          statusBanner: frame.statusBanner ?? null,
        });
      })
    )
  ),
  toWebMcp(
    implement(inspectClearanceContract, ({ kind }) =>
      Effect.suspend(() => {
        const controller = host.get(kind);

        if (controller === undefined) {
          return Effect.fail(missingSimError(kind));
        }

        const frame = controller.getFrame();
        const readouts = normalizeReadouts(frame.readouts);

        const hasFault =
          frame.statusBanner?.tone === "fault" ||
          readouts.some((readout) => readout.tone === "fault");

        const hasWarning =
          frame.statusBanner?.tone === "warn" ||
          readouts.some((readout) => readout.tone === "warn");

        return Effect.succeed({
          kind: controller.kind,
          params: { ...controller.getParams() },
          hasFault,
          hasWarning,
          readouts,
          statusBanner: frame.statusBanner ?? null,
        });
      })
    )
  ),
  toWebMcp(
    implement(triggerDeliberateBreakContract, ({ kind, scenario }) =>
      Effect.suspend(() => {
        const controller = host.get(kind);

        if (controller === undefined) {
          return Effect.fail(missingSimError(kind));
        }

        const allowed = BLUEPRINT_SCENARIOS_BY_KIND[kind];

        if (!allowed.includes(scenario)) {
          return Effect.fail(
            new BlueprintSimUnavailable({
              message: `Scenario '${scenario}' is not valid for '${kind}'. Valid scenarios: ${allowed.join(", ")}.`,
            })
          );
        }

        const frame = controller.runAction(scenario);

        return Effect.succeed({
          kind: controller.kind,
          scenario,
          params: { ...controller.getParams() },
          readouts: normalizeReadouts(frame.readouts),
          statusBanner: frame.statusBanner ?? null,
        });
      })
    )
  ),
];
