import {
  ACCENT,
  annularArcPath,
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
  RULE_STRONG,
  signedNum,
  SURFACE,
  svgCircle,
  svgLine,
  svgPath,
  svgPivot,
  svgRect,
  svgText,
  SW_HAIR,
  SW_MED,
  SW_OUTLINE,
  SW_THIN,
} from "./svg-helpers.js";
import type { DefIds } from "./svg-helpers.js";
import type {
  BlueprintFrame,
  BlueprintPanel,
  BlueprintReadout,
  BlueprintSimDefinition,
} from "./types.js";

const PANEL_W = 432;

const PANEL_H = 304;

const PANEL_VB = `0 0 ${PANEL_W} ${PANEL_H}`;

const QUAD_W = 880;

const QUAD_H = 664;

const QUAD_VB = `0 0 ${QUAD_W} ${QUAD_H}`;

const R_EYE = 15;

const R_IRIS = 7;

const R_PUPIL = 3.1;

const R_LID_IN = 15.8;

const R_LID_OUT = 17.4;

const YAW_MAX_DEG = 35;

const PITCH_MAX_DEG = 20;

const UPPER_OPEN_FRONT = 32;

const UPPER_OPEN_REAR = 108;

const LOWER_OPEN_FRONT = -30;

const LOWER_OPEN_REAR = -102;

const BLINK_MEET_DEG = -6;

const BLINK_DURATION_S = 0.34;

const SERVO_Z = -48;

const HORN_R = 9;

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const UPPER_LID_SERVO: Vec3 = { x: -20.7, y: 8.5, z: SERVO_Z + 4.5 };

const LOWER_LID_SERVO: Vec3 = { x: -6.9, y: -13.5, z: SERVO_Z + 4.5 };

const PITCH_SERVO: Vec3 = { x: 6.9, y: 8.5, z: SERVO_Z + 4.5 };

const YAW_SERVO: Vec3 = { x: 20.7, y: 4.5, z: SERVO_Z + 4.5 };

const PITCH_LUG_LOCAL: Vec3 = { x: 4, y: 11.4, z: -11.4 };

const YAW_LUG_LOCAL: Vec3 = { x: 10.6, y: 2.5, z: -11.4 };

const LID_LUG_X = -11.8;

const LID_LUG_R = Math.sqrt(R_LID_OUT * R_LID_OUT - LID_LUG_X * LID_LUG_X);

const SHADE_VARS = [
  "var(--bp-s0, #fbfcfe)",
  "var(--bp-s1, #eceff5)",
  "var(--bp-s2, #d8dde8)",
  "var(--bp-s3, #bec5d4)",
  "var(--bp-s4, #9ca5b8)",
  "var(--bp-s5, #737d94)",
] as const;

const LID_SHADE_VARS = [
  "var(--bp-l0, #eef1f7)",
  "var(--bp-l1, #dce1ec)",
  "var(--bp-l2, #c4cbd9)",
  "var(--bp-l3, #a5aec2)",
  "var(--bp-l4, #848ea6)",
  "var(--bp-l5, #5e677d)",
] as const;

const IDS_TOP = defIdsFor("eqt");

const IDS_REAR = defIdsFor("eqb");

const IDS_RIGHT = defIdsFor("eqr");

const IDS_ISO = defIdsFor("eqi");

const IDS_QUAD = defIdsFor("eqq");

export interface Eyeball3DState {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly blinkFrac: number;
  readonly upperFrontDeg: number;
  readonly upperRearDeg: number;
  readonly lowerFrontDeg: number;
  readonly lowerRearDeg: number;
  readonly gazeDir: Vec3;
  readonly upperLidLug: Vec3;
  readonly lowerLidLug: Vec3;
  readonly pitchLug: Vec3;
  readonly yawLug: Vec3;
  readonly upperLidHornTip: Vec3;
  readonly lowerLidHornTip: Vec3;
  readonly pitchHornTip: Vec3;
  readonly yawHornTip: Vec3;
  readonly pitchHornDeg: number;
  readonly yawHornDeg: number;
}

const sub3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});

const scale3 = (a: Vec3, s: number): Vec3 => ({
  x: a.x * s,
  y: a.y * s,
  z: a.z * s,
});

const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

const norm3 = (a: Vec3): Vec3 => {
  const len = Math.hypot(a.x, a.y, a.z);

  if (len < 1e-8) {
    return { x: 0, y: 0, z: 1 };
  }

  return { x: a.x / len, y: a.y / len, z: a.z / len };
};

const rotX = (p: Vec3, pitchDeg: number): Vec3 => {
  const r = degToRad(pitchDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);

  return {
    x: p.x,
    y: p.y * c + p.z * s,
    z: -p.y * s + p.z * c,
  };
};

const rotY = (p: Vec3, yawDeg: number): Vec3 => {
  const r = degToRad(yawDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);

  return {
    x: p.x * c + p.z * s,
    y: p.y,
    z: -p.x * s + p.z * c,
  };
};

const eyeToWorld = (p: Vec3, yawDeg: number, pitchDeg: number): Vec3 =>
  rotY(rotX(p, pitchDeg), yawDeg);

const blinkProfile = (elapsedS: number): number => {
  if (elapsedS < 0 || elapsedS >= BLINK_DURATION_S) {
    return 0;
  }

  const t = clamp(elapsedS / BLINK_DURATION_S, 0, 1);

  if (t <= 0.32) {
    const u = t / 0.32;

    return 1 - (1 - u) * (1 - u);
  }

  if (t <= 0.44) {
    return 1;
  }

  const u = (t - 0.44) / 0.56;

  return 1 - u * u * (3 - 2 * u);
};

const SACCADE_TARGETS: readonly (readonly [number, number, number, boolean])[] =
  [
    [18, 6, 1.35, false],
    [-24, 9, 1.55, true],
    [-12, -10, 1.15, false],
    [26, -7, 1.6, true],
    [4, 13, 1.1, false],
    [-28, -4, 1.45, false],
    [0, 0, 1.25, true],
    [21, 11, 1.3, false],
    [-16, 2, 1.2, false],
    [11, -13, 1.4, true],
  ];

