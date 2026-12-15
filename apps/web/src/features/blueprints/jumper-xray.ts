import {
  clamp,
  DASH_CENTRE,
  DASH_FINE,
  DASH_HIDDEN,
  defIdsFor,
  defsBlock,
  degToRad,
  finiteOr,
  INK,
  MUTED,
  num,
  RULE,
  RULE_STRONG,
  SURFACE,
  svgCircle,
  svgLine,
  svgPath,
  svgRect,
  svgText,
  SW_HAIR,
  SW_HEAVY,
  SW_MED,
  SW_OUTLINE,
  SW_THIN,
} from "./svg-helpers.js";
import type {
  BlueprintFrame,
  BlueprintReadout,
  BlueprintSimDefinition,
} from "./types.js";

const VIEW_W = 880;

const VIEW_H = 420;

const VIEW_BOX = `0 0 ${VIEW_W} ${VIEW_H}`;

const VP_X0 = 24;

const VP_Y0 = 58;

const VP_W = 580;

const VP_H = 338;

const VP_CX = VP_X0 + VP_W / 2;

const VP_CY = VP_Y0 + VP_H / 2 - 22;

const SCALE = 0.64;

const GROUND_Z = -126;

const IDS = defIdsFor("jx");

export interface JumperVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface JumperLimbChain {
  readonly id: "LF" | "RF" | "LM" | "RM" | "LR" | "RR";
  readonly kind: "claw" | "leg";
  readonly dof: number;
  readonly busTap: JumperVec3;
  readonly joints: readonly JumperVec3[];
  readonly tip: JumperVec3;
  readonly fingerBase?: JumperVec3;
  readonly fingerTip?: JumperVec3;
}

export interface JumperXrayState {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly xrayPct: number;
  readonly harnessLayer: number;
  readonly gaitMode: number;
  readonly phaseDeg: number;
  readonly limbs: readonly JumperLimbChain[];
  readonly spanXMm: number;
  readonly spanYMm: number;
  readonly clearanceMm: number;
}

interface ProjectedPoint {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

interface DrawItem {
  readonly depth: number;
  readonly svg: string;
}

interface RenderFlags {
  readonly showBus: boolean;
  readonly showPower: boolean;
  readonly showSensors: boolean;
  readonly showInternals: boolean;
  readonly shellSolid: boolean;
  readonly xrayPct: number;
}

type Projector = (p: JumperVec3) => ProjectedPoint;

const add3 = (a: JumperVec3, b: JumperVec3): JumperVec3 => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

const rotX = (v: JumperVec3, rad: number): JumperVec3 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  return {
    x: v.x,
    y: v.y * c - v.z * s,
    z: v.y * s + v.z * c,
  };
};

const rotY = (v: JumperVec3, rad: number): JumperVec3 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  return {
    x: v.x * c + v.z * s,
    y: v.y,
    z: -v.x * s + v.z * c,
  };
};

const rotZ = (v: JumperVec3, rad: number): JumperVec3 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  return {
    x: v.x * c - v.y * s,
    y: v.x * s + v.y * c,
    z: v.z,
  };
};

const projectPoint = (
  p: JumperVec3,
  yawRad: number,
  pitchRad: number
): ProjectedPoint => {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const rx = p.x * cy - p.y * sy;
  const ry = p.x * sy + p.y * cy;
  const rz = p.z;
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const screenX = rx;
  const screenY = ry * sp + rz * cp;
  const depth = ry * cp - rz * sp;

  return {
    depth,
    x: VP_CX + screenX * SCALE,
    y: VP_CY - screenY * SCALE,
  };
};

interface ClawAngles {
  readonly yaw: number;
  readonly upperTilt: number;
  readonly forearmBend: number;
  readonly palmBend: number;
  readonly fingerClose: number;
}

