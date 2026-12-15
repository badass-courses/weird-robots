import {
  ACCENT,
  annularArcPath,
  blueprintFrame,
  circleIntersections,
  circularArcPath,
  clamp,
  DASH_CENTRE,
  DASH_FINE,
  DASH_HIDDEN,
  defIdsFor,
  defsBlock,
  degToRad,
  dist,
  finiteOr,
  INK,
  MUTED,
  num,
  polar,
  radToDeg,
  RULE_STRONG,
  signedNum,
  SURFACE,
  svgCircle,
  svgDragHandle,
  svgDragHint,
  svgHDim,
  svgImpactCross,
  svgLeader,
  svgLine,
  svgPath,
  svgPivot,
  svgRect,
  svgSquareLink,
  svgText,
  SW_HAIR,
  SW_MED,
  SW_OUTLINE,
  SW_THIN,
} from "./svg-helpers.js";
import type { Point } from "./svg-helpers.js";
import type {
  BlueprintFrame,
  BlueprintReadout,
  BlueprintSimDefinition,
} from "./types.js";

const VB_W = 880;

const VB_H = 440;

const CX = 466;

const CY = 222;

const SCALE = 6;

const CORNEA_GAP_MM = 0.8;

const LID_WALL_MM = 1.6;

const M2_ENVELOPE_R_MM = 11.1;

const PITCH_MAX_DEG = 20;

const UPPER_LID_BASE_A0 = 26;

const UPPER_LID_BASE_A1 = 114;

const LOWER_LID_BASE_A0 = 246;

const LOWER_LID_BASE_A1 = 334;

const LOWER_LID_BASE_A1_SIGNED = -26;

const REAR_LUG_NEUTRAL_DEG = 135;

const SERVO_SHAFT_MM: Point = { x: -55, y: -7 };

const SERVO_HORN_R_MM = 10;

const SERVO_HORN_NEUTRAL_TIP_MM: Point = {
  x: SERVO_SHAFT_MM.x,
  y: SERVO_SHAFT_MM.y + SERVO_HORN_R_MM,
};

const BLINK_DURATION_S = 0.36;

const IDS = defIdsFor("cs");

export interface ConcentricState {
  readonly eyeOdMm: 30 | 24;
  readonly pitchDeg: number;
  readonly coupling: 0.75 | 0;
  readonly blinkFrac: number;
  readonly upperLidPitchDeg: number;
  readonly lowerLidPitchDeg: number;
  readonly upperLidA0Deg: number;
  readonly upperLidA1Deg: number;
  readonly lowerLidA0Deg: number;
  readonly lowerLidA1Deg: number;
  readonly rEyeMm: number;
  readonly rCorneaOutMm: number;
  readonly wallMm: number;
  readonly rInMm: number;
  readonly m2EnvelopeRMm: number;
  readonly m2ClearanceMm: number;
  readonly rLidInMm: number;
  readonly rLidOutMm: number;
  readonly scleraGapMm: number;
  readonly corneaGapMm: number;
  readonly irisDiaMm: number;
  readonly irisHalfDeg: number;
  readonly visibleIrisPct: number;
  readonly irisOccluded: boolean;
  readonly thinWall: boolean;
  readonly servoShaftMm: Point;
  readonly hornTipMm: Point;
  readonly lugPtMm: Point;
  readonly hornAngleDeg: number;
  readonly rodLengthMm: number;
  readonly actualRodLengthMm: number;
  readonly muDeg: number;
  readonly muEffDeg: number;
}

interface ConcentricRenderCtx {
  readonly st: ConcentricState;
  readonly rEye: number;
  readonly rIn: number;
  readonly rLidIn: number;
  readonly rLidOut: number;
  readonly irisR: number;
  readonly m2KeepOutPx: number;
  readonly sShaft: Point;
  readonly sHorn: Point;
  readonly sLug: Point;
  readonly pOBot: Point;
  readonly dragPt: Point;
  readonly scleraStroke: string;
}

const fixedRodLengthMm = (rEyeMm: number): number => {
  const rad0 = degToRad(REAR_LUG_NEUTRAL_DEG);

  const lug0: Point = {
    x: rEyeMm * Math.cos(rad0),
    y: rEyeMm * Math.sin(rad0),
  };

  return dist(SERVO_HORN_NEUTRAL_TIP_MM, lug0);
};

const blinkProfileFrac = (elapsedS: number): number => {
  const t = clamp(elapsedS / BLINK_DURATION_S, 0, 1);

  if (t <= 0.3333) {
    const u = t / 0.3333;

    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  }

  if (t <= 0.4444) {
    return 1;
  }

  const u = (t - 0.4444) / 0.5556;

  return 0.5 + 0.5 * Math.cos(Math.PI * u);
};

