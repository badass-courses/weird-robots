import { BlueprintSimKind as BlueprintSimKindSchema } from "../../../../site/src/reader-node.js";
import { analyzeBlinkGap, blinkLidSim } from "./blink-lid.js";
import type { BlinkGapAnalysis } from "./blink-lid.js";
import { boxSwarmSim, solveBoxSwarm } from "./box-swarm.js";
import type { BoxSwarmFaultCode, BoxSwarmState } from "./box-swarm.js";
import {
  concentricSectionSim,
  solveConcentricSection,
} from "./concentric-section.js";
import type { ConcentricState } from "./concentric-section.js";
import { eyeballQuadSim, solveEyeballQuad } from "./eyeball-quad.js";
import type { Eyeball3DState, Vec3 } from "./eyeball-quad.js";
import { fourBarSim, solveFourBar } from "./four-bar.js";
import type { FourBarSolution } from "./four-bar.js";
import { handEyeSim, solveHandEye } from "./hand-eye.js";
import type { HandEyeSolution } from "./hand-eye.js";
import { jumperXraySim, solveJumperXray } from "./jumper-xray.js";
import type {
  JumperLimbChain,
  JumperVec3,
  JumperXrayState,
} from "./jumper-xray.js";
import type { BlueprintSimDefinition, BlueprintSimKind } from "./types.js";

export {
  analyzeBlinkGap,
  blinkLidSim,
  BlueprintSimKindSchema,
  boxSwarmSim,
  concentricSectionSim,
  eyeballQuadSim,
  fourBarSim,
  handEyeSim,
  jumperXraySim,
  solveBoxSwarm,
  solveConcentricSection,
  solveEyeballQuad,
  solveFourBar,
  solveHandEye,
  solveJumperXray,
};

export type {
  BlinkGapAnalysis,
  BoxSwarmFaultCode,
  BoxSwarmState,
  ConcentricState,
  Eyeball3DState,
  FourBarSolution,
  HandEyeSolution,
  JumperLimbChain,
  JumperVec3,
  JumperXrayState,
  Vec3,
};

export const blueprintSimRegistry: Readonly<
  Record<BlueprintSimKind, BlueprintSimDefinition>
> = {
  "eyeball-quad": eyeballQuadSim,
  "four-bar": fourBarSim,
  "hand-eye": handEyeSim,
  "blink-lid": blinkLidSim,
  "concentric-section": concentricSectionSim,
  "jumper-xray": jumperXraySim,
  "box-swarm": boxSwarmSim,
};

export const ALL_BLUEPRINT_SIMS: readonly BlueprintSimDefinition[] = [
  eyeballQuadSim,
  fourBarSim,
  handEyeSim,
  blinkLidSim,
  concentricSectionSim,
  jumperXraySim,
  boxSwarmSim,
];

export const getBlueprintSim = (
  kind: BlueprintSimKind
): BlueprintSimDefinition => blueprintSimRegistry[kind];
