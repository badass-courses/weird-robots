import type {
  BlueprintControl,
  BlueprintFrame,
  BlueprintSimKind,
} from "./types.js";

export interface BlueprintSimController {
  readonly kind: BlueprintSimKind;
  readonly title: string;
  readonly controls: readonly BlueprintControl[];
  readonly getParams: () => Readonly<Record<string, number>>;
  readonly setParams: (
    patch: Readonly<Record<string, number>>
  ) => BlueprintFrame;
  readonly runAction: (actionId: string) => BlueprintFrame;
  readonly getFrame: () => BlueprintFrame;
}

const mountedControllers = new Set<BlueprintSimController>();

export const registerBlueprintSimController = (
  controller: BlueprintSimController
): (() => void) => {
  mountedControllers.add(controller);

  return () => {
    mountedControllers.delete(controller);
  };
};

export const listMountedBlueprintSims =
  (): readonly BlueprintSimController[] => [...mountedControllers];

export const getMountedBlueprintSim = (
  kind: BlueprintSimKind
): BlueprintSimController | undefined => {
  for (const controller of mountedControllers) {
    if (controller.kind === kind) {
      return controller;
    }
  }

  return undefined;
};