const pickUpperHornTip = (candidates: readonly Point[]): Point => {
  const [first, second] = candidates;

  if (first === undefined) {
    return SERVO_HORN_NEUTRAL_TIP_MM;
  }

  if (second === undefined) {
    return first;
  }

  return first.y >= second.y ? first : second;
};

export const solveConcentricSection = (
  rawOdMm: number,
  rawPitchDeg: number,
  rawCoupling: number,
  rawBlinkFrac = 0
): ConcentricState => {
  const eyeOdMm: 30 | 24 = rawOdMm <= 27 ? 24 : 30;
  const pitchDeg = clamp(rawPitchDeg, -PITCH_MAX_DEG, PITCH_MAX_DEG);
  const coupling: 0.75 | 0 = rawCoupling >= 0.375 ? 0.75 : 0;
  const blinkFrac = clamp(rawBlinkFrac, 0, 1);

  const rEyeMm = eyeOdMm / 2;
  const rCorneaOutMm = rEyeMm;

  const wallMm =
    eyeOdMm === 30 ? 2 : Number((rEyeMm - M2_ENVELOPE_R_MM).toFixed(1));

  const rInMm = rEyeMm - wallMm;
  const m2ClearanceMm = rInMm - M2_ENVELOPE_R_MM;
  const rLidInMm = rEyeMm + CORNEA_GAP_MM;
  const rLidOutMm = rLidInMm + LID_WALL_MM;
  const scleraGapMm = rLidInMm - rEyeMm;
  const corneaGapMm = rLidInMm - rCorneaOutMm;
  const irisDiaMm = Number((eyeOdMm * 0.48).toFixed(1));

  const irisHalfDeg = radToDeg(
    Math.asin(clamp(irisDiaMm / (2 * rEyeMm), 0, 0.95))
  );

  const upperLidPitchDeg = coupling * pitchDeg;
  const lowerLidPitchDeg = 0.75 * coupling * pitchDeg;

  const uA0Open = UPPER_LID_BASE_A0 + upperLidPitchDeg;
  const uA1Open = UPPER_LID_BASE_A1 + upperLidPitchDeg;
  const lA0 = LOWER_LID_BASE_A0 + lowerLidPitchDeg;
  const lA1 = LOWER_LID_BASE_A1 + lowerLidPitchDeg;
  const lRimSigned = LOWER_LID_BASE_A1_SIGNED + lowerLidPitchDeg;

  const blinkDropDeg = blinkFrac * Math.max(0, uA0Open - lRimSigned);
  const upperLidA0Deg = uA0Open - blinkDropDeg;
  const upperLidA1Deg = uA1Open - blinkDropDeg;

  const irisBot = pitchDeg - irisHalfDeg;
  const irisTop = pitchDeg + irisHalfDeg;
  const visBot = Math.max(irisBot, lRimSigned);
  const visTop = Math.min(irisTop, upperLidA0Deg);

  const visibleIrisPct = clamp(
    (Math.max(0, visTop - visBot) / (2 * irisHalfDeg)) * 100,
    0,
    100
  );

  const irisOccluded = blinkFrac < 0.05 && visibleIrisPct < 80;
  const thinWall = eyeOdMm === 24;

  const lugRad = degToRad(REAR_LUG_NEUTRAL_DEG + pitchDeg);

  const lugPtMm: Point = {
    x: rEyeMm * Math.cos(lugRad),
    y: rEyeMm * Math.sin(lugRad),
  };

  const rodLengthMm = fixedRodLengthMm(rEyeMm);

  const hornTipMm = pickUpperHornTip(
    circleIntersections(SERVO_SHAFT_MM, SERVO_HORN_R_MM, lugPtMm, rodLengthMm)
  );

  const hornAngleDeg = radToDeg(
    Math.atan2(hornTipMm.y - SERVO_SHAFT_MM.y, hornTipMm.x - SERVO_SHAFT_MM.x)
  );

  const actualRodLengthMm = dist(hornTipMm, lugPtMm);

  const vRodX = hornTipMm.x - lugPtMm.x;
  const vRodY = hornTipMm.y - lugPtMm.y;
  const vRadX = -lugPtMm.x;
  const vRadY = -lugPtMm.y;

  const cosMu = clamp(
    (vRodX * vRadX + vRodY * vRadY) /
      Math.max(Math.hypot(vRodX, vRodY) * Math.hypot(vRadX, vRadY), 1e-9),
    -1,
    1
  );

  const muDeg = radToDeg(Math.acos(cosMu));
  const muEffDeg = Math.min(muDeg, 180 - muDeg);

  return {
    eyeOdMm,
    pitchDeg,
    coupling,
    blinkFrac,
    upperLidPitchDeg,
    lowerLidPitchDeg,
    upperLidA0Deg,
    upperLidA1Deg,
    lowerLidA0Deg: lA0,
    lowerLidA1Deg: lA1,
    rEyeMm,
    rCorneaOutMm,
    wallMm,
    rInMm,
    m2EnvelopeRMm: M2_ENVELOPE_R_MM,
    m2ClearanceMm,
    rLidInMm,
    rLidOutMm,
    scleraGapMm,
    corneaGapMm,
    irisDiaMm,
    irisHalfDeg,
    visibleIrisPct,
    irisOccluded,
    thinWall,
    servoShaftMm: SERVO_SHAFT_MM,
    hornTipMm,
    lugPtMm,
    hornAngleDeg,
    rodLengthMm,
    actualRodLengthMm,
    muDeg,
    muEffDeg,
  };
};

