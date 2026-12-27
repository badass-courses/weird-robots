export type BlueprintSimKind =
  | "eyeball-quad"
  | "four-bar"
  | "hand-eye"
  | "blink-lid"
  | "concentric-section"
  | "jumper-xray"
  | "box-swarm";

export type BlueprintControl =
  | {
      readonly type: "range";
      readonly id: string;
      readonly label: string;
      readonly min: number;
      readonly max: number;
      readonly step: number;
      readonly unit?: string;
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

export interface BlueprintReadout {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly tone?: "normal" | "warn" | "fault";
}

export interface BlueprintPanel {
  readonly id: string;
  readonly label: string;
  readonly viewBox: string;
  readonly svgInner: string;
  readonly touchDrag?: boolean;
}

export interface BlueprintFrame {
  readonly svgInner: string;
  readonly readouts: readonly BlueprintReadout[];
  readonly statusBanner?: {
    readonly tone: "ok" | "warn" | "fault";
    readonly text: string;
  };
  readonly panels?: readonly BlueprintPanel[];
}

export interface BlueprintSimDefinition {
  readonly kind: BlueprintSimKind;
  readonly viewBox: string;
  readonly defaultParams: Readonly<Record<string, number>>;
  readonly controls: readonly BlueprintControl[];
  readonly layout?: "single" | "quad";
  readonly header?: {
    readonly figCode: string;
    readonly title: string;
    readonly rightTag: string;
  };
  readonly hideReset?: boolean;
  readonly hideReadouts?: boolean;
  readonly hasPlayLoop?: boolean;
  readonly autoPlay?: boolean;
  readonly step?: (
    params: Readonly<Record<string, number>>,
    dtSeconds: number
  ) => Readonly<Record<string, number>>;
  readonly onAction?: (
    actionId: string,
    params: Readonly<Record<string, number>>
  ) => Readonly<Record<string, number>>;
  readonly onPointerDrag?: (
    x: number,
    y: number,
    params: Readonly<Record<string, number>>
  ) => Readonly<Record<string, number>>;
  readonly onPanelPointer?: (
    panelId: string,
    x: number,
    y: number,
    params: Readonly<Record<string, number>>,
    phase: "hover" | "drag" | "tap"
  ) => Readonly<Record<string, number>>;
  readonly render: (params: Readonly<Record<string, number>>) => BlueprintFrame;
}