const clawAnglesForMode = (
  side: 1 | -1,
  gaitMode: number,
  phaseRad: number
): ClawAngles => {
  const phase = side === 1 ? phaseRad : phaseRad + Math.PI;
  const swing = Math.sin(phase);
  const lift = Math.max(0, Math.cos(phase));

  if (gaitMode === 0) {
    return {
      fingerClose: side * -0.25,
      forearmBend: side * (-0.36 - 0.14 * lift),
      palmBend: side * (-0.54 + 0.18 * lift),
      upperTilt: -0.18 + 0.12 * lift,
      yaw: -side * (0.62 + 0.16 * swing),
    };
  }

  if (gaitMode === 1) {
    return {
      fingerClose: side * -0.45,
      forearmBend: side * (-0.3 - 0.12 * lift),
      palmBend: side * (-0.4 + 0.12 * lift),
      upperTilt: -0.14,
      yaw: -side * 0.68 + 0.2 * swing,
    };
  }

  if (gaitMode === 2) {
    const pinch = 0.5 + 0.5 * Math.sin(phaseRad);

    return {
      fingerClose: side * (-0.12 - 0.72 * pinch),
      forearmBend: side * 0.14,
      palmBend: side * 0.1,
      upperTilt: 0.3 + 0.08 * Math.cos(phaseRad),
      yaw: -side * 0.96,
    };
  }

  return {
    fingerClose: side * -0.48,
    forearmBend: side * -0.16,
    palmBend: side * -0.62,
    upperTilt: -0.04,
    yaw: -side * 0.56,
  };
};

const solveClawLimb = (
  id: "LF" | "RF",
  side: 1 | -1,
  gaitMode: number,
  phaseRad: number
): JumperLimbChain => {
  const j0Base: JumperVec3 = { x: 50.7, y: side * 61, z: 10.7 };
  const busTap: JumperVec3 = { x: 30, y: side * 26, z: 14 };
  const a = clawAnglesForMode(side, gaitMode, phaseRad);

  const j1 = add3(j0Base, rotZ({ x: 0, y: side * 6.4, z: -31.2 }, a.yaw));

  const j2 = add3(
    j1,
    rotZ(rotY({ x: side * 0.9, y: side * 47.9, z: 0.1 }, a.upperTilt), a.yaw)
  );

  const j3 = add3(
    j2,
    rotZ(
      rotY(
        rotX({ x: -side * 1.2, y: side * 50, z: 0 }, a.forearmBend),
        a.upperTilt
      ),
      a.yaw
    )
  );

  const tip = add3(
    j3,
    rotZ(
      rotY(
        rotX(
          { x: side * 4, y: side * 94, z: -0.6 },
          a.forearmBend + a.palmBend
        ),
        a.upperTilt
      ),
      a.yaw
    )
  );

  const fingerBase = add3(
    j3,
    rotZ(
      rotY(
        rotX(
          { x: side * 2.1, y: side * 32, z: -11.5 },
          a.forearmBend + a.palmBend
        ),
        a.upperTilt
      ),
      a.yaw
    )
  );

  const fingerTip = add3(
    fingerBase,
    rotZ(
      rotY(
        rotX(
          { x: -side * 2.2, y: side * 72, z: -3.3 },
          a.forearmBend + a.palmBend + a.fingerClose
        ),
        a.upperTilt
      ),
      a.yaw
    )
  );

  return {
    busTap,
    dof: 5,
    fingerBase,
    fingerTip,
    id,
    joints: [j0Base, j1, j2, j3],
    kind: "claw",
    tip,
  };
};

interface LegAngles {
  readonly hipYaw: number;
  readonly thighAngle: number;
  readonly calfAngle: number;
}

const legAnglesForMode = (
  side: 1 | -1,
  isRear: boolean,
  gaitMode: number,
  phaseRad: number
): LegAngles => {
  const tripodOffset = (side === 1) === isRear ? 0 : Math.PI;
  const phase = phaseRad + tripodOffset;
  const swing = Math.sin(phase);
  const lift = Math.max(0, Math.cos(phase));
  const baseYaw = isRear ? side * 0.62 : side * 0.06;

  if (gaitMode === 0) {
    return {
      calfAngle: side * (-0.94 - 0.16 * lift),
      hipYaw: baseYaw + 0.2 * swing,
      thighAngle: side * (-0.18 + 0.32 * lift),
    };
  }

  if (gaitMode === 1) {
    return {
      calfAngle: side * (-0.86 - 0.18 * swing),
      hipYaw: baseYaw + side * 0.08 * swing,
      thighAngle: side * (-0.14 + 0.28 * lift + 0.12 * swing),
    };
  }

  if (gaitMode === 2) {
    return {
      calfAngle: side * -1.02,
      hipYaw: isRear ? side * 0.72 : side * 0.12,
      thighAngle: side * -0.1,
    };
  }

  return {
    calfAngle: side * -1.34,
    hipYaw: isRear ? side * 0.64 : side * 0.04,
    thighAngle: side * 0.26,
  };
};