export const solveEyeballQuad = (
  yawDegIn: number,
  pitchDegIn: number,
  blinkFracIn: number
): Eyeball3DState => {
  const yawDeg = clamp(yawDegIn, -YAW_MAX_DEG, YAW_MAX_DEG);
  const pitchDeg = clamp(pitchDegIn, -PITCH_MAX_DEG, PITCH_MAX_DEG);
  const blinkFrac = clamp(blinkFracIn, 0, 1);

  const upperCoupled = 0.75 * pitchDeg;
  const lowerCoupled = 0.25 * pitchDeg;

  const upperOpenFront = UPPER_OPEN_FRONT + upperCoupled;

  const upperFrontDeg =
    upperOpenFront + (BLINK_MEET_DEG - upperOpenFront) * blinkFrac;

  const upperRearDeg =
    UPPER_OPEN_REAR + upperCoupled - (upperOpenFront - upperFrontDeg) * 0.65;

  const lowerOpenFront = LOWER_OPEN_FRONT + lowerCoupled;

  const lowerFrontDeg =
    lowerOpenFront + (BLINK_MEET_DEG - 2 - lowerOpenFront) * blinkFrac;

  const lowerRearDeg =
    LOWER_OPEN_REAR + lowerCoupled + (lowerFrontDeg - lowerOpenFront) * 0.55;

  const gazeDir = eyeToWorld({ x: 0, y: 0, z: 1 }, yawDeg, pitchDeg);
  const pitchLug = eyeToWorld(PITCH_LUG_LOCAL, yawDeg, pitchDeg);
  const yawLug = eyeToWorld(YAW_LUG_LOCAL, yawDeg, pitchDeg);

  const upLugElev = upperRearDeg - 6;

  const upperLidLug: Vec3 = {
    x: LID_LUG_X,
    y: LID_LUG_R * Math.sin(degToRad(upLugElev)),
    z: LID_LUG_R * Math.cos(degToRad(upLugElev)),
  };

  const loLugElev = lowerRearDeg + 8;

  const lowerLidLug: Vec3 = {
    x: LID_LUG_X,
    y: LID_LUG_R * Math.sin(degToRad(loLugElev)),
    z: LID_LUG_R * Math.cos(degToRad(loLugElev)),
  };

  const upDelta = UPPER_OPEN_FRONT - upperFrontDeg;
  const upHornRad = degToRad(clamp(-18 + upDelta * 1.15, -45, 52));

  const upperLidHornTip: Vec3 = {
    x: UPPER_LID_SERVO.x + 3.8,
    y: UPPER_LID_SERVO.y + HORN_R * Math.cos(upHornRad),
    z: UPPER_LID_SERVO.z + HORN_R * Math.sin(upHornRad),
  };

  const loDelta = lowerFrontDeg - LOWER_OPEN_FRONT;
  const loHornRad = degToRad(clamp(-12 + loDelta * 1.35, -40, 48));

  const lowerLidHornTip: Vec3 = {
    x: LOWER_LID_SERVO.x - 2,
    y: LOWER_LID_SERVO.y - HORN_R * Math.cos(loHornRad),
    z: LOWER_LID_SERVO.z + HORN_R * Math.sin(loHornRad),
  };

  const pitchHornDeg = clamp(pitchDeg * 1.45, -38, 38);
  const pitchRad = degToRad(pitchHornDeg);

  const pitchHornTip: Vec3 = {
    x: PITCH_SERVO.x - 2,
    y: PITCH_SERVO.y + HORN_R * Math.cos(pitchRad),
    z: PITCH_SERVO.z + HORN_R * Math.sin(pitchRad),
  };

  const yawHornDeg = clamp(-yawDeg * 1.15, -42, 42);
  const yawRad = degToRad(yawHornDeg);

  const yawHornTip: Vec3 = {
    x: YAW_SERVO.x - HORN_R * Math.cos(yawRad) * 0.72,
    y: YAW_SERVO.y + 3.5,
    z: YAW_SERVO.z + HORN_R * Math.sin(yawRad),
  };

  return {
    yawDeg,
    pitchDeg,
    blinkFrac,
    upperFrontDeg,
    upperRearDeg,
    lowerFrontDeg,
    lowerRearDeg,
    gazeDir,
    upperLidLug,
    lowerLidLug,
    pitchLug,
    yawLug,
    upperLidHornTip,
    lowerLidHornTip,
    pitchHornTip,
    yawHornTip,
    pitchHornDeg,
    yawHornDeg,
  };
};