const mmToScreen = (p: Point): Point => ({
  x: CX + p.x * SCALE,
  y: CY - p.y * SCALE,
});

const rotCCW = (x: number, y: number, deg: number): Point => {
  const rad = degToRad(deg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = x - CX;
  const dy = y - CY;

  return {
    x: CX + dx * c + dy * s,
    y: CY - dx * s + dy * c,
  };
};

const polyPath = (pts: readonly Point[]): string =>
  `M${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")} Z`;

const renderOcclusionArc = (
  rMid: number,
  occA0: number,
  occA1: number
): string[] => {
  if (occA1 <= occA0) {
    return [];
  }

  const midOcc = polar(CX, CY, rMid, (occA0 + occA1) / 2);

  return [
    svgPath(circularArcPath(CX, CY, rMid, occA0, occA1, true), {
      sw: 4,
      stroke: INK,
      dash: "5 2.5",
    }),
    svgPath(circularArcPath(CX, CY, rMid, occA0, occA1, true), {
      sw: 2.2,
      stroke: ACCENT,
    }),
    svgImpactCross(midOcc.x, midOcc.y, 4.4),
  ];
};

const renderCrossSectionLayer = (ctx: ConcentricRenderCtx): string[] => {
  const { st, rEye, rIn, rLidIn, rLidOut, irisR, m2KeepOutPx } = ctx;
  const { sShaft, sHorn, sLug, pOBot, dragPt, scleraStroke } = ctx;
  const sx = 38;
  const sy = 160;
  const swBox = 118;
  const shBox = 138;
  const angOpenOut = st.irisHalfDeg;
  const angOpenIn = radToDeg(Math.asin(clamp(irisR / rIn, 0, 0.95)));
  const pOTop = polar(CX, CY, rEye, angOpenOut + st.pitchDeg);
  const pITop = polar(CX, CY, rIn, angOpenIn + st.pitchDeg);
  const pIBot = polar(CX, CY, rIn, -angOpenIn + st.pitchDeg);

  const scleraD =
    `M${num(pOTop.x)},${num(pOTop.y)} ` +
    `A${num(rEye)},${num(rEye)} 0 1 0 ${num(pOBot.x)},${num(pOBot.y)} ` +
    `L${num(pIBot.x)},${num(pIBot.y)} ` +
    `A${num(rIn)},${num(rIn)} 0 1 1 ${num(pITop.x)},${num(pITop.y)} Z`;

  const rimFrontX0 = CX + Math.sqrt(Math.max(rEye * rEye - irisR * irisR, 1));
  const irisX0 = rimFrontX0 - 2.2 * SCALE;
  const pocketTopA = rotCCW(irisX0, CY - irisR, st.pitchDeg);
  const pocketBotA = rotCCW(irisX0, CY + irisR, st.pitchDeg);
  const irisFrontTop = rotCCW(irisX0 + 1.5, CY - irisR, st.pitchDeg);
  const irisFrontBot = rotCCW(irisX0 + 1.5, CY + irisR, st.pitchDeg);
  const irisConcaveCtrl = rotCCW(irisX0 - 2.4, CY, st.pitchDeg);
  const irisBackTop = rotCCW(irisX0 - 4.5, CY - irisR, st.pitchDeg);
  const irisBackBot = rotCCW(irisX0 - 4.5, CY + irisR, st.pitchDeg);

  const irisD =
    `M${num(irisBackTop.x)},${num(irisBackTop.y)} ` +
    `L${num(irisFrontTop.x)},${num(irisFrontTop.y)} ` +
    `Q${num(irisConcaveCtrl.x)},${num(irisConcaveCtrl.y)} ${num(irisFrontBot.x)},${num(irisFrontBot.y)} ` +
    `L${num(irisBackBot.x)},${num(irisBackBot.y)} Z`;

  const pupilHalf = irisR * 0.4;

  const pupilPts: readonly Point[] = [
    rotCCW(irisX0 - 2.2, CY - pupilHalf, st.pitchDeg),
    rotCCW(irisX0 + 1.4, CY - pupilHalf, st.pitchDeg),
    rotCCW(irisX0 + 1.4, CY + pupilHalf, st.pitchDeg),
    rotCCW(irisX0 - 2.2, CY + pupilHalf, st.pitchDeg),
  ];

  const rCorneaIn = rEye - 0.55 * SCALE;
  const cInTop = polar(CX, CY, rCorneaIn, angOpenOut - 1.5 + st.pitchDeg);
  const cInBot = polar(CX, CY, rCorneaIn, -(angOpenOut - 1.5) + st.pitchDeg);
  const gazeOrigin = polar(CX, CY, rEye + 14, st.pitchDeg);

  const upperLidD = annularArcPath(
    CX,
    CY,
    rLidIn,
    rLidOut,
    st.upperLidA0Deg,
    st.upperLidA1Deg
  );

  const lowerLidD = annularArcPath(
    CX,
    CY,
    rLidIn,
    rLidOut,
    st.lowerLidA0Deg,
    st.lowerLidA1Deg
  );

  const upperOccluding = st.irisOccluded && st.pitchDeg > 0;
  const lowerOccluding = st.irisOccluded && st.pitchDeg < 0;

  const parts: string[] = [
    defsBlock(IDS),
    blueprintFrame({
      w: VB_W,
      h: VB_H,
      ids: IDS,
      badge: "SIM 04",
      title: `CONCENTRIC SECTION (Y–Z) · ${st.eyeOdMm} MM STACK · ${st.coupling === 0.75 ? "0.75× COUPLED" : "0× STATIC"}`,
      rightTag: `6 PX/MM · WALL ${num(st.wallMm, 1)} MM · CORNEA GAP ${num(st.corneaGapMm, 2)} MM`,
      bottomStrip: `WALLS: SCLERA ${num(st.wallMm, 1)} MM · LIDS 1.6 MM · CORNEA/SCLERA GAP 0.80 MM · L_ROD ${num(st.rodLengthMm, 1)} MM · HORN 10 MM`,
    }),
    svgLine(162, CY, 780, CY, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(CX, 66, CX, 342, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(CX, 102, CX, 64, { sw: SW_MED, stroke: INK, markerEnd: IDS.arrow }),
    svgText(CX + 10, 76, "+Z UP", { size: 9.5, weight: 700 }),
    svgRect(sx, sy, swBox, shBox, {
      sw: SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
      dash: DASH_HIDDEN,
    }),
    svgRect(sx + 10, sy - 8, swBox - 20, 8, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: RULE_STRONG,
      dash: DASH_HIDDEN,
    }),
    svgRect(sx + 10, sy + shBox, swBox - 20, 8, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: RULE_STRONG,
      dash: DASH_HIDDEN,
    }),
    svgText(sx + 38, sy + 42, "MG90S", {
      size: 11.5,
      weight: 700,
      anchor: "middle",
    }),
    svgText(sx + 38, sy + 58, "22.8×12.2", {
      size: 9,
      anchor: "middle",
      fill: MUTED,
    }),
    svgText(sx + 38, sy + 74, "SERVO BAY", {
      size: 9,
      weight: 700,
      anchor: "middle",
    }),
    svgText(sx + 38, sy + 89, "(FIXED)", {
      size: 9,
      anchor: "middle",
      fill: MUTED,
      italic: true,
    }),
    svgPath(
      circularArcPath(
        sShaft.x,
        sShaft.y,
        SERVO_HORN_R_MM * SCALE,
        56,
        124,
        true
      ),
      { sw: SW_HAIR, stroke: RULE_STRONG, dash: DASH_FINE }
    ),
    svgCircle(CX, CY, m2KeepOutPx, {
      sw: st.thinWall ? 1.35 : SW_THIN,
      fill: "none",
      stroke: st.thinWall ? ACCENT : RULE_STRONG,
      dash: st.thinWall ? "4 2.5" : DASH_FINE,
    }),
  ];

  if (st.thinWall) {
    parts.push(
      svgCircle(CX, CY, m2KeepOutPx - 2.2, {
        sw: SW_HAIR,
        fill: "none",
        stroke: INK,
        dash: "3 3",
      })
    );
  }

  parts.push(
    svgPath(scleraD, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgPath(scleraD, {
      sw: SW_OUTLINE,
      fill: `url(#${st.thinWall ? IDS.hatchFault : IDS.hatch45})`,
      stroke: scleraStroke,
    }),
    svgLine(pocketTopA.x, pocketTopA.y, pOTop.x, pOTop.y, {
      sw: SW_MED,
      stroke: INK,
    }),
    svgLine(pocketBotA.x, pocketBotA.y, pOBot.x, pOBot.y, {
      sw: SW_MED,
      stroke: INK,
    }),
    svgPath(irisD, {
      sw: SW_MED,
      fill: `url(#${st.irisOccluded ? IDS.hatchFault : IDS.xhatch})`,
      stroke: st.irisOccluded ? ACCENT : INK,
    }),
    svgPath(polyPath(pupilPts), { sw: SW_THIN, fill: INK, stroke: INK }),
    svgPath(
      `M${num(pOTop.x)},${num(pOTop.y)} A${num(rEye)},${num(rEye)} 0 0 1 ${num(pOBot.x)},${num(pOBot.y)}`,
      { sw: SW_OUTLINE, stroke: INK }
    ),
    svgPath(
      `M${num(cInTop.x)},${num(cInTop.y)} A${num(rCorneaIn)},${num(rCorneaIn)} 0 0 1 ${num(cInBot.x)},${num(cInBot.y)}`,
      { sw: SW_HAIR, stroke: MUTED, dash: DASH_FINE }
    ),
    svgSquareLink(sShaft, sHorn, 9.5, {
      fill: INK,
      stroke: INK,
      sw: SW_OUTLINE,
    }),
    svgPivot(sShaft.x, sShaft.y, 4.6),
    svgLine(sHorn.x, sHorn.y, sLug.x, sLug.y, {
      sw: 5,
      stroke: INK,
      cap: "round",
    }),
    svgLine(sHorn.x, sHorn.y, sLug.x, sLug.y, {
      sw: 2,
      stroke: SURFACE,
      cap: "round",
    }),
    svgCircle(sHorn.x, sHorn.y, 4.6, {
      sw: SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
    }),
    svgCircle(sHorn.x, sHorn.y, 1.7, { sw: 0, fill: INK, stroke: "none" }),
    svgCircle(sLug.x, sLug.y, 4.8, {
      sw: SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
    }),
    svgCircle(sLug.x, sLug.y, 1.8, { sw: 0, fill: INK, stroke: "none" }),
    svgLine(gazeOrigin.x, gazeOrigin.y, dragPt.x, dragPt.y, {
      sw: 1.6,
      stroke: st.irisOccluded ? ACCENT : INK,
      dash: DASH_HIDDEN,
      markerEnd: st.irisOccluded ? IDS.arrowAccent : IDS.arrow,
    }),
    svgDragHandle(dragPt.x, dragPt.y, 12, { accent: st.irisOccluded }),
    svgPath(upperLidD, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgPath(upperLidD, {
      sw: SW_OUTLINE,
      fill: `url(#${upperOccluding ? IDS.hatchFault : IDS.hatch135})`,
      stroke: upperOccluding ? ACCENT : INK,
    }),
    svgPath(lowerLidD, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgPath(lowerLidD, {
      sw: SW_OUTLINE,
      fill: `url(#${lowerOccluding ? IDS.hatchFault : IDS.hatch135})`,
      stroke: lowerOccluding ? ACCENT : INK,
    })
  );

  if (st.irisOccluded) {
    const rMid = (rEye + rLidIn) / 2;

    if (st.pitchDeg > 0) {
      parts.push(
        ...renderOcclusionArc(rMid, st.upperLidA0Deg, angOpenOut + st.pitchDeg)
      );
    } else {
      parts.push(
        ...renderOcclusionArc(
          rMid,
          -angOpenOut + st.pitchDeg,
          st.lowerLidA1Deg - 360
        )
      );
    }
  }

  parts.push(svgPivot(CX, CY, 7.2, { crosshair: 12.5 }));

  return parts;
};

const pickUpperLidLabel = (st: ConcentricState): string => {
  if (st.blinkFrac > 0.05) {
    return `BLINKING: ${num(st.visibleIrisPct, 0)}% IRIS VISIBLE`;
  }

  if (st.irisOccluded) {
    return `[!] LID OCCLUDES IRIS (${num(st.visibleIrisPct, 0)}%)`;
  }

  return `UPPER LID: ${signedNum(st.upperLidPitchDeg, 1)}° (${num(st.visibleIrisPct, 0)}% VIS)`;
};

const gazeHintY = (pitchDeg: number, dragY: number): number =>
  pitchDeg < -6 ? dragY - 22 : dragY + 20;

const renderCalloutsLayer = (ctx: ConcentricRenderCtx): string[] => {
  const { st, rEye, rLidIn, rLidOut, m2KeepOutPx } = ctx;
  const { sShaft, sHorn, sLug, pOBot, dragPt, scleraStroke } = ctx;
  const sx = 38;
  const swBox = 118;

  const angLugToHorn =
    ((radToDeg(Math.atan2(-(sHorn.y - sLug.y), sHorn.x - sLug.x)) % 360) +
      360) %
    360;

  const angLugToO =
    ((radToDeg(Math.atan2(-(CY - sLug.y), CX - sLug.x)) % 360) + 360) % 360;

  const muDiff = (((angLugToO - angLugToHorn) % 360) + 360) % 360;
  const muS = muDiff <= 180 ? angLugToHorn : angLugToO;
  const muE = muDiff <= 180 ? angLugToO : angLugToHorn;
  const muStroke = st.muEffDeg < 25 ? ACCENT : INK;
  const muMidAng = muS + ((((muE - muS) % 360) + 360) % 360) / 2;
  const muLbl = polar(sLug.x, sLug.y, 32, muMidAng);
  const muTxt = `μ=${num(st.muEffDeg, 1)}°`;
  const muW = Math.ceil(muTxt.length * 9 * 0.63 + 10);

  const rodMidX = (sHorn.x + sLug.x) / 2;
  const rodMidY = Math.min(sHorn.y, sLug.y) - 18;
  const rodTxt = `M2 PUSHROD (${num(st.rodLengthMm, 1)} mm CONST)`;
  const rodW = Math.ceil(rodTxt.length * 9 * 0.62 + 8);

  const gazeTxt = `GAZE ${signedNum(st.pitchDeg, 0)}°`;
  const gazeW = Math.ceil(gazeTxt.length * 9.5 * 0.62 + 8);
  const rPt = polar(CX, CY, rEye, 212);
  const rMid = polar(CX, CY, rEye * 0.56, 212);
  const m2Pt = polar(CX, CY, m2KeepOutPx, 238);
  const gapAng = clamp(st.upperLidA1Deg - 8, 52, 108);
  const gapPt = polar(CX, CY, (rEye + rLidIn) / 2, gapAng);
  const lidTopAng = clamp((st.upperLidA0Deg + st.upperLidA1Deg) / 2, 24, 72);
  const lidTopPt = polar(CX, CY, rLidOut, lidTopAng);

  return [
    svgPath(circularArcPath(sLug.x, sLug.y, 17, muS, muE, true), {
      sw: 1.35,
      stroke: muStroke,
    }),
    svgRect(muLbl.x - muW / 2, muLbl.y - 9.5, muW, 14.5, {
      sw: SW_HAIR,
      fill: SURFACE,
      stroke: muStroke,
    }),
    svgText(muLbl.x, muLbl.y + 1.2, muTxt, {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: muStroke,
    }),
    `<rect x="${num(rodMidX - rodW / 2)}" y="${num(rodMidY - 10)}" width="${num(rodW)}" height="14" fill="${SURFACE}"/>`,
    svgText(rodMidX, rodMidY, rodTxt, {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: INK,
    }),
    `<rect x="${num(sx + swBox + 7)}" y="${num(sShaft.y - 7)}" width="66" height="14" fill="${SURFACE}"/>`,
    svgText(sx + swBox + 10, sShaft.y + 3.5, "10 MM HORN", {
      size: 9,
      weight: 700,
      anchor: "start",
      fill: INK,
    }),
    `<rect x="${num(dragPt.x + 15)}" y="${num(dragPt.y - 8.5)}" width="${num(gazeW)}" height="14" fill="${SURFACE}"/>`,
    svgText(dragPt.x + 18, dragPt.y + 2.5, gazeTxt, {
      size: 9.5,
      weight: 700,
      fill: st.irisOccluded ? ACCENT : INK,
    }),
    svgDragHint(dragPt.x + 16, gazeHintY(st.pitchDeg, dragPt.y), "DRAG GAZE", {
      anchor: "start",
      accent: st.irisOccluded,
      size: 9.5,
    }),
    svgLine(CX, CY, rPt.x, rPt.y, {
      sw: SW_THIN,
      stroke: scleraStroke,
      markerEnd: st.thinWall ? IDS.tickAccent : IDS.tick,
    }),
    `<rect x="${num(rMid.x - 21)}" y="${num(rMid.y - 8)}" width="42" height="14" fill="${SURFACE}"/>`,
    svgText(rMid.x, rMid.y + 2.5, `R${num(st.rEyeMm, 1)}`, {
      size: 9.2,
      weight: 700,
      anchor: "middle",
      fill: scleraStroke,
    }),
    svgHDim(
      CX - rEye,
      CX + rEye,
      368,
      CY + rLidOut + 8,
      `Ø${st.eyeOdMm}.0 mm (WALL ${num(st.wallMm, 1)})`,
      st.thinWall ? IDS.tickAccent : IDS.tick,
      { size: 9.2, stroke: scleraStroke, above: st.thinWall }
    ),
    svgLeader(
      m2Pt.x,
      m2Pt.y,
      290,
      336,
      -16,
      [
        {
          text: "M2 PIVOT BOSS + FASTENER ENVELOPE",
          size: 9.2,
          weight: 700,
          fill: st.thinWall ? ACCENT : INK,
        },
        {
          text: st.thinWall
            ? "Ø22.2 (R11.1) touches rIn → 0.9 mm wall!"
            : "Ø22.2 (R11.1) · +1.9 mm clear to rIn",
          size: 9,
          weight: st.thinWall ? 700 : 400,
          fill: st.thinWall ? ACCENT : MUTED,
        },
      ],
      { stroke: st.thinWall ? ACCENT : INK, lineStep: 13.5 }
    ),
    svgLeader(
      gapPt.x,
      gapPt.y,
      352,
      78,
      -18,
      [
        { text: "0.80 mm CONCENTRIC GAP", size: 9.2, weight: 700 },
        {
          text: st.thinWall ? "[!] THIN 0.9 MM WALL" : "2.0 MM FDM WALL · OK",
          size: 9,
          weight: st.thinWall ? 700 : 400,
          fill: st.thinWall ? ACCENT : MUTED,
        },
      ],
      { stroke: st.thinWall ? ACCENT : INK, lineStep: 13.5 }
    ),
    svgLeader(
      lidTopPt.x,
      lidTopPt.y,
      612,
      80,
      14,
      [
        {
          text: pickUpperLidLabel(st),
          size: 9.5,
          weight: 700,
          fill: st.irisOccluded ? ACCENT : INK,
        },
        {
          text: `R_lid = ${num(st.rLidInMm, 1)}..${num(st.rLidOutMm, 1)} mm (1.6 shell)`,
          size: 9,
          fill: MUTED,
        },
        {
          text:
            st.coupling === 0.75
              ? "0.75× coupled: tracks gaze smoothly"
              : "0× static: mannequin stare on pitch",
          size: 9,
          fill: st.irisOccluded ? ACCENT : MUTED,
        },
      ],
      { stroke: st.irisOccluded ? ACCENT : INK, lineStep: 14.5 }
    ),
    svgLeader(
      pOBot.x + 2,
      pOBot.y - 2,
      616,
      330,
      14,
      [
        { text: "FLUSH CORNEA + DEPTH STACK", size: 9.5, weight: 700 },
        {
          text: `Cornea R = R${num(st.rCorneaOutMm, 1)} (0.80 mm gap)`,
          size: 9,
          fill: INK,
        },
        {
          text: `Ø${num(st.irisDiaMm, 1)} mm concave iris (-2.2 mm)`,
          size: 9,
          fill: MUTED,
        },
      ],
      { lineStep: 14 }
    ),
  ];
};

const buildConcentricBanner = (
  st: ConcentricState
): NonNullable<BlueprintFrame["statusBanner"]> => {
  if (st.blinkFrac > 0.05) {
    return {
      tone: "ok",
      text: `LIVE BLINK SWEEP (${num(st.blinkFrac * 100, 0)}%): flush cornea maintains exact ${num(st.corneaGapMm, 2)} mm clearance to R_lid_in (${num(st.visibleIrisPct, 0)}% iris visible).`,
    };
  }

  if (st.irisOccluded && st.thinWall) {
    return {
      tone: "warn",
      text: `STATIC LID OCCLUDES IRIS (${num(st.visibleIrisPct, 0)}% visible) — MANNEQUIN STARE; 24 mm scale also pinches sclera wall to 0.9 mm around Ø22.2 mm M2 envelope.`,
    };
  }

  if (st.irisOccluded) {
    return {
      tone: "warn",
      text: `STATIC LID OCCLUDES IRIS (${num(st.visibleIrisPct, 0)}% visible) — MANNEQUIN STARE (enable 0.75× eyelid coupling so upper lid tracks gaze).`,
    };
  }

  if (st.thinWall) {
    return {
      tone: "warn",
      text: "24 MM SCALE WARNING: fixed Ø22.2 mm M2 pivot boss envelope pinches sclera wall to 0.9 mm — fragile for 0.4 mm FDM printing.",
    };
  }

  return {
    tone: "ok",
    text: `30 MM FDM SWEET SPOT: 2.0 mm sclera wall, exact 0.80 mm cornea/sclera gap, ${num(st.visibleIrisPct, 0)}% iris visible, μ = ${num(st.muEffDeg, 1)}°.`,
  };
};

export const concentricSectionSim: BlueprintSimDefinition = {
  kind: "concentric-section",
  viewBox: `0 0 ${VB_W} ${VB_H}`,
  defaultParams: {
    eyeOdMm: 30,
    pitchDeg: 0,
    coupling: 0.75,
    phase: 0,
    blinkAnim: 0,
    blinkFrac: 0,
  },
  controls: [
    {
      type: "toggle",
      id: "eyeOdMm",
      label: "Eyeball Scale",
      options: [
        { value: 30, label: "30 mm (FDM sweet spot)" },
        { value: 24, label: "24 mm (Human scale)" },
      ],
    },
    {
      type: "range",
      id: "pitchDeg",
      label: "Gaze Pitch",
      min: -20,
      max: 20,
      step: 1,
      unit: "°",
    },
    {
      type: "toggle",
      id: "coupling",
      label: "Eyelid Coupling",
      options: [
        { value: 0.75, label: "0.75× Coupled (Human)" },
        { value: 0, label: "0× Static (Mannequin)" },
      ],
    },
    {
      type: "action",
      id: "triggerBlink",
      label: "Blink (120 ms)",
    },
  ],
  hasPlayLoop: true,

  onAction(actionId, params) {
    if (actionId === "triggerBlink") {
      return {
        ...params,
        blinkAnim: BLINK_DURATION_S,
        blinkFrac: 0,
      };
    }

    if (actionId === "mannequin_stare") {
      return {
        ...params,
        coupling: 0,
        pitchDeg: 20,
        phase: Number(Math.asin(1).toFixed(4)),
        blinkAnim: 0,
        blinkFrac: 0,
      };
    }

    if (actionId === "scale_24mm_collapse") {
      return {
        ...params,
        eyeOdMm: 24,
        pitchDeg: 0,
        phase: 0,
        blinkAnim: 0,
        blinkFrac: 0,
      };
    }

    return params;
  },

  step(params, dtSeconds) {
    const dt = clamp(dtSeconds, 0, 0.25);
    const animRem = finiteOr(params.blinkAnim, 0);

    if (animRem > 0) {
      const nextRem = Math.max(0, animRem - dt);
      const elapsed = BLINK_DURATION_S - nextRem;

      const blinkFrac =
        nextRem <= 1e-6 ? 0 : Number(blinkProfileFrac(elapsed).toFixed(4));

      return {
        ...params,
        blinkAnim: Number(nextRem.toFixed(4)),
        blinkFrac,
      };
    }

    const phase = (finiteOr(params.phase, 0) + dt * 1.75) % (Math.PI * 2);
    const pitchDeg = Number((PITCH_MAX_DEG * Math.sin(phase)).toFixed(2));

    return {
      ...params,
      pitchDeg,
      phase,
      blinkFrac: 0,
    };
  },

  onPointerDrag(x, y, params) {
    const dx = Math.max(x - CX, 10);
    const dy = -(y - CY);

    const deg = clamp(
      radToDeg(Math.atan2(dy, dx)),
      -PITCH_MAX_DEG,
      PITCH_MAX_DEG
    );

    const rounded = Math.round(deg);

    return {
      ...params,
      pitchDeg: rounded,
      phase: Number(
        Math.asin(clamp(rounded / PITCH_MAX_DEG, -1, 1)).toFixed(4)
      ),
    };
  },

  render(params): BlueprintFrame {
    const st = solveConcentricSection(
      finiteOr(params.eyeOdMm, 30),
      finiteOr(params.pitchDeg, 0),
      finiteOr(params.coupling, 0.75),
      finiteOr(params.blinkFrac, 0)
    );

    const rEye = st.rEyeMm * SCALE;
    const rLidOut = st.rLidOutMm * SCALE;

    const ctx: ConcentricRenderCtx = {
      st,
      rEye,
      rIn: st.rInMm * SCALE,
      rLidIn: st.rLidInMm * SCALE,
      rLidOut,
      irisR: (st.irisDiaMm / 2) * SCALE,
      m2KeepOutPx: st.m2EnvelopeRMm * SCALE,
      sShaft: mmToScreen(st.servoShaftMm),
      sHorn: mmToScreen(st.hornTipMm),
      sLug: mmToScreen(st.lugPtMm),
      pOBot: polar(CX, CY, rEye, -st.irisHalfDeg + st.pitchDeg),
      dragPt: polar(CX, CY, rLidOut + 64, st.pitchDeg),
      scleraStroke: st.thinWall ? ACCENT : INK,
    };

    const parts = [
      ...renderCrossSectionLayer(ctx),
      ...renderCalloutsLayer(ctx),
    ];

    const readouts: readonly BlueprintReadout[] = [
      {
        id: "gazePitch",
        label: "Gaze Pitch",
        value: `${signedNum(st.pitchDeg, 1)}°`,
      },
      {
        id: "upperLidPitch",
        label: "Upper Lid",
        value:
          st.blinkFrac > 0.05
            ? `BLINK (${num(st.blinkFrac * 100, 0)}%)`
            : `${signedNum(st.upperLidPitchDeg, 1)}°`,
        tone: st.irisOccluded ? "warn" : "normal",
      },
      {
        id: "visibleIris",
        label: "Visible Iris",
        value: `${num(st.visibleIrisPct, 1)}%`,
        tone: st.irisOccluded ? "warn" : "normal",
      },
      {
        id: "scleraWall",
        label: "Sclera Wall",
        value: st.thinWall ? "0.9 mm (thin)" : "2.0 mm",
        tone: st.thinWall ? "warn" : "normal",
      },
      {
        id: "corneaGap",
        label: "Cornea / Sclera Gap",
        value: `${num(st.corneaGapMm, 2)} / ${num(st.scleraGapMm, 2)} mm`,
      },
      {
        id: "pushrodMu",
        label: "Pushrod μ (135° lug)",
        value: `${num(st.muEffDeg, 1)}° (L=${num(st.actualRodLengthMm, 1)} mm)`,
        tone: st.muEffDeg < 25 ? "warn" : "normal",
      },
    ];

    return {
      svgInner: parts.join("\n"),
      readouts,
      statusBanner: buildConcentricBanner(st),
    };
  },
};