const solveWalkLeg = (
  id: "LM" | "RM" | "LR" | "RR",
  side: 1 | -1,
  isRear: boolean,
  gaitMode: number,
  phaseRad: number
): JumperLimbChain => {
  const j0Base: JumperVec3 = {
    x: isRear ? -65.3 : -7.3,
    y: side * (isRear ? 55.5 : 66.5),
    z: 7.5,
  };

  const busTap: JumperVec3 = {
    x: isRear ? -34 : -6,
    y: side * 28,
    z: 14,
  };

  const a = legAnglesForMode(side, isRear, gaitMode, phaseRad);

  const j1 = add3(
    j0Base,
    rotZ({ x: side * 1.1, y: side * 56.1, z: -24.9 }, a.hipYaw)
  );

  const j2 = add3(
    j1,
    rotZ(rotX({ x: -side * 1.2, y: side * 50, z: 0 }, a.thighAngle), a.hipYaw)
  );

  const tip = add3(
    j2,
    rotZ(
      rotX(
        { x: side * 0.8, y: side * 112, z: 6.2 },
        a.thighAngle + a.calfAngle
      ),
      a.hipYaw
    )
  );

  return {
    busTap,
    dof: 3,
    id,
    joints: [j0Base, j1, j2],
    kind: "leg",
    tip,
  };
};

export const solveJumperXray = (
  params: Readonly<Record<string, number>>
): JumperXrayState => {
  const yawDeg = clamp(finiteOr(params.yawDeg, -34), -180, 180);
  const pitchDeg = clamp(finiteOr(params.pitchDeg, 32), 12, 78);
  const xrayPct = clamp(finiteOr(params.xrayPct, 85), 0, 100);

  const harnessLayer = Math.round(
    clamp(finiteOr(params.harnessLayer, 0), 0, 3)
  );

  const gaitMode = Math.round(clamp(finiteOr(params.gaitMode, 0), 0, 3));
  const phaseDeg = ((finiteOr(params.phaseDeg, 0) % 360) + 360) % 360;
  const phaseRad = degToRad(phaseDeg);

  const limbs: readonly JumperLimbChain[] = [
    solveClawLimb("LF", 1, gaitMode, phaseRad),
    solveClawLimb("RF", -1, gaitMode, phaseRad),
    solveWalkLeg("LM", 1, false, gaitMode, phaseRad),
    solveWalkLeg("RM", -1, false, gaitMode, phaseRad),
    solveWalkLeg("LR", 1, true, gaitMode, phaseRad),
    solveWalkLeg("RR", -1, true, gaitMode, phaseRad),
  ];

  const tips = limbs.map((limb) => limb.tip);
  const xs = tips.map((t) => t.x);
  const ys = tips.map((t) => t.y);
  const legZs = limbs.flatMap((l) => (l.kind === "leg" ? [l.tip.z] : []));
  const minZ = Math.min(...legZs);

  return {
    clearanceMm: Math.max(0, -minZ - 14),
    gaitMode,
    harnessLayer,
    limbs,
    phaseDeg,
    pitchDeg,
    spanXMm: Math.max(...xs) - Math.min(...xs),
    spanYMm: Math.max(...ys) - Math.min(...ys),
    xrayPct,
    yawDeg,
  };
};

const polyPath = (pts: readonly ProjectedPoint[]): string =>
  `${pts.map((p, i) => `${i === 0 ? "M" : "L"}${num(p.x)},${num(p.y)}`).join(" ")} Z`;

const polylinePath = (pts: readonly ProjectedPoint[]): string =>
  pts.map((p, i) => `${i === 0 ? "M" : "L"}${num(p.x)},${num(p.y)}`).join(" ");

const meanDepth = (pts: readonly ProjectedPoint[]): number =>
  pts.reduce((sum, p) => sum + p.depth, 0) / Math.max(1, pts.length);

const drawWireframeBox = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  proj: Projector,
  fill: string,
  stroke: string,
  sw: number
): DrawItem => {
  const b0 = proj({ x: x0, y: y0, z: z0 });
  const b1 = proj({ x: x1, y: y0, z: z0 });
  const b2 = proj({ x: x1, y: y1, z: z0 });
  const b3 = proj({ x: x0, y: y1, z: z0 });
  const t0 = proj({ x: x0, y: y0, z: z1 });
  const t1 = proj({ x: x1, y: y0, z: z1 });
  const t2 = proj({ x: x1, y: y1, z: z1 });
  const t3 = proj({ x: x0, y: y1, z: z1 });

  const parts = [
    svgPath(polyPath([b0, b1, b2, b3]), {
      fill: "none",
      stroke,
      sw: SW_HAIR,
    }),
    svgLine(b0.x, b0.y, t0.x, t0.y, { stroke, sw: SW_HAIR }),
    svgLine(b1.x, b1.y, t1.x, t1.y, { stroke, sw: SW_HAIR }),
    svgLine(b2.x, b2.y, t2.x, t2.y, { stroke, sw: SW_HAIR }),
    svgLine(b3.x, b3.y, t3.x, t3.y, { stroke, sw: SW_HAIR }),
    svgPath(polyPath([t0, t1, t2, t3]), {
      fill,
      stroke,
      sw,
    }),
  ];

  return {
    depth: meanDepth([b0, b1, b2, b3, t0, t1, t2, t3]),
    svg: parts.join(""),
  };
};