const panelChrome = (
  ids: DefIds,
  tag: string,
  subTag: string,
  axisH: string,
  axisV: string,
  cornerNote: string
): string => {
  const parts: string[] = [
    svgRect(0, 0, PANEL_W, PANEL_H, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgRect(8, 8, PANEL_W - 16, PANEL_H - 16, {
      sw: 0,
      fill: `url(#${ids.grid})`,
      stroke: "none",
    }),
    svgRect(8, 8, PANEL_W - 16, PANEL_H - 16, {
      sw: SW_MED,
      fill: "none",
      stroke: INK,
    }),
  ];

  const tagW = Math.max(82, Math.ceil(tag.length * 6.5 + 14));

  parts.push(
    svgRect(8, 8, tagW, 18, { sw: 0, fill: INK, stroke: "none" }),
    svgText(15, 20.3, tag, {
      size: 9.2,
      weight: 700,
      fill: SURFACE,
      letterSpacing: 0.45,
    }),
    svgText(tagW + 14, 20.2, subTag, {
      size: 9,
      weight: 700,
      fill: MUTED,
    })
  );

  if (cornerNote.length > 0) {
    const nw = Math.ceil(cornerNote.length * 5.8 + 10);

    parts.push(
      svgRect(PANEL_W - 12 - nw, 10, nw, 14, {
        sw: 0,
        fill: SURFACE,
        stroke: "none",
      }),
      svgText(PANEL_W - 15, 20.2, cornerNote, {
        size: 9,
        weight: 700,
        anchor: "end",
        fill: INK,
      })
    );
  }

  const tx = 22;
  const ty = PANEL_H - 19;

  parts.push(
    svgLine(tx, ty, tx + 22, ty, {
      sw: SW_THIN,
      stroke: RULE_STRONG,
      markerEnd: ids.arrowMuted,
    }),
    svgLine(tx, ty, tx, ty - 22, {
      sw: SW_THIN,
      stroke: RULE_STRONG,
      markerEnd: ids.arrowMuted,
    }),
    svgText(tx + 25, ty + 3, axisH, { size: 9, weight: 700, fill: MUTED }),
    svgText(tx - 3, ty - 25, axisV, { size: 9, weight: 700, fill: MUTED })
  );

  return parts.join("\n");
};

const renderTopPanel = (sol: Eyeball3DState, ids: DefIds): string => {
  const parts: string[] = [
    panelChrome(
      ids,
      "TOP · PLAN",
      "4× MG90S BANK",
      "+X",
      "+Z FRONT",
      `YAW ${signedNum(sol.yawDeg, 1)}°`
    ),
  ];

  const cx = 216;
  const cy = 104;
  const sc = 3.05;
  const toTop = (p: Vec3) => ({ x: cx + p.x * sc, y: cy - p.z * sc });

  parts.push(
    svgLine(48, cy, 384, cy, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(cx, 34, cx, 284, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    })
  );

  const servoY = cy - (SERVO_Z + 11) * sc;
  const servoH = 22 * sc * 0.72;
  const servoW = 11.8 * sc;

  parts.push(
    svgRect(cx - 32 * sc, servoY + 14, 64 * sc, 9, {
      sw: SW_THIN,
      fill: `url(#${ids.hatch45})`,
      stroke: INK,
    })
  );

  const bank: readonly {
    readonly pos: Vec3;
    readonly tip: Vec3;
    readonly lug: Vec3;
    readonly label: string;
    readonly isLid: boolean;
  }[] = [
    {
      pos: UPPER_LID_SERVO,
      tip: sol.upperLidHornTip,
      lug: sol.upperLidLug,
      label: "UP",
      isLid: true,
    },
    {
      pos: LOWER_LID_SERVO,
      tip: sol.lowerLidHornTip,
      lug: sol.lowerLidLug,
      label: "LO",
      isLid: true,
    },
    {
      pos: PITCH_SERVO,
      tip: sol.pitchHornTip,
      lug: sol.pitchLug,
      label: "PI",
      isLid: false,
    },
    {
      pos: YAW_SERVO,
      tip: sol.yawHornTip,
      lug: sol.yawLug,
      label: "YW",
      isLid: false,
    },
  ];

  for (const s of bank) {
    const sp = toTop(s.pos);

    parts.push(
      svgRect(sp.x - servoW / 2, servoY, servoW, servoH, {
        sw: SW_MED,
        fill: SURFACE,
        stroke: INK,
        dash: s.label === "LO" ? DASH_HIDDEN : undefined,
      }),
      svgText(sp.x, servoY + servoH + 12, s.label, {
        size: 9,
        weight: 700,
        anchor: "middle",
        fill: s.isLid ? ACCENT : INK,
      })
    );
  }

  for (const s of bank) {
    const sp = toTop(s.pos);
    const tp = toTop(s.tip);
    const lp = toTop(s.lug);

    parts.push(
      svgLine(sp.x, sp.y, tp.x, tp.y, { sw: 2.8, stroke: INK }),
      svgLine(tp.x, tp.y, lp.x, lp.y, {
        sw: s.label === "LO" ? 1.5 : 2,
        stroke: s.isLid ? ACCENT : INK,
        dash: s.label === "LO" ? DASH_FINE : undefined,
      }),
      svgPivot(sp.x, sp.y, 2.8),
      svgPivot(tp.x, tp.y, 2.5, { accent: s.isLid })
    );
  }

  const lidROut = R_LID_OUT * sc;
  const lidRIn = R_LID_IN * sc;

  parts.push(
    svgPath(annularArcPath(cx, cy, lidRIn, lidROut, 165, 195), {
      sw: SW_MED,
      fill: `url(#${ids.hatch45})`,
      stroke: INK,
    }),
    svgPath(annularArcPath(cx, cy, lidRIn, lidROut, -15, 15), {
      sw: SW_MED,
      fill: `url(#${ids.hatch45})`,
      stroke: INK,
    })
  );

  const rEyePx = R_EYE * sc;

  parts.push(
    svgCircle(cx, cy, rEyePx, { sw: SW_OUTLINE, fill: SURFACE, stroke: INK })
  );

  const yawRad = degToRad(sol.yawDeg);
  const irisHalfRad = Math.asin(R_IRIS / R_EYE);
  const pupilHalfRad = Math.asin(R_PUPIL / R_EYE);

  const ptOnBall = (angRad: number, rScale = 1) => ({
    x: cx + rEyePx * rScale * Math.sin(angRad),
    y: cy - rEyePx * rScale * Math.cos(angRad),
  });

  const iL = ptOnBall(yawRad - irisHalfRad);
  const iR = ptOnBall(yawRad + irisHalfRad);
  const iMid = ptOnBall(yawRad, 0.87);

  parts.push(
    svgPath(
      `M${num(iL.x)},${num(iL.y)} A${num(rEyePx)},${num(rEyePx)} 0 0 1 ${num(iR.x)},${num(iR.y)} Q${num(iMid.x)},${num(iMid.y)} ${num(iL.x)},${num(iL.y)} Z`,
      { sw: SW_MED, fill: `url(#${ids.xhatch})`, stroke: INK }
    )
  );

  const pL = ptOnBall(yawRad - pupilHalfRad);
  const pR = ptOnBall(yawRad + pupilHalfRad);
  const pMid = ptOnBall(yawRad, 0.93);

  parts.push(
    svgPath(
      `M${num(pL.x)},${num(pL.y)} A${num(rEyePx)},${num(rEyePx)} 0 0 1 ${num(pR.x)},${num(pR.y)} Q${num(pMid.x)},${num(pMid.y)} ${num(pL.x)},${num(pL.y)} Z`,
      { sw: SW_THIN, fill: INK, stroke: INK }
    )
  );

  if (sol.blinkFrac > 0.04) {
    const lidFrontZ =
      R_LID_OUT * Math.cos(degToRad(clamp(sol.upperFrontDeg, 0, 88)));

    const lyLip = cy - lidFrontZ * sc;

    parts.push(
      svgPath(
        `M${num(cx - rEyePx * 0.96)},${num(cy - 2)} Q${num(cx)},${num(lyLip - 7)} ${num(cx + rEyePx * 0.96)},${num(cy - 2)}`,
        { sw: SW_MED, stroke: ACCENT, dash: DASH_FINE }
      )
    );
  }

  const rayStart = ptOnBall(yawRad, 1);
  const rayEnd = ptOnBall(yawRad, 1.44);

  parts.push(
    svgLine(rayStart.x, rayStart.y, rayEnd.x, rayEnd.y, {
      sw: SW_MED,
      stroke: ACCENT,
      dash: DASH_FINE,
      markerEnd: ids.arrowAccent,
    })
  );

  for (const s of bank) {
    const lp = toTop(s.lug);
    parts.push(svgPivot(lp.x, lp.y, 3, { accent: s.isLid }));
  }

  parts.push(
    svgPivot(cx, cy, 3.8),
    svgText(118, 178, "LID RODS (2×)", {
      size: 9,
      weight: 700,
      anchor: "end",
      fill: ACCENT,
    }),
    svgText(314, 178, "GAZE RODS (2×)", {
      size: 9,
      weight: 700,
      anchor: "start",
      fill: INK,
    })
  );

  return parts.join("\n");
};

const renderRearPanel = (sol: Eyeball3DState, ids: DefIds): string => {
  const parts: string[] = [
    panelChrome(
      ids,
      "REAR · BACK",
      "4 PUSHROD LUGS",
      "+X",
      "+Y UP",
      `BLINK ${Math.round(sol.blinkFrac * 100)}%`
    ),
  ];

  const cx = 216;
  const cy = 154;
  const sc = 4.35;
  const toRear = (p: Vec3) => ({ x: cx + p.x * sc, y: cy - p.y * sc });

  parts.push(
    svgLine(50, cy, 382, cy, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(cx, 36, cx, 272, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    })
  );

  const rLidIn = R_LID_IN * sc;
  const rLidOut = R_LID_OUT * sc;

  parts.push(
    svgPath(annularArcPath(cx, cy, rLidIn, rLidOut, 12, 168), {
      sw: SW_MED,
      fill: `url(#${ids.hatch45})`,
      stroke: INK,
    }),
    svgPath(annularArcPath(cx, cy, rLidIn, rLidOut, 192, 348), {
      sw: SW_MED,
      fill: `url(#${ids.hatch135})`,
      stroke: INK,
    }),
    svgRect(cx - rLidOut - 9, cy - 6, 9, 12, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: INK,
    }),
    svgRect(cx + rLidOut, cy - 6, 9, 12, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: INK,
    }),
    svgCircle(cx, cy, R_EYE * sc, {
      sw: SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
    }),
    svgCircle(cx, cy, 22, {
      sw: SW_THIN,
      fill: "none",
      stroke: RULE_STRONG,
      dash: DASH_FINE,
    }),
    svgLine(cx - 22, cy, cx + 22, cy, { sw: SW_MED, stroke: INK }),
    svgLine(cx, cy - 22, cx, cy + 22, { sw: SW_MED, stroke: INK })
  );

  const rods: readonly {
    readonly tip: Vec3;
    readonly lug: Vec3;
    readonly isLid: boolean;
  }[] = [
    { tip: sol.upperLidHornTip, lug: sol.upperLidLug, isLid: true },
    { tip: sol.lowerLidHornTip, lug: sol.lowerLidLug, isLid: true },
    { tip: sol.pitchHornTip, lug: sol.pitchLug, isLid: false },
    { tip: sol.yawHornTip, lug: sol.yawLug, isLid: false },
  ];

  for (const r of rods) {
    const tp = toRear(r.tip);
    const lp = toRear(r.lug);

    parts.push(
      svgLine(tp.x, tp.y, lp.x, lp.y, {
        sw: 2,
        stroke: r.isLid ? ACCENT : INK,
      }),
      svgPivot(tp.x, tp.y, 2.5, { accent: r.isLid }),
      svgPivot(lp.x, lp.y, 4, { accent: r.isLid })
    );
  }

  parts.push(svgPivot(cx, cy, 3.8));

  const ul = toRear(sol.upperLidLug);
  const ll = toRear(sol.lowerLidLug);
  const pl = toRear(sol.pitchLug);
  const yl = toRear(sol.yawLug);

  parts.push(
    svgLine(ul.x - 4, ul.y - 3, 108, 66, { sw: SW_HAIR, stroke: ACCENT }),
    svgText(104, 69, "UP LID LUG", {
      size: 9,
      weight: 700,
      anchor: "end",
      fill: ACCENT,
    }),
    svgLine(ll.x - 4, ll.y + 3, 108, 236, { sw: SW_HAIR, stroke: ACCENT }),
    svgText(104, 239, "LO LID LUG", {
      size: 9,
      weight: 700,
      anchor: "end",
      fill: ACCENT,
    }),
    svgLine(pl.x + 4, pl.y - 3, 326, 66, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgText(330, 69, "PITCH LUG", {
      size: 9,
      weight: 700,
      anchor: "start",
      fill: INK,
    }),
    svgLine(yl.x + 4, yl.y + 3, 326, 224, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
    }),
    svgText(330, 227, "YAW LUG", {
      size: 9,
      weight: 700,
      anchor: "start",
      fill: INK,
    })
  );

  return parts.join("\n");
};

