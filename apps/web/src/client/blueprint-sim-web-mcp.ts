import { createBlueprintSimWebMcpTools } from "@rat-stack/site/blueprint-sim-tools";

import {
  getMountedBlueprintSim,
  listMountedBlueprintSims,
} from "../features/blueprints/live-registry.js";

export const blueprintSimWebMcpTools = () =>
  createBlueprintSimWebMcpTools({
    list: listMountedBlueprintSims,
    get: getMountedBlueprintSim,
  });