const renderGroundReticle = (proj: Projector): DrawItem => {
  const ringPts: ProjectedPoint[] = [];

  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;

    ringPts.push(
      proj({ x: 195 * Math.cos(a), y: 195 * Math.sin(a), z: GROUND_Z })
    );
  }

  const xA = proj({ x: -210, y: 0, z: GROUND_Z });
  const xB = proj({ x: 210, y: 0, z: GROUND_Z });
  const yA = proj({ x: 0, y: -210, z: GROUND_Z });
  const yB = proj({ x: 0, y: 210, z: GROUND_Z });

  return {
    depth: -900,
    svg:
      svgPath(polyPath(ringPts), {
        dash: DASH_FINE,
        fill: "none",
        stroke: RULE,
        sw: SW_THIN,
      }) +
      svgLine(xA.x, xA.y, xB.x, xB.y, {
        dash: DASH_CENTRE,
        stroke: RULE,
        sw: SW_HAIR,
      }) +
      svgLine(yA.x, yA.y, yB.x, yB.y, {
        dash: DASH_CENTRE,
        stroke: RULE,
        sw: SW_HAIR,
      }),
  };
};

const renderInternalModules = (
  proj: Projector,
  flags: RenderFlags
): readonly DrawItem[] => {
  if (!flags.showInternals) {
    return [];
  }

  const result: DrawItem[] = [
    drawWireframeBox(
      -52,
      24,
      -30,
      30,
      -12,
      6,
      proj,
      flags.showPower ? `url(#${IDS.hatch45})` : SURFACE,
      flags.showPower ? INK : RULE_STRONG,
      flags.showPower ? SW_OUTLINE : SW_THIN
    ),
    drawWireframeBox(
      -44,
      46,
      -36,
      36,
      12,
      24,
      proj,
      SURFACE,
      flags.showBus || flags.showSensors ? INK : RULE_STRONG,
      flags.showBus || flags.showSensors ? SW_OUTLINE : SW_THIN
    ),
  ];

  if (flags.showPower) {
    const battOut = proj({ x: 18, y: 0, z: -3 });
    const pwrHub = proj({ x: 0, y: 0, z: 16 });
    const usbPd = proj({ x: -72, y: 0, z: 2 });

    result.push({
      depth: meanDepth([battOut, pwrHub, usbPd]) + 15,
      svg:
        svgPath(polylinePath([usbPd, battOut, pwrHub]), {
          fill: "none",
          stroke: INK,
          sw: SW_HEAVY,
        }) +
        svgCircle(pwrHub.x, pwrHub.y, 4.5, {
          fill: INK,
          stroke: SURFACE,
          sw: SW_THIN,
        }) +
        svgLine(usbPd.x, usbPd.y, VP_X0 + 104, VP_Y0 + 52, {
          dash: DASH_FINE,
          stroke: RULE_STRONG,
          sw: SW_HAIR,
        }) +
        svgText(VP_X0 + 16, VP_Y0 + 55, "25.2V · PD 3.1 140W", {
          anchor: "start",
          fill: INK,
          size: 9,
          weight: 700,
        }),
    });
  }

  const hub = proj({ x: 32, y: 0, z: 20 });
  const eyeL = proj({ x: 80.3, y: 18, z: 49.5 });
  const eyeR = proj({ x: 80.3, y: -18, z: 49.5 });
  const tof = proj({ x: 90.7, y: 0, z: 16.8 });
  const cam = proj({ x: 91.7, y: 14.2, z: 16.8 });
  const imu = proj({ x: -4, y: 0, z: 24 });
  const sensorStroke = flags.showSensors ? INK : RULE;
  const sensorSw = flags.showSensors ? SW_MED : SW_HAIR;

  result.push({
    depth: meanDepth([hub, eyeL, eyeR, tof, cam]) + 22,
    svg:
      svgLine(hub.x, hub.y, eyeL.x, eyeL.y, {
        dash: DASH_CENTRE,
        stroke: sensorStroke,
        sw: sensorSw,
      }) +
      svgLine(hub.x, hub.y, eyeR.x, eyeR.y, {
        dash: DASH_CENTRE,
        stroke: sensorStroke,
        sw: sensorSw,
      }) +
      svgLine(hub.x, hub.y, tof.x, tof.y, {
        dash: DASH_CENTRE,
        stroke: sensorStroke,
        sw: sensorSw,
      }) +
      svgLine(hub.x, hub.y, cam.x, cam.y, {
        dash: DASH_CENTRE,
        stroke: sensorStroke,
        sw: sensorSw,
      }) +
      svgCircle(eyeL.x, eyeL.y, 6, {
        fill: SURFACE,
        stroke: sensorStroke,
        sw: SW_MED,
      }) +
      svgCircle(eyeR.x, eyeR.y, 6, {
        fill: SURFACE,
        stroke: sensorStroke,
        sw: SW_MED,
      }) +
      svgRect(tof.x - 4, tof.y - 4, 8, 8, {
        fill: flags.showSensors ? INK : SURFACE,
        stroke: sensorStroke,
        sw: SW_THIN,
      }) +
      svgCircle(cam.x, cam.y, 3.5, {
        fill: SURFACE,
        stroke: sensorStroke,
        sw: SW_MED,
      }) +
      svgRect(imu.x - 4, imu.y - 4, 8, 8, {
        fill: SURFACE,
        stroke: sensorStroke,
        sw: SW_THIN,
      }) +
      (flags.showSensors
        ? svgLine(tof.x, tof.y, VP_X0 + VP_W - 116, VP_Y0 + 52, {
            dash: DASH_FINE,
            stroke: RULE_STRONG,
            sw: SW_HAIR,
          }) +
          svgText(VP_X0 + VP_W - 14, VP_Y0 + 55, "2x EYES · dToF + 5MP", {
            anchor: "end",
            fill: INK,
            size: 9,
            weight: 700,
          })
        : ""),
  });

  return result;
};