const renderRightPanel = (sol: Eyeball3DState, ids: DefIds): string => {
  const parts: string[] = [
    panelChrome(
      ids,
      "RIGHT · SECTION",
      "LID + PITCH RODS",
      "+Z FRONT",
      "+Y UP",
      `PITCH ${signedNum(sol.pitchDeg, 1)}°`
    ),
  ];

  const cx = 264;
  const cy = 152;
  const sc = 4;
  const toSide = (p: Vec3) => ({ x: cx + p.z * sc, y: cy - p.y * sc });

  parts.push(
    svgLine(34, cy, 398, cy, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(cx, 36, cx, 272, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    })
  );

  const upS = toSide(UPPER_LID_SERVO);
  const loS = toSide(LOWER_LID_SERVO);
  const piS = toSide(PITCH_SERVO);

  parts.push(
    svgRect(upS.x - 24, upS.y - 26, 48, 56, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: INK,
      dash: DASH_HIDDEN,
    }),
    svgRect(loS.x - 24, loS.y - 22, 48, 52, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: INK,
      dash: DASH_HIDDEN,
    }),
    svgText(upS.x, cy + 3, "4× MG90S", {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: MUTED,
    })
  );

  const piTip = toSide(sol.pitchHornTip);
  const piLug = toSide(sol.pitchLug);

  parts.push(
    svgLine(piS.x, piS.y, piTip.x, piTip.y, { sw: 3, stroke: INK }),
    svgLine(piTip.x, piTip.y, piLug.x, piLug.y, {
      sw: 1.9,
      stroke: INK,
      dash: DASH_FINE,
    }),
    svgPivot(piS.x, piS.y, 3.4),
    svgPivot(piTip.x, piTip.y, 2.8)
  );

  const upTip = toSide(sol.upperLidHornTip);
  const upLug = toSide(sol.upperLidLug);

  parts.push(
    svgLine(upS.x, upS.y, upTip.x, upTip.y, { sw: 3.4, stroke: INK }),
    svgLine(upTip.x, upTip.y, upLug.x, upLug.y, { sw: 2.3, stroke: ACCENT }),
    svgPivot(upTip.x, upTip.y, 3, { accent: true })
  );

  const loTip = toSide(sol.lowerLidHornTip);
  const loLug = toSide(sol.lowerLidLug);

  parts.push(
    svgLine(loS.x, loS.y, loTip.x, loTip.y, { sw: 3.4, stroke: INK }),
    svgLine(loTip.x, loTip.y, loLug.x, loLug.y, { sw: 2.3, stroke: ACCENT }),
    svgPivot(loS.x, loS.y, 3.4),
    svgPivot(loTip.x, loTip.y, 3, { accent: true })
  );

  const rEyePx = R_EYE * sc;

  parts.push(
    svgCircle(cx, cy, rEyePx, { sw: SW_OUTLINE, fill: SURFACE, stroke: INK }),
    svgCircle(cx, cy, (R_EYE - 1.8) * sc, {
      sw: SW_HAIR,
      fill: "none",
      stroke: RULE_STRONG,
      dash: DASH_FINE,
    })
  );

  const pitchRad = degToRad(sol.pitchDeg);
  const irisHalfRad = Math.asin(R_IRIS / R_EYE);
  const pupilHalfRad = Math.asin(R_PUPIL / R_EYE);

  const ptFront = (angRad: number, rScale = 1) => ({
    x: cx + rEyePx * rScale * Math.cos(angRad),
    y: cy - rEyePx * rScale * Math.sin(angRad),
  });

  const iTop = ptFront(pitchRad + irisHalfRad);
  const iBot = ptFront(pitchRad - irisHalfRad);
  const iBack = ptFront(pitchRad, 0.87);

  parts.push(
    svgPath(
      `M${num(iTop.x)},${num(iTop.y)} A${num(rEyePx)},${num(rEyePx)} 0 0 1 ${num(iBot.x)},${num(iBot.y)} Q${num(iBack.x)},${num(iBack.y)} ${num(iTop.x)},${num(iTop.y)} Z`,
      { sw: SW_MED, fill: `url(#${ids.xhatch})`, stroke: INK }
    )
  );

  const pTop = ptFront(pitchRad + pupilHalfRad);
  const pBot = ptFront(pitchRad - pupilHalfRad);
  const pBack = ptFront(pitchRad, 0.93);

  parts.push(
    svgPath(
      `M${num(pTop.x)},${num(pTop.y)} A${num(rEyePx)},${num(rEyePx)} 0 0 1 ${num(pBot.x)},${num(pBot.y)} Q${num(pBack.x)},${num(pBack.y)} ${num(pTop.x)},${num(pTop.y)} Z`,
      { sw: SW_THIN, fill: INK, stroke: INK }
    )
  );

  const rLidIn = R_LID_IN * sc;
  const rLidOut = R_LID_OUT * sc;

  parts.push(
    svgPath(
      annularArcPath(
        cx,
        cy,
        rLidIn,
        rLidOut,
        sol.upperFrontDeg,
        sol.upperRearDeg
      ),
      { sw: SW_OUTLINE, fill: `url(#${ids.hatch45})`, stroke: INK }
    ),
    svgPath(
      annularArcPath(
        cx,
        cy,
        rLidIn,
        rLidOut,
        sol.lowerRearDeg,
        sol.lowerFrontDeg
      ),
      { sw: SW_OUTLINE, fill: `url(#${ids.hatch135})`, stroke: INK }
    )
  );

  const rayStart = ptFront(pitchRad, 1);
  const rayEnd = ptFront(pitchRad, 1.46);

  parts.push(
    svgLine(rayStart.x, rayStart.y, rayEnd.x, rayEnd.y, {
      sw: SW_MED,
      stroke: ACCENT,
      dash: DASH_FINE,
      markerEnd: ids.arrowAccent,
    }),
    svgPivot(piLug.x, piLug.y, 3.2),
    svgPivot(upLug.x, upLug.y, 3.6, { accent: true }),
    svgPivot(loLug.x, loLug.y, 3.6, { accent: true }),
    svgPivot(cx, cy, 4.2),
    svgText(142, 68, "UPPER LID ROD", { size: 9, weight: 700, fill: ACCENT }),
    svgText(142, 246, "LOWER LID ROD", { size: 9, weight: 700, fill: ACCENT }),
    svgText(cx + 22, cy - 82, "UPPER LID", { size: 9, weight: 700, fill: INK }),
    svgText(cx + 22, cy + 88, "LOWER LID", { size: 9, weight: 700, fill: INK })
  );

  return parts.join("\n");
};