interface ShellStyle {
  readonly stroke: string;
  readonly dash: string | undefined;
  readonly sw: number;
  readonly fill: string;
}

const resolveShellStyle = (flags: RenderFlags): ShellStyle => {
  if (flags.shellSolid) {
    return {
      dash: undefined,
      fill: SURFACE,
      stroke: INK,
      sw: SW_OUTLINE,
    };
  }

  if (flags.xrayPct >= 75) {
    return {
      dash: DASH_FINE,
      fill: "none",
      stroke: RULE_STRONG,
      sw: SW_HAIR,
    };
  }

  return {
    dash: DASH_HIDDEN,
    fill: "none",
    stroke: INK,
    sw: SW_THIN,
  };
};

const renderCarapaceShell = (proj: Projector, flags: RenderFlags): DrawItem => {
  const shellRing: readonly (readonly [number, number])[] = [
    [82, -46],
    [82, 46],
    [40, 78],
    [-48, 78],
    [-86, 48],
    [-86, -48],
    [-48, -78],
    [40, -78],
  ];

  const shellTop = shellRing.map(([x, y]) => proj({ x, y, z: 42 }));
  const shellBot = shellRing.map(([x, y]) => proj({ x, y, z: -12 }));
  const style = resolveShellStyle(flags);

  const shellRibs = shellTop
    .map((pt, idx) => {
      const bot = shellBot[idx];

      return bot === undefined
        ? ""
        : svgLine(pt.x, pt.y, bot.x, bot.y, {
            dash: style.dash,
            stroke: style.stroke,
            sw: SW_HAIR,
          });
    })
    .join("");

  return {
    depth: flags.shellSolid ? 45 : meanDepth(shellTop) - 2,
    svg:
      svgPath(polyPath(shellBot), {
        dash: style.dash,
        fill: style.fill,
        stroke: style.stroke,
        sw: style.sw,
      }) +
      shellRibs +
      svgPath(polyPath(shellTop), {
        dash: style.dash,
        fill: style.fill,
        stroke: style.stroke,
        sw: style.sw,
      }),
  };
};

const renderLimbJoints = (
  pJoints: readonly ProjectedPoint[],
  highlightBus: boolean,
  linkStroke: string
): string =>
  pJoints
    .map(
      (pj) =>
        svgCircle(pj.x, pj.y, 4.8, {
          fill: SURFACE,
          stroke: highlightBus ? INK : linkStroke,
          sw: SW_MED,
        }) +
        svgCircle(pj.x, pj.y, 1.8, {
          fill: highlightBus ? INK : RULE_STRONG,
        })
    )
    .join("");

const renderLimbFinger = (
  limb: JumperLimbChain,
  proj: Projector,
  highlightBus: boolean,
  linkStroke: string
): string => {
  if (limb.fingerBase === undefined || limb.fingerTip === undefined) {
    return "";
  }

  const j3 = limb.joints.at(-1);
  const pJ3 = j3 === undefined ? undefined : proj(j3);
  const pFb = proj(limb.fingerBase);
  const pFt = proj(limb.fingerTip);

  return (
    (pJ3 === undefined
      ? ""
      : svgLine(pJ3.x, pJ3.y, pFb.x, pFb.y, {
          stroke: linkStroke,
          sw: SW_MED,
        })) +
    svgLine(pFb.x, pFb.y, pFt.x, pFt.y, {
      stroke: linkStroke,
      sw: SW_MED,
    }) +
    svgCircle(pFb.x, pFb.y, 4, {
      fill: SURFACE,
      stroke: highlightBus ? INK : linkStroke,
      sw: SW_MED,
    })
  );
};

const renderLimbWithHarness = (
  limb: JumperLimbChain,
  proj: Projector,
  flags: RenderFlags
): DrawItem => {
  const pJoints = limb.joints.map(proj);
  const pTip = proj(limb.tip);
  const pTap = proj(limb.busTap);
  const allPts = [...pJoints, pTip];
  const limbParts: string[] = [];

  if (limb.kind === "leg") {
    const footGround = proj({ x: limb.tip.x, y: limb.tip.y, z: GROUND_Z });

    limbParts.push(
      svgLine(pTip.x, pTip.y, footGround.x, footGround.y, {
        dash: DASH_FINE,
        stroke: RULE,
        sw: SW_HAIR,
      }),
      svgCircle(footGround.x, footGround.y, 3, {
        fill: "none",
        stroke: RULE_STRONG,
        sw: SW_HAIR,
      })
    );
  }

  const mutedLinks = flags.showInternals && flags.xrayPct >= 60;
  const linkStroke = mutedLinks ? RULE_STRONG : INK;
  const linkWidth = mutedLinks ? SW_MED : SW_OUTLINE;
  const highlightBus = flags.showBus && flags.showInternals;

  limbParts.push(
    svgPath(polylinePath(allPts), {
      fill: "none",
      stroke: linkStroke,
      sw: linkWidth,
    }),
    renderLimbFinger(limb, proj, highlightBus, linkStroke)
  );

  if (flags.showInternals && (flags.showBus || flags.showPower)) {
    const powerOnly = flags.showPower && !flags.showBus;

    limbParts.push(
      svgPath(polylinePath([pTap, ...pJoints]), {
        dash: powerOnly ? undefined : DASH_HIDDEN,
        fill: "none",
        stroke: INK,
        sw: powerOnly ? SW_HEAVY : SW_OUTLINE,
      })
    );
  }

  const labelLeft = pTip.x < VP_CX;

  const labelX = clamp(
    pTip.x + (labelLeft ? -8 : 8),
    VP_X0 + 46,
    VP_X0 + VP_W - 46
  );

  const labelY = clamp(pTip.y + 3, VP_Y0 + 40, VP_Y0 + VP_H - 26);

  limbParts.push(
    renderLimbJoints(pJoints, highlightBus, linkStroke),
    svgCircle(pTip.x, pTip.y, limb.kind === "claw" ? 3.2 : 4, {
      fill: INK,
      stroke: SURFACE,
      sw: SW_HAIR,
    }),
    svgText(labelX, labelY, `${limb.id} (${limb.dof})`, {
      anchor: labelLeft ? "end" : "start",
      fill: INK,
      size: 9,
      weight: 700,
    })
  );

  return { depth: meanDepth(allPts), svg: limbParts.join("") };
};