interface Face3D {
  readonly zDepth: number;
  readonly svg: string;
}

const ISO_CAM_YAW = 28;

const ISO_CAM_PITCH = 14;

const ISO_CAM_DIST = 285;

const ISO_FOCAL = 920;

const ISO_OX = 222;

const ISO_OY = 152;

const KEY_LIGHT = norm3({ x: -0.35, y: 0.68, z: 0.64 });

const toCamSpace = (p: Vec3): Vec3 => {
  const shifted: Vec3 = { x: p.x, y: p.y, z: p.z + 18 };

  return rotX(rotY(shifted, ISO_CAM_YAW), -ISO_CAM_PITCH);
};

const projectCam = (c: Vec3) => {
  const denom = Math.max(40, ISO_CAM_DIST - c.z);
  const k = ISO_FOCAL / denom;

  return {
    x: ISO_OX + c.x * k,
    y: ISO_OY - c.y * k,
    depth: c.z,
  };
};

const shadeFromNormal = (nWorld: Vec3, palette: readonly string[]): string => {
  const ndotl = dot3(norm3(nWorld), KEY_LIGHT);
  const t = clamp((ndotl + 0.55) / 1.55, 0, 1);

  const idx = clamp(
    Math.round((1 - t) * (palette.length - 1)),
    0,
    palette.length - 1
  );

  return palette[idx] ?? palette[2] ?? SURFACE;
};

const pushShadedQuad = (
  faces: Face3D[],
  w0: Vec3,
  w1: Vec3,
  w2: Vec3,
  w3: Vec3,
  palette: readonly string[],
  cullBack = true,
  strokeColor = "none",
  strokeWidth = 0,
  overrideFill?: string
): void => {
  const c0 = toCamSpace(w0);
  const c1 = toCamSpace(w1);
  const c2 = toCamSpace(w2);
  const c3 = toCamSpace(w3);
  const p0 = projectCam(c0);
  const p1 = projectCam(c1);
  const p2 = projectCam(c2);
  const p3 = projectCam(c3);
  const area2 = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);

  if (cullBack && area2 >= 0) {
    return;
  }

  const normalWorld = cross3(sub3(w1, w0), sub3(w2, w0));

  const fill =
    overrideFill ??
    shadeFromNormal(area2 > 0 ? scale3(normalWorld, -1) : normalWorld, palette);

  const d = `M${num(p0.x)},${num(p0.y)} L${num(p1.x)},${num(p1.y)} L${num(p2.x)},${num(p2.y)} L${num(p3.x)},${num(p3.y)} Z`;

  const strokeAttr =
    strokeColor === "none"
      ? `stroke="${fill}" stroke-width="0.45" stroke-linejoin="round"`
      : `stroke="${strokeColor}" stroke-width="${num(strokeWidth, 2)}" stroke-linejoin="round"`;

  faces.push({
    zDepth: (c0.z + c1.z + c2.z + c3.z) * 0.25,
    svg: `<path d="${d}" fill="${fill}" ${strokeAttr}/>`,
  });
};