const renderHarnessPanel = (flags: RenderFlags): string => {
  const px = 618;
  const pw = 240;

  const rows: readonly (readonly [string, string, boolean])[] = [
    ["LF CLAW BUS", "5 SERVOS · J0..J4", flags.showBus],
    ["RF CLAW BUS", "5 SERVOS · J0..J4", flags.showBus],
    ["LM LEG BUS", "3 SERVOS · J0..J2", flags.showBus],
    ["RM LEG BUS", "3 SERVOS · J0..J2", flags.showBus],
    ["LR LEG BUS", "3 SERVOS · J0..J2", flags.showBus],
    ["RR LEG BUS", "3 SERVOS · J0..J2", flags.showBus],
    ["25.2V POWER", "3Ah PACK · PD 140W", flags.showPower],
    ["SENSOR BUS", "dToF + 5MP + IMU", flags.showSensors],
  ];

  const rowSvg = rows
    .map(([name, spec, active], idx) => {
      const ry = 104 + idx * 31;

      return (
        svgRect(px + 12, ry, pw - 24, 24, {
          fill: active ? SURFACE : "none",
          stroke: active ? INK : RULE,
          sw: active ? SW_MED : SW_HAIR,
        }) +
        svgRect(px + 12, ry, 5, 24, {
          fill: active ? INK : RULE,
        }) +
        svgText(px + 24, ry + 15, name, {
          anchor: "start",
          fill: active ? INK : MUTED,
          size: 9,
          weight: 700,
        }) +
        svgText(px + pw - 20, ry + 15, spec, {
          anchor: "end",
          fill: active ? INK : MUTED,
          size: 9,
          weight: 400,
        })
      );
    })
    .join("");

  return (
    svgRect(px, VP_Y0, pw, VP_H, {
      fill: SURFACE,
      stroke: INK,
      sw: SW_MED,
    }) +
    svgRect(px + 12, VP_Y0 + 10, pw - 24, 18, { fill: INK }) +
    svgText(px + pw / 2, VP_Y0 + 22, "HARNESS & BUS TOPOLOGY (22 DOF)", {
      anchor: "middle",
      fill: SURFACE,
      size: 9,
      weight: 700,
    }) +
    rowSvg +
    svgText(px + pw / 2, VP_Y0 + VP_H - 22, "MAX DAISY-CHAIN: 5 HOPS / CLAW", {
      anchor: "middle",
      fill: INK,
      size: 9,
      weight: 700,
    }) +
    svgText(px + pw / 2, VP_Y0 + VP_H - 9, "3 HOPS / LEG · ±2 N·m BUS SERVOS", {
      anchor: "middle",
      fill: MUTED,
      size: 9,
      weight: 400,
    })
  );
};

const GAIT_LABELS = [
  "Tripod walk",
  "Crab sidestep",
  "Claw grasp",
  "Crouch inspect",
] as const;

const LAYER_LABELS = [
  "All · 6 buses + power + sensors",
  "Servo bus · 22 tactile servos",
  "25.2V power · PD3.1 backbone",
  "Sensors · dToF + 5MP + IMU + eyes",
] as const;

const describeXrayMode = (xrayPct: number): string => {
  if (xrayPct < 25) {
    return "opaque shell";
  }

  if (xrayPct < 75) {
    return "cutaway";
  }

  return "full X-ray";
};

const renderJumperXray = (
  params: Readonly<Record<string, number>>
): BlueprintFrame => {
  const s = solveJumperXray(params);
  const yawRad = degToRad(s.yawDeg);
  const pitchRad = degToRad(s.pitchDeg);
  const proj: Projector = (p) => projectPoint(p, yawRad, pitchRad);

  const flags: RenderFlags = {
    shellSolid: s.xrayPct < 25,
    showBus: s.harnessLayer === 0 || s.harnessLayer === 1,
    showInternals: s.xrayPct >= 20,
    showPower: s.harnessLayer === 0 || s.harnessLayer === 2,
    showSensors: s.harnessLayer === 0 || s.harnessLayer === 3,
    xrayPct: s.xrayPct,
  };

  const items: DrawItem[] = [
    renderGroundReticle(proj),
    ...renderInternalModules(proj, flags),
    renderCarapaceShell(proj, flags),
    ...s.limbs.map((limb) => renderLimbWithHarness(limb, proj, flags)),
  ];

  items.sort((a, b) => a.depth - b.depth);

  const svgInner = [
    defsBlock(IDS),
    svgRect(VP_X0, VP_Y0, VP_W, VP_H, {
      fill: SURFACE,
      stroke: INK,
      sw: SW_MED,
    }),
    svgRect(VP_X0 + 10, VP_Y0 + 10, 178, 18, { fill: INK }),
    svgText(VP_X0 + 99, VP_Y0 + 22, "3D X-RAY ORBIT VIEW", {
      anchor: "middle",
      fill: SURFACE,
      size: 9.5,
      weight: 700,
    }),
    svgText(
      VP_X0 + VP_W - 12,
      VP_Y0 + 22,
      `DRAG TO ORBIT · YAW ${num(s.yawDeg, 0)}° · PITCH ${num(s.pitchDeg, 0)}°`,
      { anchor: "end", fill: MUTED, size: 9, weight: 700 }
    ),
    ...items.map((item) => item.svg),
    svgText(
      VP_X0 + 12,
      VP_Y0 + VP_H - 10,
      "KINEMATICS: JUMPER.XML (APACHE-2.0) · HARNESS: CONCEPTUAL 6-BRANCH BUS MODEL",
      { anchor: "start", fill: MUTED, size: 9, weight: 400 }
    ),
    renderHarnessPanel(flags),
  ].join("");

  const gaitLabel = GAIT_LABELS[s.gaitMode] ?? GAIT_LABELS[0];
  const layerLabel = LAYER_LABELS[s.harnessLayer] ?? LAYER_LABELS[0];
  const xrayMode = describeXrayMode(s.xrayPct);

  const readouts: readonly BlueprintReadout[] = [
    {
      id: "dof",
      label: "Active DoF",
      value: "22 (2×5 claw + 4×3 leg)",
    },
    {
      id: "xray",
      label: "Shell X-ray",
      value: `${num(s.xrayPct, 0)}% (${xrayMode})`,
    },
    {
      id: "layer",
      label: "Wiring layer",
      value: layerLabel,
    },
    {
      id: "pose",
      label: "Gait / pose",
      value: `${gaitLabel} · ${num(s.phaseDeg, 0)}°`,
    },
    {
      id: "span",
      label: "Live footprint",
      value: `${num(s.spanXMm, 0)} × ${num(s.spanYMm, 0)} mm`,
    },
  ];

  return {
    readouts,
    statusBanner: {
      text: `X-ray at ${num(s.xrayPct, 0)}% · ${layerLabel} · ${gaitLabel}`,
      tone: "ok",
    },
    svgInner,
  };
};

export const jumperXraySim: BlueprintSimDefinition = {
  autoPlay: true,
  controls: [
    {
      id: "xrayPct",
      label: "Shell X-ray",
      max: 100,
      min: 0,
      step: 5,
      type: "range",
      unit: "%",
    },
    {
      id: "yawDeg",
      label: "Orbit yaw",
      max: 180,
      min: -180,
      step: 5,
      type: "range",
      unit: "°",
    },
    {
      id: "pitchDeg",
      label: "Orbit pitch",
      max: 78,
      min: 12,
      step: 3,
      type: "range",
      unit: "°",
    },
    {
      id: "harnessLayer",
      label: "Wiring layer",
      options: [
        { label: "All", value: 0 },
        { label: "Servo bus (22)", value: 1 },
        { label: "25.2V power", value: 2 },
        { label: "Sensors + eyes", value: 3 },
      ],
      type: "toggle",
    },
    {
      id: "gaitMode",
      label: "Pose / gait",
      options: [
        { label: "Tripod walk", value: 0 },
        { label: "Crab sidestep", value: 1 },
        { label: "Claw grasp", value: 2 },
        { label: "Crouch", value: 3 },
      ],
      type: "toggle",
    },
  ],
  defaultParams: {
    gaitMode: 0,
    harnessLayer: 0,
    phaseDeg: 24,
    pitchDeg: 38,
    xrayPct: 85,
    yawDeg: -26,
  },
  hasPlayLoop: true,
  header: {
    figCode: "SIM 05",
    rightTag: "DRAG TO ORBIT · 22 BUS SERVOS · 6 LIMBS",
    title: "JUMPER 22-DOF · 3D X-RAY WIRING & KINEMATICS VIEWER",
  },
  kind: "jumper-xray",
  layout: "single",
  onPointerDrag: (x, y, params) => {
    const nx = clamp((x - VP_X0) / VP_W, 0, 1);
    const ny = clamp((y - VP_Y0) / VP_H, 0, 1);

    return {
      ...params,
      pitchDeg: Math.round(12 + ny * 66),
      yawDeg: Math.round(-180 + nx * 360),
    };
  },
  render: renderJumperXray,
  step: (params, dtSeconds) => ({
    ...params,
    phaseDeg: (finiteOr(params.phaseDeg, 0) + dtSeconds * 72) % 360,
  }),
  viewBox: VIEW_BOX,
};