const addBox3D = (
  faces: Face3D[],
  minP: Vec3,
  maxP: Vec3,
  palette: readonly string[],
  strokeColor = INK,
  strokeWidth = 0.85
): void => {
  const v000: Vec3 = { x: minP.x, y: minP.y, z: minP.z };
  const v100: Vec3 = { x: maxP.x, y: minP.y, z: minP.z };
  const v110: Vec3 = { x: maxP.x, y: maxP.y, z: minP.z };
  const v010: Vec3 = { x: minP.x, y: maxP.y, z: minP.z };
  const v001: Vec3 = { x: minP.x, y: minP.y, z: maxP.z };
  const v101: Vec3 = { x: maxP.x, y: minP.y, z: maxP.z };
  const v111: Vec3 = { x: maxP.x, y: maxP.y, z: maxP.z };
  const v011: Vec3 = { x: minP.x, y: maxP.y, z: maxP.z };

  pushShadedQuad(
    faces,
    v001,
    v101,
    v111,
    v011,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
  pushShadedQuad(
    faces,
    v100,
    v000,
    v010,
    v110,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
  pushShadedQuad(
    faces,
    v101,
    v100,
    v110,
    v111,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
  pushShadedQuad(
    faces,
    v000,
    v001,
    v011,
    v010,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
  pushShadedQuad(
    faces,
    v011,
    v111,
    v110,
    v010,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
  pushShadedQuad(
    faces,
    v000,
    v100,
    v101,
    v001,
    palette,
    true,
    strokeColor,
    strokeWidth
  );
};

const addLine3D = (
  faces: Face3D[],
  a: Vec3,
  b: Vec3,
  sw: number,
  stroke: string,
  dash?: string,
  zBias = 0
): void => {
  const ca = toCamSpace(a);
  const cb = toCamSpace(b);
  const pa = projectCam(ca);
  const pb = projectCam(cb);

  faces.push({
    zDepth: (ca.z + cb.z) * 0.5 + zBias,
    svg: svgLine(pa.x, pa.y, pb.x, pb.y, { sw, stroke, dash }),
  });
};

const addPin3D = (
  faces: Face3D[],
  p: Vec3,
  r: number,
  accent = false,
  zBias = 1.5
): void => {
  const c = toCamSpace(p);
  const pt = projectCam(c);

  faces.push({
    zDepth: c.z + zBias,
    svg: svgPivot(pt.x, pt.y, r, { accent }),
  });
};

const ptLid = (r: number, elevDeg: number, azDeg: number): Vec3 => {
  const er = degToRad(elevDeg);
  const ar = degToRad(azDeg);

  return {
    x: r * Math.sin(ar),
    y: r * Math.cos(ar) * Math.sin(er),
    z: r * Math.cos(ar) * Math.cos(er),
  };
};

const addEyelidShell3D = (
  faces: Face3D[],
  frontDeg: number,
  rearDeg: number,
  isUpper: boolean
): void => {
  const e0 = Math.min(frontDeg, rearDeg);
  const e1 = Math.max(frontDeg, rearDeg);
  const eSteps = 7;
  const aSteps = 12;
  const azMin = -80;
  const azMax = 80;

  for (let i = 0; i < eSteps; i += 1) {
    const evA = e0 + ((e1 - e0) * i) / eSteps;
    const evB = e0 + ((e1 - e0) * (i + 1)) / eSteps;

    for (let j = 0; j < aSteps; j += 1) {
      const azA = azMin + ((azMax - azMin) * j) / aSteps;
      const azB = azMin + ((azMax - azMin) * (j + 1)) / aSteps;

      pushShadedQuad(
        faces,
        ptLid(R_LID_OUT, evA, azA),
        ptLid(R_LID_OUT, evA, azB),
        ptLid(R_LID_OUT, evB, azB),
        ptLid(R_LID_OUT, evB, azA),
        LID_SHADE_VARS,
        false
      );
    }
  }

  const lipElev = isUpper ? e0 : e1;
  const lipPtsOut: { readonly x: number; readonly y: number }[] = [];
  const lipPtsIn: { readonly x: number; readonly y: number }[] = [];
  let lipDepthSum = 0;

  for (let j = 0; j < aSteps; j += 1) {
    const azA = azMin + ((azMax - azMin) * j) / aSteps;
    const azB = azMin + ((azMax - azMin) * (j + 1)) / aSteps;

    pushShadedQuad(
      faces,
      ptLid(R_LID_OUT, lipElev, azA),
      ptLid(R_LID_OUT, lipElev, azB),
      ptLid(R_LID_IN, lipElev, azB),
      ptLid(R_LID_IN, lipElev, azA),
      LID_SHADE_VARS,
      false,
      INK,
      0.55,
      LID_SHADE_VARS[4]
    );
  }

  for (let j = 0; j <= aSteps; j += 1) {
    const az = azMin + ((azMax - azMin) * j) / aSteps;
    const co = toCamSpace(ptLid(R_LID_OUT, lipElev, az));
    const ci = toCamSpace(ptLid(R_LID_IN, lipElev, az));
    lipPtsOut.push(projectCam(co));
    lipPtsIn.push(projectCam(ci));
    lipDepthSum += co.z;
  }

  faces.push({
    zDepth: lipDepthSum / (aSteps + 1) + 0.9,
    svg:
      svgPath(
        `M${lipPtsOut.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")}`,
        { sw: SW_OUTLINE * 0.82, stroke: INK }
      ) +
      svgPath(`M${lipPtsIn.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")}`, {
        sw: SW_THIN,
        stroke: INK,
      }),
  });

  const rearElev = isUpper ? e1 : e0;
  const rearPts: { readonly x: number; readonly y: number }[] = [];
  let rearDepth = 0;

  for (let j = 0; j <= aSteps; j += 1) {
    const az = azMin + ((azMax - azMin) * j) / aSteps;
    const c = toCamSpace(ptLid(R_LID_OUT, rearElev, az));
    rearPts.push(projectCam(c));
    rearDepth += c.z;
  }

  faces.push({
    zDepth: rearDepth / (aSteps + 1) + 0.3,
    svg: svgPath(
      `M${rearPts.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")}`,
      { sw: SW_THIN, stroke: INK }
    ),
  });
};

const renderIsoPanel = (sol: Eyeball3DState, ids: DefIds): string => {
  const parts: string[] = [
    panelChrome(
      ids,
      "ISO · 3D SHADED",
      "DRAG TO LOOK · TAP BLINK",
      "+X",
      "+Y",
      "4× MG90S"
    ),
  ];

  const rearFaces: Face3D[] = [];

  addBox3D(
    rearFaces,
    { x: -29, y: -14, z: SERVO_Z - 14 },
    { x: 29, y: 3, z: SERVO_Z - 10 },
    LID_SHADE_VARS,
    INK,
    0.8
  );
  addBox3D(
    rearFaces,
    { x: UPPER_LID_SERVO.x - 5.8, y: -12, z: SERVO_Z - 12 },
    { x: UPPER_LID_SERVO.x + 5.8, y: 7, z: SERVO_Z + 8 },
    LID_SHADE_VARS,
    INK,
    0.85
  );
  addBox3D(
    rearFaces,
    { x: LOWER_LID_SERVO.x - 5.8, y: -15, z: SERVO_Z - 12 },
    { x: LOWER_LID_SERVO.x + 5.8, y: 4, z: SERVO_Z + 8 },
    LID_SHADE_VARS,
    INK,
    0.85
  );
  addBox3D(
    rearFaces,
    { x: PITCH_SERVO.x - 5.8, y: -12, z: SERVO_Z - 12 },
    { x: PITCH_SERVO.x + 5.8, y: 7, z: SERVO_Z + 8 },
    LID_SHADE_VARS,
    INK,
    0.85
  );
  addBox3D(
    rearFaces,
    { x: YAW_SERVO.x - 5.8, y: -15, z: SERVO_Z - 12 },
    { x: YAW_SERVO.x + 5.8, y: 4, z: SERVO_Z + 8 },
    LID_SHADE_VARS,
    INK,
    0.85
  );

  const linkDefs: readonly {
    readonly s: Vec3;
    readonly tip: Vec3;
    readonly lug: Vec3;
    readonly isLid: boolean;
  }[] = [
    {
      s: UPPER_LID_SERVO,
      tip: sol.upperLidHornTip,
      lug: sol.upperLidLug,
      isLid: true,
    },
    {
      s: LOWER_LID_SERVO,
      tip: sol.lowerLidHornTip,
      lug: sol.lowerLidLug,
      isLid: true,
    },
    { s: PITCH_SERVO, tip: sol.pitchHornTip, lug: sol.pitchLug, isLid: false },
    { s: YAW_SERVO, tip: sol.yawHornTip, lug: sol.yawLug, isLid: false },
  ];

  for (const lk of linkDefs) {
    addLine3D(rearFaces, lk.s, lk.tip, 2.8, INK);
    addLine3D(
      rearFaces,
      lk.tip,
      lk.lug,
      lk.isLid ? 2.2 : 1.9,
      lk.isLid ? ACCENT : INK
    );
    addPin3D(rearFaces, lk.tip, 2.5, lk.isLid, 0.8);
    addPin3D(rearFaces, lk.lug, 2.9, lk.isLid, 1.2);
  }

  addLine3D(
    rearFaces,
    { x: -24, y: 0, z: 0 },
    { x: 24, y: 0, z: 0 },
    SW_HAIR,
    RULE_STRONG,
    DASH_CENTRE,
    -18
  );

  const cOrigin = toCamSpace({ x: 0, y: 0, z: 0 });
  const pOrigin = projectCam(cOrigin);
  const lidFacesAll: Face3D[] = [];
  addEyelidShell3D(lidFacesAll, sol.upperFrontDeg, sol.upperRearDeg, true);
  addEyelidShell3D(lidFacesAll, sol.lowerFrontDeg, sol.lowerRearDeg, false);

  const lidBackFaces = lidFacesAll.filter((f) => f.zDepth < cOrigin.z - 2);
  const lidFrontFaces = lidFacesAll.filter((f) => f.zDepth >= cOrigin.z - 2);

  const behindBall = [...rearFaces, ...lidBackFaces];
  behindBall.sort((a, b) => a.zDepth - b.zDepth);

  for (const f of behindBall) {
    parts.push(f.svg);
  }

  const ballFaces: Face3D[] = [];
  const latSteps = 12;
  const lonSteps = 22;

  const spherePt = (latDeg: number, lonDeg: number): Vec3 => {
    const la = degToRad(latDeg);
    const lo = degToRad(lonDeg);

    return eyeToWorld(
      {
        x: R_EYE * Math.cos(la) * Math.sin(lo),
        y: R_EYE * Math.sin(la),
        z: R_EYE * Math.cos(la) * Math.cos(lo),
      },
      sol.yawDeg,
      sol.pitchDeg
    );
  };

  for (let i = 0; i < latSteps; i += 1) {
    const la0 = -90 + (180 * i) / latSteps;
    const la1 = -90 + (180 * (i + 1)) / latSteps;

    for (let j = 0; j < lonSteps; j += 1) {
      const lo0 = -180 + (360 * j) / lonSteps;
      const lo1 = -180 + (360 * (j + 1)) / lonSteps;

      pushShadedQuad(
        ballFaces,
        spherePt(la0, lo0),
        spherePt(la0, lo1),
        spherePt(la1, lo1),
        spherePt(la1, lo0),
        SHADE_VARS,
        true
      );
    }
  }

  ballFaces.sort((a, b) => a.zDepth - b.zDepth);

  for (const f of ballFaces) {
    parts.push(f.svg);
  }

  const rimK = ISO_FOCAL / Math.max(40, ISO_CAM_DIST - cOrigin.z);

  parts.push(
    svgCircle(pOrigin.x, pOrigin.y, R_EYE * rimK, {
      sw: SW_OUTLINE * 0.85,
      fill: "none",
      stroke: INK,
    })
  );

  const buildDiskPath = (rDisk: number, zOff: number, segs = 26): string => {
    const pts: { readonly x: number; readonly y: number }[] = [];

    for (let k = 0; k < segs; k += 1) {
      const a = (Math.PI * 2 * k) / segs;

      pts.push(
        projectCam(
          toCamSpace(
            eyeToWorld(
              { x: rDisk * Math.cos(a), y: rDisk * Math.sin(a), z: zOff },
              sol.yawDeg,
              sol.pitchDeg
            )
          )
        )
      );
    }

    return `M${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")} Z`;
  };

  const zIris = Math.sqrt(R_EYE * R_EYE - R_IRIS * R_IRIS);
  const zPupil = Math.sqrt(R_EYE * R_EYE - R_PUPIL * R_PUPIL);

  const glintPt = projectCam(
    toCamSpace(
      eyeToWorld({ x: -2, y: 2.1, z: R_EYE - 0.1 }, sol.yawDeg, sol.pitchDeg)
    )
  );

  parts.push(
    `<path d="${buildDiskPath(R_IRIS, zIris)}" fill="${SHADE_VARS[5]}" stroke="${INK}" stroke-width="1.25"/>`,
    `<path d="${buildDiskPath(R_IRIS * 0.78, zIris + 0.4)}" fill="none" stroke="${ACCENT}" stroke-width="0.95" stroke-dasharray="3 2"/>`,
    `<path d="${buildDiskPath(R_PUPIL, zPupil, 22)}" fill="${INK}" stroke="none"/>`,
    svgCircle(glintPt.x, glintPt.y, 2.4, {
      sw: 0,
      fill: SURFACE,
      stroke: "none",
    })
  );

  lidFrontFaces.sort((a, b) => a.zDepth - b.zDepth);

  for (const f of lidFrontFaces) {
    parts.push(f.svg);
  }

  const ulPt = projectCam(toCamSpace(sol.upperLidLug));
  const llPt = projectCam(toCamSpace(sol.lowerLidLug));
  const ulTipPt = projectCam(toCamSpace(sol.upperLidHornTip));
  const llTipPt = projectCam(toCamSpace(sol.lowerLidHornTip));

  parts.push(
    svgLine(ulTipPt.x, ulTipPt.y, ulPt.x, ulPt.y, { sw: 2.2, stroke: ACCENT }),
    svgLine(llTipPt.x, llTipPt.y, llPt.x, llPt.y, { sw: 2.2, stroke: ACCENT }),
    svgPivot(ulPt.x, ulPt.y, 3.2, { accent: true }),
    svgPivot(llPt.x, llPt.y, 3.2, { accent: true })
  );

  if (sol.blinkFrac < 0.85) {
    const rayStart = projectCam(toCamSpace(scale3(sol.gazeDir, R_EYE + 0.5)));
    const rayEnd = projectCam(toCamSpace(scale3(sol.gazeDir, R_EYE + 14.5)));

    parts.push(
      svgLine(rayStart.x, rayStart.y, rayEnd.x, rayEnd.y, {
        sw: 1.5,
        stroke: ACCENT,
        dash: DASH_FINE,
        markerEnd: ids.arrowAccent,
      })
    );
  }

  return parts.join("\n");
};

const buildCombinedQuadSvg = (
  panels: readonly BlueprintPanel[],
  ids: DefIds
): string => {
  const parts: string[] = [
    defsBlock(ids),
    svgRect(0, 0, QUAD_W, QUAD_H, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgRect(6, 6, QUAD_W - 12, QUAD_H - 12, {
      sw: SW_OUTLINE,
      fill: "none",
      stroke: INK,
    }),
    svgRect(6, 6, 78, 28, { sw: 0, fill: INK, stroke: "none" }),
    svgText(45, 24, "FIG 00", {
      size: 11,
      weight: 700,
      anchor: "middle",
      fill: SURFACE,
      letterSpacing: 0.7,
    }),
    svgText(94, 24, "ANIMATRONIC EYE · 4-SERVO KINEMATIC RIG", {
      size: 11,
      weight: 700,
      fill: INK,
      letterSpacing: 0.5,
    }),
    svgText(
      QUAD_W - 16,
      24,
      "Ø30 mm · 4× MG90S (2 GAZE + 2 LID) · 0.8 mm GAP",
      {
        size: 9.5,
        weight: 700,
        anchor: "end",
        fill: MUTED,
      }
    ),
    svgLine(6, 34, QUAD_W - 6, 34, { sw: SW_MED, stroke: INK }),
  ];

  const positions: readonly (readonly [number, number])[] = [
    [8, 40],
    [440, 40],
    [8, 348],
    [440, 348],
  ];

  for (let i = 0; i < panels.length; i += 1) {
    const p = panels[i];
    const pos = positions[i];

    if (p !== undefined && pos !== undefined) {
      parts.push(
        `<g transform="translate(${pos[0]},${pos[1]})">${p.svgInner}</g>`
      );
    }
  }

  return parts.join("\n");
};

const mapPanelPointer = (
  panelId: string,
  x: number,
  y: number,
  params: Readonly<Record<string, number>>,
  phase: "hover" | "drag" | "tap"
) => {
  if (phase === "tap") {
    return {
      ...params,
      blinkElapsed: 0,
      blinkActive: 1,
    };
  }

  const nx = clamp((x - PANEL_W / 2) / (PANEL_W * 0.38), -1, 1);
  const ny = clamp((PANEL_H / 2 - y) / (PANEL_H * 0.38), -1, 1);

  let yawDeg = finiteOr(params.yawDeg, 14);
  let pitchDeg = finiteOr(params.pitchDeg, 4);

  if (panelId === "top") {
    yawDeg = clamp(nx * YAW_MAX_DEG, -YAW_MAX_DEG, YAW_MAX_DEG);
    pitchDeg = clamp(ny * PITCH_MAX_DEG * 0.5, -PITCH_MAX_DEG, PITCH_MAX_DEG);
  } else if (panelId === "right") {
    pitchDeg = clamp(ny * PITCH_MAX_DEG, -PITCH_MAX_DEG, PITCH_MAX_DEG);
    yawDeg = clamp(nx * YAW_MAX_DEG * 0.5, -YAW_MAX_DEG, YAW_MAX_DEG);
  } else {
    yawDeg = clamp(nx * YAW_MAX_DEG, -YAW_MAX_DEG, YAW_MAX_DEG);
    pitchDeg = clamp(ny * PITCH_MAX_DEG, -PITCH_MAX_DEG, PITCH_MAX_DEG);
  }

  const roundedYaw = Number(yawDeg.toFixed(1));
  const roundedPitch = Number(pitchDeg.toFixed(1));

  return {
    ...params,
    yawDeg: roundedYaw,
    pitchDeg: roundedPitch,
    targetYaw: roundedYaw,
    targetPitch: roundedPitch,
    holdTimer: 1.2,
  };
};

const panelIdForGrid = (row: 0 | 1, col: 0 | 1): string => {
  if (row === 0) {
    return col === 0 ? "top" : "rear";
  }

  return col === 0 ? "right" : "iso";
};

export const eyeballQuadSim: BlueprintSimDefinition = {
  kind: "eyeball-quad",
  viewBox: QUAD_VB,
  layout: "quad",
  header: {
    figCode: "FIG 00",
    title: "ANIMATRONIC EYE · 4-SERVO KINEMATIC RIG",
    rightTag: "Ø30 mm · 4× MG90S · 0.8 mm GAP",
  },
  hideReset: true,
  hideReadouts: true,
  defaultParams: {
    yawDeg: 14,
    pitchDeg: 5,
    targetYaw: 14,
    targetPitch: 5,
    saccadeIdx: 0,
    holdTimer: 0.9,
    blinkActive: 0,
    blinkElapsed: 0,
    nextBlinkIn: 2.4,
  },
  controls: [
    {
      type: "action",
      id: "triggerBlink",
      label: "Blink",
    },
  ],
  hasPlayLoop: true,
  autoPlay: true,

  step(params, dtSeconds) {
    const dt = clamp(dtSeconds, 0, 0.05);
    let yawDeg = finiteOr(params.yawDeg, 14);
    let pitchDeg = finiteOr(params.pitchDeg, 5);
    let targetYaw = finiteOr(params.targetYaw, 14);
    let targetPitch = finiteOr(params.targetPitch, 5);
    let saccadeIdx = Math.floor(finiteOr(params.saccadeIdx, 0));
    let holdTimer = finiteOr(params.holdTimer, 0.9) - dt;
    let blinkActive = finiteOr(params.blinkActive, 0);
    let blinkElapsed = finiteOr(params.blinkElapsed, 0);
    let nextBlinkIn = finiteOr(params.nextBlinkIn, 2.4) - dt;

    if (holdTimer <= 0) {
      saccadeIdx = (saccadeIdx + 1) % SACCADE_TARGETS.length;
      const entry = SACCADE_TARGETS[saccadeIdx];

      if (entry !== undefined) {
        [targetYaw, targetPitch, holdTimer] = entry;

        if (entry[3] && blinkActive < 0.5) {
          blinkActive = 1;
          blinkElapsed = 0;
          nextBlinkIn = 3.2;
        }
      }
    }

    const snapAlpha = 1 - Math.exp(-dt * 24);
    const dy = targetYaw - yawDeg;
    const dp = targetPitch - pitchDeg;
    yawDeg = Math.abs(dy) < 0.15 ? targetYaw : yawDeg + dy * snapAlpha;
    pitchDeg = Math.abs(dp) < 0.15 ? targetPitch : pitchDeg + dp * snapAlpha;

    if (nextBlinkIn <= 0 && blinkActive < 0.5) {
      blinkActive = 1;
      blinkElapsed = 0;
      nextBlinkIn = 3.4;
    }

    if (blinkActive >= 0.5) {
      blinkElapsed += dt;

      if (blinkElapsed >= BLINK_DURATION_S) {
        blinkActive = 0;
        blinkElapsed = 0;
      }
    }

    return {
      ...params,
      yawDeg: Number(yawDeg.toFixed(2)),
      pitchDeg: Number(pitchDeg.toFixed(2)),
      targetYaw,
      targetPitch,
      saccadeIdx,
      holdTimer: Number(holdTimer.toFixed(3)),
      blinkActive,
      blinkElapsed: Number(blinkElapsed.toFixed(3)),
      nextBlinkIn: Number(nextBlinkIn.toFixed(3)),
    };
  },

  onAction(actionId, params) {
    if (actionId === "triggerBlink") {
      return {
        ...params,
        blinkActive: 1,
        blinkElapsed: 0,
        nextBlinkIn: 3.4,
      };
    }

    return params;
  },

  onPointerDrag(x, y, params) {
    const col: 0 | 1 = x >= QUAD_W / 2 ? 1 : 0;
    const row: 0 | 1 = y >= 344 ? 1 : 0;
    const panelId = panelIdForGrid(row, col);
    const px = col === 0 ? x - 8 : x - 440;
    const py = row === 0 ? y - 40 : y - 348;

    return mapPanelPointer(panelId, px, py, params, "drag");
  },

  onPanelPointer: mapPanelPointer,

  render(params): BlueprintFrame {
    const yawDeg = finiteOr(params.yawDeg, 14);
    const pitchDeg = finiteOr(params.pitchDeg, 5);
    const blinkActive = finiteOr(params.blinkActive, 0);
    const blinkElapsed = finiteOr(params.blinkElapsed, 0);
    const blinkFrac = blinkActive >= 0.5 ? blinkProfile(blinkElapsed) : 0;

    const sol = solveEyeballQuad(yawDeg, pitchDeg, blinkFrac);

    const panels: readonly BlueprintPanel[] = [
      {
        id: "top",
        label: "Top plan view with 4 MG90S servos",
        viewBox: PANEL_VB,
        svgInner: `${defsBlock(IDS_TOP)}\n${renderTopPanel(sol, IDS_TOP)}`,
        touchDrag: false,
      },
      {
        id: "rear",
        label: "Rear view showing all 4 pushrod lugs",
        viewBox: PANEL_VB,
        svgInner: `${defsBlock(IDS_REAR)}\n${renderRearPanel(sol, IDS_REAR)}`,
        touchDrag: false,
      },
      {
        id: "right",
        label: "Right side cross-section showing eyelid and pitch rods",
        viewBox: PANEL_VB,
        svgInner: `${defsBlock(IDS_RIGHT)}\n${renderRightPanel(sol, IDS_RIGHT)}`,
        touchDrag: false,
      },
      {
        id: "iso",
        label: "3D shaded isometric view with all 4 servos",
        viewBox: PANEL_VB,
        svgInner: `${defsBlock(IDS_ISO)}\n${renderIsoPanel(sol, IDS_ISO)}`,
        touchDrag: true,
      },
    ];

    const combinedPanels: readonly BlueprintPanel[] = [
      {
        id: "top",
        label: "Top",
        viewBox: PANEL_VB,
        svgInner: renderTopPanel(sol, IDS_QUAD),
      },
      {
        id: "rear",
        label: "Rear",
        viewBox: PANEL_VB,
        svgInner: renderRearPanel(sol, IDS_QUAD),
      },
      {
        id: "right",
        label: "Right",
        viewBox: PANEL_VB,
        svgInner: renderRightPanel(sol, IDS_QUAD),
      },
      {
        id: "iso",
        label: "ISO",
        viewBox: PANEL_VB,
        svgInner: renderIsoPanel(sol, IDS_QUAD),
      },
    ];

    const readouts: readonly BlueprintReadout[] = [
      { id: "yaw", label: "Yaw", value: `${signedNum(sol.yawDeg, 1)}°` },
      { id: "pitch", label: "Pitch", value: `${signedNum(sol.pitchDeg, 1)}°` },
      { id: "lid", label: "Up Lid", value: `${num(sol.upperFrontDeg, 1)}°` },
      {
        id: "blink",
        label: "Blink",
        value: `${Math.round(sol.blinkFrac * 100)}%`,
      },
    ];

    return {
      svgInner: buildCombinedQuadSvg(combinedPanels, IDS_QUAD),
      panels,
      readouts,
    };
  },
};
