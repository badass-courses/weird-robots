import {
  ACCENT,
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
  finiteOr,
  INK,
  MUTED,
  num,
  pointToSegmentDistance,
  polar,
  radToDeg,
  RULE_STRONG,
  signedNum,
  SURFACE,
  svgCircle,
  svgDragHandle,
  svgDragHint,
  svgGroundStrip,
  svgHDim,
  svgImpactCross,
  svgLeader,
  svgLine,
  svgPath,
  svgPivot,
  svgRect,
  svgSpecBox,
  svgSquareLink,
  svgText,
  svgVDim,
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

const BALL_R = 20;

const WINDOW_R = 17;

const FACEPLATE_W = 100;

const FACEPLATE_THICK = 2.8;

const SETBACK_MM = 16;

const L_HAND = 30;

const L_ROD = 54;

const TILLER_MIN_MM = 22;

const TILLER_MAX_MM = 40;

const STRAW_OD = 6;

const STRAW_R = STRAW_OD / 2;

const LEVER_MAX_DEG = 35;

const IRIS_R = 7;

const PUPIL_R = 2.8;

export const IRIS_WINDOW_OCCLUSION_DEG =
  radToDeg(Math.asin(WINDOW_R / BALL_R)) - radToDeg(Math.asin(IRIS_R / BALL_R));

const VB_W = 880;

const VB_H = 420;

const O1X = 276;

const O1Y = 186;

const SCALE = 3.35;

const IDS = defIdsFor("he");

export interface HandEyeSolution {
  readonly leverDeg: number;
  readonly tillerMm: number;
  readonly o2Mode: 0 | 1;
  readonly closed: boolean;
  readonly O1: Point;
  readonly O2: Point;
  readonly P1: Point;
  readonly P2: Point;
  readonly eyeYawDeg: number;
  readonly neutralYawDeg: number;
  readonly ratio: number;
  readonly instantRatio: number;
  readonly nominalRatio: number;
  readonly muDeg: number;
  readonly muEffDeg: number;
  readonly centerlineClearMm: number;
  readonly edgeClearMm: number;
  readonly closestOnRod: Point;
  readonly tangentOnBall: Point;
  readonly rimClearMm: number;
  readonly irisWindowOccluded: boolean;
}

interface CoreSolve {
  readonly O2: Point;
  readonly P1: Point;
  readonly P2: Point;
  readonly eyeYawDeg: number;
  readonly muDeg: number;
  readonly muEffDeg: number;
  readonly centerlineClearMm: number;
  readonly edgeClearMm: number;
  readonly closestOnRod: Point;
  readonly tangentOnBall: Point;
}

interface HandEyeRenderCtx {
  readonly sol: HandEyeSolution;
  readonly sO1: Point;
  readonly sO2: Point;
  readonly sP1: Point;
  readonly sP2: Point;
  readonly sClosest: Point;
  readonly sTangent: Point;
  readonly contact: boolean;
  readonly tight: boolean;
  readonly scraping: boolean;
  readonly rBallPx: number;
  readonly fpBackY: number;
  readonly fpFrontY: number;
  readonly fpLeftX: number;
  readonly winLeftX: number;
  readonly winRightX: number;
  readonly fpSideW: number;
}

const pickRearIntersection = (pts: readonly Point[]): Point | null => {
  const [first, second] = pts;

  if (first === undefined) {
    return null;
  }

  if (second === undefined) {
    return first;
  }

  return first.y >= second.y ? first : second;
};

const solveCore = (
  leverDeg: number,
  tillerMm: number,
  o2Mode: 0 | 1
): CoreSolve | null => {
  const O1: Point = { x: 0, y: 0 };
  const O2: Point = { x: L_ROD, y: o2Mode === 1 ? tillerMm - L_HAND : 0 };
  const rad = degToRad(leverDeg);

  const P2: Point = {
    x: O2.x - L_HAND * Math.sin(rad),
    y: O2.y + L_HAND * Math.cos(rad),
  };

  const P1 = pickRearIntersection(circleIntersections(O1, tillerMm, P2, L_ROD));

  if (P1 === null) {
    return null;
  }

  const eyeYawDeg = radToDeg(Math.atan2(-P1.x, P1.y));
  const d = Math.hypot(P2.x, P2.y);

  const cosMu = clamp(
    (tillerMm * tillerMm + L_ROD * L_ROD - d * d) / (2 * tillerMm * L_ROD),
    -1,
    1
  );

  const muDeg = radToDeg(Math.acos(cosMu));
  const muEffDeg = Math.min(muDeg, 180 - muDeg);
  const seg = pointToSegmentDistance(O1, P1, P2);
  const centerlineClearMm = seg.distance - BALL_R;
  const edgeClearMm = centerlineClearMm - STRAW_R;
  const cLen = Math.hypot(seg.closest.x, seg.closest.y);

  const tangentOnBall: Point =
    cLen > 1e-6
      ? {
          x: (seg.closest.x / cLen) * BALL_R,
          y: (seg.closest.y / cLen) * BALL_R,
        }
      : { x: 0, y: BALL_R };

  return {
    O2,
    P1,
    P2,
    eyeYawDeg,
    muDeg,
    muEffDeg,
    centerlineClearMm,
    edgeClearMm,
    closestOnRod: seg.closest,
    tangentOnBall,
  };
};

export const solveHandEye = (
  rawLeverDeg: number,
  rawTillerMm: number,
  rawO2Mode = 0
): HandEyeSolution => {
  const leverDeg = clamp(rawLeverDeg, -LEVER_MAX_DEG, LEVER_MAX_DEG);
  const tillerMm = clamp(rawTillerMm, TILLER_MIN_MM, TILLER_MAX_MM);
  const o2Mode: 0 | 1 = rawO2Mode >= 0.5 ? 1 : 0;
  const rimClearMm = Math.hypot(WINDOW_R, SETBACK_MM) - BALL_R;
  const nominalRatio = L_HAND / tillerMm;
  const core = solveCore(leverDeg, tillerMm, o2Mode);
  const neutral = solveCore(0, tillerMm, o2Mode);
  const neutralYawDeg = neutral?.eyeYawDeg ?? 0;

  if (core === null) {
    const O2: Point = { x: L_ROD, y: o2Mode === 1 ? tillerMm - L_HAND : 0 };
    const rad = degToRad(leverDeg);

    const P2: Point = {
      x: O2.x - L_HAND * Math.sin(rad),
      y: O2.y + L_HAND * Math.cos(rad),
    };

    return {
      leverDeg,
      tillerMm,
      o2Mode,
      closed: false,
      O1: { x: 0, y: 0 },
      O2,
      P1: { x: 0, y: tillerMm },
      P2,
      eyeYawDeg: 0,
      neutralYawDeg,
      ratio: nominalRatio,
      instantRatio: nominalRatio,
      nominalRatio,
      muDeg: 0,
      muEffDeg: 0,
      centerlineClearMm: -BALL_R,
      edgeClearMm: -BALL_R - STRAW_R,
      closestOnRod: { x: 0, y: 0 },
      tangentOnBall: { x: 0, y: BALL_R },
      rimClearMm,
      irisWindowOccluded: false,
    };
  }

  const h = 0.5;
  const lPlus = clamp(leverDeg + h, -LEVER_MAX_DEG, LEVER_MAX_DEG);
  const lMinus = clamp(leverDeg - h, -LEVER_MAX_DEG, LEVER_MAX_DEG);
  const sPlus = solveCore(lPlus, tillerMm, o2Mode);
  const sMinus = solveCore(lMinus, tillerMm, o2Mode);
  const dl = lPlus - lMinus;

  const instantRatio =
    sPlus !== null && sMinus !== null && dl > 1e-6
      ? (sPlus.eyeYawDeg - sMinus.eyeYawDeg) / dl
      : nominalRatio;

  const irisWindowOccluded =
    Math.abs(core.eyeYawDeg) > IRIS_WINDOW_OCCLUSION_DEG;

  return {
    leverDeg,
    tillerMm,
    o2Mode,
    closed: true,
    O1: { x: 0, y: 0 },
    O2: core.O2,
    P1: core.P1,
    P2: core.P2,
    eyeYawDeg: core.eyeYawDeg,
    neutralYawDeg,
    ratio: instantRatio,
    instantRatio,
    nominalRatio,
    muDeg: core.muDeg,
    muEffDeg: core.muEffDeg,
    centerlineClearMm: core.centerlineClearMm,
    edgeClearMm: core.edgeClearMm,
    closestOnRod: core.closestOnRod,
    tangentOnBall: core.tangentOnBall,
    rimClearMm,
    irisWindowOccluded,
  };
};

const toScreen = (p: Point): Point => ({
  x: O1X + p.x * SCALE,
  y: O1Y + p.y * SCALE,
});

const rotatePoint = (p: Point, yawDeg: number): Point => {
  const rad = degToRad(yawDeg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  return {
    x: p.x * c - p.y * s,
    y: p.x * s + p.y * c,
  };
};

const drawRotatedIris = (yawDeg: number, occluded: boolean): string => {
  const yIris = -Math.sqrt(BALL_R * BALL_R - IRIS_R * IRIS_R);
  const yPupil = -Math.sqrt(BALL_R * BALL_R - PUPIL_R * PUPIL_R);
  const iL = toScreen(rotatePoint({ x: -IRIS_R, y: yIris }, yawDeg));
  const iR = toScreen(rotatePoint({ x: IRIS_R, y: yIris }, yawDeg));
  const iCtrl = toScreen(rotatePoint({ x: 0, y: yIris + 3.2 }, yawDeg));
  const pL = toScreen(rotatePoint({ x: -PUPIL_R, y: yPupil }, yawDeg));
  const pR = toScreen(rotatePoint({ x: PUPIL_R, y: yPupil }, yawDeg));
  const pCtrl = toScreen(rotatePoint({ x: 0, y: yPupil + 2 }, yawDeg));
  const rPx = BALL_R * SCALE;

  const irisD = `M${num(iL.x)},${num(iL.y)} A${num(rPx)},${num(rPx)} 0 0 1 ${num(iR.x)},${num(iR.y)} Q${num(iCtrl.x)},${num(iCtrl.y)} ${num(iL.x)},${num(iL.y)} Z`;
  const pupilD = `M${num(pL.x)},${num(pL.y)} A${num(rPx)},${num(rPx)} 0 0 1 ${num(pR.x)},${num(pR.y)} Q${num(pCtrl.x)},${num(pCtrl.y)} ${num(pL.x)},${num(pL.y)} Z`;

  return [
    svgPath(irisD, {
      sw: SW_MED,
      fill: `url(#${occluded ? IDS.hatchFault : IDS.xhatch})`,
      stroke: occluded ? ACCENT : INK,
    }),
    svgPath(pupilD, { sw: SW_THIN, fill: INK, stroke: INK }),
  ].join("\n");
};

const strawOverlapInterval = (
  p1Mm: Point,
  p2Mm: Point
): readonly [number, number] | null => {
  const vx = p2Mm.x - p1Mm.x;
  const vy = p2Mm.y - p1Mm.y;
  const rHit = BALL_R + STRAW_R;
  const a = vx * vx + vy * vy;

  if (a < 1e-9) {
    return null;
  }

  const b = 2 * (p1Mm.x * vx + p1Mm.y * vy);
  const c = p1Mm.x * p1Mm.x + p1Mm.y * p1Mm.y - rHit * rHit;
  const disc = b * b - 4 * a * c;

  if (disc < 0) {
    return null;
  }

  const sq = Math.sqrt(disc);
  const t0 = clamp((-b - sq) / (2 * a), 0, 1);
  const t1 = clamp((-b + sq) / (2 * a), 0, 1);

  if (t1 - t0 < 1e-4) {
    return null;
  }

  return [t0, t1];
};

const drawStrawTube = (
  p1Screen: Point,
  p2Screen: Point,
  p1Mm: Point,
  p2Mm: Point,
  contact: boolean
): string => {
  const dx = p2Screen.x - p1Screen.x;
  const dy = p2Screen.y - p1Screen.y;
  const len = Math.hypot(dx, dy);

  if (len < 1e-6) {
    return "";
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const outerHw = STRAW_R * SCALE;
  const innerHw = (STRAW_R - 0.85) * SCALE;
  const ov = 3.5;
  const a: Point = { x: p1Screen.x - ux * ov, y: p1Screen.y - uy * ov };
  const b: Point = { x: p2Screen.x + ux * ov, y: p2Screen.y + uy * ov };

  const outerPts: readonly Point[] = [
    { x: a.x + nx * outerHw, y: a.y + ny * outerHw },
    { x: b.x + nx * outerHw, y: b.y + ny * outerHw },
    { x: b.x - nx * outerHw, y: b.y - ny * outerHw },
    { x: a.x - nx * outerHw, y: a.y - ny * outerHw },
  ];

  const dOuter = `M${outerPts.map((pt) => `${num(pt.x)},${num(pt.y)}`).join(" L")} Z`;
  const stroke = contact ? ACCENT : INK;

  const out: string[] = [
    svgPath(dOuter, { sw: SW_OUTLINE, fill: SURFACE, stroke }),
  ];

  if (contact) {
    const overlap = strawOverlapInterval(p1Mm, p2Mm);

    if (overlap !== null) {
      const [t0, t1] = overlap;
      const q0: Point = { x: p1Screen.x + dx * t0, y: p1Screen.y + dy * t0 };
      const q1: Point = { x: p1Screen.x + dx * t1, y: p1Screen.y + dy * t1 };

      const penPts: readonly Point[] = [
        { x: q0.x + nx * outerHw, y: q0.y + ny * outerHw },
        { x: q1.x + nx * outerHw, y: q1.y + ny * outerHw },
        { x: q1.x - nx * outerHw, y: q1.y - ny * outerHw },
        { x: q0.x - nx * outerHw, y: q0.y - ny * outerHw },
      ];

      const dPen = `M${penPts.map((pt) => `${num(pt.x)},${num(pt.y)}`).join(" L")} Z`;

      out.push(
        svgPath(dPen, {
          sw: SW_OUTLINE,
          fill: `url(#${IDS.hatchFault})`,
          stroke: INK,
          dash: "4 2.5",
        })
      );
    }
  }

  out.push(
    svgLine(
      a.x + nx * innerHw,
      a.y + ny * innerHw,
      b.x + nx * innerHw,
      b.y + ny * innerHw,
      { sw: SW_HAIR, stroke: contact ? ACCENT : MUTED }
    ),
    svgLine(
      a.x - nx * innerHw,
      a.y - ny * innerHw,
      b.x - nx * innerHw,
      b.y - ny * innerHw,
      { sw: SW_HAIR, stroke: contact ? ACCENT : MUTED }
    ),
    svgLine(p1Screen.x, p1Screen.y, p2Screen.x, p2Screen.y, {
      sw: SW_HAIR,
      stroke: contact ? ACCENT : RULE_STRONG,
      dash: DASH_CENTRE,
    })
  );

  return out.join("\n");
};

const renderMechanismLayer = (ctx: HandEyeRenderCtx): string[] => {
  const { sol, sO1, sO2, sP1, sP2, sClosest, sTangent } = ctx;
  const { contact, scraping, rBallPx, fpBackY, fpFrontY } = ctx;
  const { fpLeftX, winLeftX, winRightX, fpSideW } = ctx;
  const gazeArcR = rBallPx + 22;
  const gazeMathDeg = 90 - sol.eyeYawDeg;
  const gazeStart = polar(sO1.x, sO1.y, rBallPx + 2, gazeMathDeg);
  const gazeEnd = polar(sO1.x, sO1.y, rBallPx + 30, gazeMathDeg);

  const tillerTailBack = toScreen(
    rotatePoint({ x: 0, y: BALL_R }, sol.eyeYawDeg)
  );

  const glueA = toScreen(rotatePoint({ x: -7, y: BALL_R - 1 }, sol.eyeYawDeg));
  const glueB = toScreen(rotatePoint({ x: 7, y: BALL_R - 1 }, sol.eyeYawDeg));

  const glueC = toScreen(
    rotatePoint({ x: 3.2, y: BALL_R + 4.5 }, sol.eyeYawDeg)
  );

  const glueD = toScreen(
    rotatePoint({ x: -3.2, y: BALL_R + 4.5 }, sol.eyeYawDeg)
  );

  const padX = sO2.x + 15;
  const clrStroke = scraping ? ACCENT : INK;

  const parts: string[] = [
    defsBlock(IDS),
    blueprintFrame({
      w: VB_W,
      h: VB_H,
      ids: IDS,
      badge: "SIM 02",
      title: "HAND-DRIVEN EYE · TOP-DOWN 4-BAR YAW LINKAGE (X–Y PLANE)",
      rightTag: `Ø40 BALL · Ø34 WINDOW · ${sol.o2Mode === 0 ? "FIXED O2" : "RE-CENTERED O2"}`,
    }),
    svgPath(circularArcPath(sO1.x, sO1.y, gazeArcR, 55, 125, true), {
      sw: SW_THIN,
      stroke: MUTED,
      markerStart: IDS.arrowMuted,
      markerEnd: IDS.arrowMuted,
    }),
    svgText(sO1.x, sO1.y - gazeArcR - 12, "GAZE ±35° (TOP VIEW · +Y FRONT)", {
      size: 9.2,
      weight: 700,
      anchor: "middle",
      fill: INK,
    }),
    svgLine(gazeStart.x, gazeStart.y, gazeEnd.x, gazeEnd.y, {
      sw: 1.8,
      stroke: sol.irisWindowOccluded ? ACCENT : INK,
      markerEnd: sol.irisWindowOccluded ? IDS.arrowAccent : IDS.arrow,
    }),
    svgGroundStrip(
      fpLeftX,
      fpFrontY,
      fpSideW,
      FACEPLATE_THICK * SCALE,
      IDS.hatch45
    ),
    svgGroundStrip(
      winRightX,
      fpFrontY,
      fpSideW,
      FACEPLATE_THICK * SCALE,
      IDS.hatch45
    ),
    svgLine(winLeftX, fpFrontY, winLeftX, fpBackY, {
      sw: SW_OUTLINE,
      stroke: sol.irisWindowOccluded && sol.eyeYawDeg < 0 ? ACCENT : INK,
    }),
    svgLine(winRightX, fpFrontY, winRightX, fpBackY, {
      sw: SW_OUTLINE,
      stroke: sol.irisWindowOccluded && sol.eyeYawDeg > 0 ? ACCENT : INK,
    }),
    svgVDim(fpLeftX - 18, fpBackY, O1Y, fpLeftX, "16 mm", IDS.tick, {
      size: 9.2,
    }),
    svgHDim(winLeftX, winRightX, fpFrontY - 12, fpFrontY, "Ø34", IDS.tick, {
      size: 9.2,
    }),
    svgLine(fpLeftX - 6, O1Y, sO2.x + 28, O1Y, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(O1X, fpFrontY - 4, O1X, O1Y + sol.tillerMm * SCALE + 20, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgPath(
      `M${num(glueA.x)},${num(glueA.y)} L${num(glueB.x)},${num(glueB.y)} L${num(glueC.x)},${num(glueC.y)} L${num(glueD.x)},${num(glueD.y)} Z`,
      { sw: SW_THIN, fill: `url(#${IDS.xhatch})`, stroke: INK }
    ),
    svgSquareLink(tillerTailBack, sP1, 13, {
      fill: SURFACE,
      stroke: INK,
      sw: SW_OUTLINE,
      overhang: 7,
    }),
    svgCircle(sO1.x, sO1.y, rBallPx, {
      sw: SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
    }),
    drawRotatedIris(sol.eyeYawDeg, sol.irisWindowOccluded),
    svgPivot(sO1.x, sO1.y, 5),
    svgGroundStrip(padX, sO2.y - 18, 10, 36, IDS.hatch45),
    svgPath(
      `M${num(padX)},${num(sO2.y - 9)} L${num(sO2.x + 3)},${num(sO2.y - 5)} V${num(sO2.y + 5)} L${num(padX)},${num(sO2.y + 9)} Z`,
      { sw: SW_MED, fill: SURFACE, stroke: INK }
    ),
  ];

  for (const limDeg of [-LEVER_MAX_DEG, LEVER_MAX_DEG]) {
    const r = degToRad(limDeg);

    const gp = toScreen({
      x: sol.O2.x - L_HAND * Math.sin(r),
      y: sol.O2.y + L_HAND * Math.cos(r),
    });

    parts.push(
      svgLine(sO2.x, sO2.y, gp.x, gp.y, {
        sw: SW_THIN,
        stroke: RULE_STRONG,
        dash: DASH_HIDDEN,
      })
    );
  }

  parts.push(
    svgPath(
      circularArcPath(sO2.x, sO2.y, L_HAND * SCALE + 18, -125, -55, true),
      {
        sw: SW_THIN,
        stroke: MUTED,
        markerStart: IDS.arrowMuted,
        markerEnd: IDS.arrowMuted,
      }
    ),
    drawStrawTube(sP1, sP2, sol.P1, sol.P2, contact),
    svgLine(sTangent.x, sTangent.y, sClosest.x, sClosest.y, {
      sw: scraping ? 2.4 : 1.25,
      stroke: clrStroke,
      dash: scraping ? undefined : DASH_FINE,
    }),
    svgCircle(sClosest.x, sClosest.y, scraping ? 4 : 2.6, {
      sw: 1.4,
      fill: SURFACE,
      stroke: clrStroke,
    }),
    svgSquareLink(sO2, sP2, 13, { fill: INK, stroke: INK, sw: SW_OUTLINE }),
    svgPivot(sO2.x, sO2.y, 5),
    svgPivot(sP1.x, sP1.y, 4.4, { accent: scraping }),
    svgDragHandle(sP2.x, sP2.y, 13, { accent: scraping })
  );

  return parts;
};

const pickSpecTitle = (contact: boolean, occluded: boolean): string => {
  if (contact) {
    return "PUSHROD CONTACT · FAULT";
  }

  if (occluded) {
    return "IRIS WINDOW CLIP · WARN";
  }

  return "PARALLELOGRAM YAW · SPEC";
};

const renderMuOverlay = (ctx: HandEyeRenderCtx): string[] => {
  const { sol, sO1, sP1, sP2, sClosest } = ctx;

  if (!sol.closed) {
    return [];
  }

  const aToO1 = radToDeg(Math.atan2(-(sO1.y - sP1.y), sO1.x - sP1.x));
  const aToP2 = radToDeg(Math.atan2(-(sP2.y - sP1.y), sP2.x - sP1.x));
  const diff = (((aToO1 - aToP2) % 360) + 360) % 360;
  const muS = diff <= 180 ? aToP2 : aToO1;
  const muE = diff <= 180 ? aToO1 : aToP2;
  const muStroke = sol.muEffDeg < 35 ? ACCENT : INK;
  const muMid = muS + ((((muE - muS) % 360) + 360) % 360) / 2;
  let muLbl = polar(sP1.x, sP1.y, 34, muMid);

  if (Math.hypot(muLbl.x - sClosest.x, muLbl.y - sClosest.y) < 26) {
    muLbl = { x: sP1.x + 26, y: sP1.y - 24 };
  }

  const muTxt = `μ=${num(sol.muDeg, 1)}°`;
  const muW = Math.ceil(muTxt.length * 9.2 * 0.63 + 10);

  return [
    svgPath(circularArcPath(sP1.x, sP1.y, 19, muS, muE, true), {
      sw: 1.35,
      stroke: muStroke,
    }),
    svgRect(muLbl.x - muW / 2, muLbl.y - 9.5, muW, 14.5, {
      sw: SW_HAIR,
      fill: SURFACE,
      stroke: muStroke,
    }),
    svgText(muLbl.x, muLbl.y + 1.2, muTxt, {
      size: 9.2,
      weight: 700,
      anchor: "middle",
      fill: muStroke,
    }),
  ];
};

const renderTillerGuideBox = (
  sol: HandEyeSolution,
  contact: boolean
): string => {
  let shortFill = MUTED;

  if (sol.tillerMm <= 26) {
    shortFill = contact ? ACCENT : INK;
  }

  return svgSpecBox(
    578,
    222,
    272,
    "TILLER HOLES TO TEST (L2 = 22..40)",
    [
      {
        text: "25 mm alt hole (closer tiller)",
        bold: sol.tillerMm <= 26,
        fill: shortFill,
      },
      {
        text: "30 mm tiller (nominal bench hole)",
        bold: sol.tillerMm === 30,
        fill: sol.tillerMm === 30 ? INK : MUTED,
      },
      {
        text: "40 mm tiller (farther hole)",
        bold: sol.tillerMm >= 38,
        fill: sol.tillerMm >= 38 ? INK : MUTED,
      },
      {
        text: sol.irisWindowOccluded
          ? "Iris clips Ø34 window past ±37.7° yaw"
          : "Slide L2 & drag lever: watch ratio + gap",
        bold: sol.irisWindowOccluded,
        fill: sol.irisWindowOccluded ? ACCENT : MUTED,
      },
    ],
    { rowStep: 17 }
  );
};

const renderOverlayLayer = (ctx: HandEyeRenderCtx): string[] => {
  const { sol, sO1, sO2, sP2, sClosest, sTangent } = ctx;
  const { contact, scraping, fpBackY, fpFrontY, winLeftX, winRightX } = ctx;
  const parts: string[] = [];

  if (contact) {
    parts.push(svgImpactCross(sTangent.x, sTangent.y, 5.5));
  }

  if (sol.irisWindowOccluded) {
    const clipX = sol.eyeYawDeg > 0 ? winRightX : winLeftX;
    const clipBadgeX = sol.eyeYawDeg > 0 ? clipX + 68 : clipX - 68;
    const clipTxt = "IRIS CLIP >37.7°";
    const cw = Math.ceil(clipTxt.length * 9 * 0.63 + 10);

    parts.push(
      svgLine(clipX, fpFrontY - 4, clipX, fpBackY + 18, {
        sw: 2,
        stroke: ACCENT,
        dash: "3 2",
      }),
      svgImpactCross(clipX, fpBackY + 2, 4.8),
      svgRect(clipBadgeX - cw / 2, fpFrontY - 22, cw, 15, {
        sw: SW_THIN,
        fill: SURFACE,
        stroke: ACCENT,
      }),
      svgText(clipBadgeX, fpFrontY - 11.2, clipTxt, {
        size: 9,
        weight: 700,
        anchor: "middle",
        fill: ACCENT,
      })
    );
  }

  parts.push(...renderMuOverlay(ctx));

  const leadTarget = contact ? sTangent : sClosest;
  const faultState = contact || sol.irisWindowOccluded;

  parts.push(
    svgText(sO1.x - 16, sO1.y + 4, "O1", {
      size: 9.5,
      weight: 700,
      anchor: "end",
    }),
    svgText(sO2.x + 30, sO2.y + 4, "O2", {
      size: 9.5,
      weight: 700,
      anchor: "start",
    }),
    svgDragHint(sP2.x, Math.min(392, sP2.y + 29), "DRAG HAND LEVER", {
      anchor: "middle",
      accent: contact,
      size: 9.5,
    }),
    svgLeader(
      leadTarget.x,
      leadTarget.y,
      208,
      356,
      -12,
      [
        {
          text: contact ? "[!] STRAW HITS BALL" : "Ø6 STRAW-TO-BALL GAP",
          size: 9.2,
          weight: 700,
          fill: scraping ? ACCENT : INK,
        },
        {
          text: `Edge ${signedNum(sol.edgeClearMm, 2)} · CL ${signedNum(sol.centerlineClearMm, 2)} mm`,
          size: 9,
          fill: scraping ? ACCENT : MUTED,
        },
      ],
      { stroke: scraping ? ACCENT : INK, lineStep: 13.5 }
    ),
    svgSpecBox(
      578,
      62,
      272,
      pickSpecTitle(contact, sol.irisWindowOccluded),
      [
        {
          text: `Eye Yaw: ${signedNum(sol.eyeYawDeg, 1)}°  (Lever: ${signedNum(sol.leverDeg, 1)}°)`,
          bold: true,
          fill: sol.irisWindowOccluded ? ACCENT : INK,
        },
        {
          text: `Instant: ${num(sol.instantRatio, 2)}:1 · Small-ang: ${num(sol.nominalRatio, 2)}:1`,
          bold: true,
          fill: INK,
        },
        {
          text: `O2: ${sol.o2Mode === 0 ? "Fixed (+54,0)" : `Shift (+54,${signedNum(sol.O2.y, 0)})`} · Bias ${signedNum(sol.neutralYawDeg, 1)}°`,
          fill: MUTED,
        },
        {
          text: `Straw-to-Ball Edge: ${signedNum(sol.edgeClearMm, 2)} mm`,
          bold: scraping,
          fill: scraping ? ACCENT : INK,
        },
        {
          text: `Straw Centerline: ${signedNum(sol.centerlineClearMm, 2)} mm`,
          fill: MUTED,
        },
        {
          text: `Window Rim: +${num(sol.rimClearMm, 2)} mm · μ ${num(sol.muEffDeg, 1)}°`,
          fill: sol.muEffDeg < 35 ? ACCENT : MUTED,
        },
      ],
      { accentHeader: faultState, rowStep: 17.5 }
    ),
    renderTillerGuideBox(sol, contact)
  );

  return parts;
};

const pickTone = (
  isFault: boolean,
  isWarn: boolean
): NonNullable<BlueprintReadout["tone"]> => {
  if (isFault) {
    return "fault";
  }

  if (isWarn) {
    return "warn";
  }

  return "normal";
};

const buildHandEyeBanner = (
  sol: HandEyeSolution,
  contact: boolean,
  tight: boolean
): NonNullable<BlueprintFrame["statusBanner"]> => {
  if (!sol.closed) {
    return {
      tone: "fault",
      text: "LINKAGE BIND: pushrod cannot reach tiller pin at this combination.",
    };
  }

  if (contact && sol.irisWindowOccluded) {
    return {
      tone: "fault",
      text: `PUSHROD SCRAPES BALL (${signedNum(sol.edgeClearMm, 2)} mm edge) & IRIS CLIPS Ø34 WINDOW (${signedNum(sol.eyeYawDeg, 1)}° > ±37.7°).`,
    };
  }

  if (contact) {
    return {
      tone: "fault",
      text: `PUSHROD SCRAPES BALL: Ø6 mm straw edge clearance is ${signedNum(sol.edgeClearMm, 2)} mm — lengthen tiller toward 30 mm.`,
    };
  }

  if (sol.irisWindowOccluded) {
    return {
      tone: "warn",
      text: `IRIS WINDOW OCCLUSION: yaw ${signedNum(sol.eyeYawDeg, 1)}° exceeds ±37.7° — iris edge clips behind Ø34 mm faceplate window.`,
    };
  }

  if (tight) {
    return {
      tone: "warn",
      text: `TIGHT STRAW CLEARANCE (+${num(sol.edgeClearMm, 2)} mm edge): less than 0.50 mm margin to Ø40 mm ball.`,
    };
  }

  if (sol.muEffDeg < 35) {
    return {
      tone: "warn",
      text: `LOW TRANSMISSION ANGLE (μ = ${num(sol.muEffDeg, 1)}°): high side load on rear tiller brad.`,
    };
  }

  const biasNote =
    sol.o2Mode === 0 && Math.abs(sol.neutralYawDeg) >= 0.1
      ? ` (fixed O2 bias ${signedNum(sol.neutralYawDeg, 1)}°)`
      : "";

  return {
    tone: "ok",
    text: `CLEAN YAW LINKAGE: ${num(sol.instantRatio, 2)}:1 instant ratio, +${num(sol.edgeClearMm, 2)} mm straw edge gap, μ = ${num(sol.muEffDeg, 1)}°${biasNote}.`,
  };
};

export const handEyeSim: BlueprintSimDefinition = {
  kind: "hand-eye",
  viewBox: `0 0 ${VB_W} ${VB_H}`,
  defaultParams: {
    leverDeg: 15,
    tillerMm: 30,
    o2Mode: 0,
    phase: Number(Math.asin(15 / LEVER_MAX_DEG).toFixed(4)),
  },
  controls: [
    {
      type: "range",
      id: "leverDeg",
      label: "Hand Lever",
      min: -35,
      max: 35,
      step: 1,
      unit: "°",
    },
    {
      type: "range",
      id: "tillerMm",
      label: "Eye Tiller",
      min: TILLER_MIN_MM,
      max: TILLER_MAX_MM,
      step: 1,
      unit: " mm",
    },
    {
      type: "toggle",
      id: "o2Mode",
      label: "O2 Mount",
      options: [
        { value: 0, label: "Fixed O2 (bench)" },
        { value: 1, label: "Re-centered O2" },
      ],
    },
  ],
  hasPlayLoop: true,

  onAction(actionId, params) {
    if (actionId === "short_tiller_bind") {
      return {
        ...params,
        tillerMm: 22,
        leverDeg: 35,
        o2Mode: 0,
        phase: Number(Math.asin(1).toFixed(4)),
      };
    }

    return params;
  },

  step(params, dtSeconds) {
    const dt = clamp(dtSeconds, 0, 0.25);
    const phase = (finiteOr(params.phase, 0) + dt * 1.8) % (Math.PI * 2);
    const leverDeg = Number((LEVER_MAX_DEG * Math.sin(phase)).toFixed(2));

    return {
      ...params,
      leverDeg,
      phase,
    };
  },

  onPointerDrag(x, y, params) {
    const tillerMm = clamp(
      finiteOr(params.tillerMm, 30),
      TILLER_MIN_MM,
      TILLER_MAX_MM
    );

    const o2Mode: 0 | 1 = finiteOr(params.o2Mode, 0) >= 0.5 ? 1 : 0;

    const o2Screen = toScreen({
      x: L_ROD,
      y: o2Mode === 1 ? tillerMm - L_HAND : 0,
    });

    const dx = x - o2Screen.x;
    const dy = y - o2Screen.y;

    if (Math.hypot(dx, dy) < 1e-6) {
      return params;
    }

    const deg = clamp(
      radToDeg(Math.atan2(-dx, dy)),
      -LEVER_MAX_DEG,
      LEVER_MAX_DEG
    );

    const rounded = Math.round(deg);

    return {
      ...params,
      leverDeg: rounded,
      phase: Number(
        Math.asin(clamp(rounded / LEVER_MAX_DEG, -1, 1)).toFixed(4)
      ),
    };
  },

  render(params): BlueprintFrame {
    const sol = solveHandEye(
      finiteOr(params.leverDeg, 15),
      finiteOr(params.tillerMm, 30),
      finiteOr(params.o2Mode, 0)
    );

    const contact = !sol.closed || sol.edgeClearMm <= 0;
    const tight = !contact && sol.edgeClearMm < 0.5;
    const scraping = contact || tight;
    const fpBackY = O1Y - SETBACK_MM * SCALE;

    const ctx: HandEyeRenderCtx = {
      sol,
      sO1: toScreen(sol.O1),
      sO2: toScreen(sol.O2),
      sP1: toScreen(sol.P1),
      sP2: toScreen(sol.P2),
      sClosest: toScreen(sol.closestOnRod),
      sTangent: toScreen(sol.tangentOnBall),
      contact,
      tight,
      scraping,
      rBallPx: BALL_R * SCALE,
      fpBackY,
      fpFrontY: fpBackY - FACEPLATE_THICK * SCALE,
      fpLeftX: O1X - (FACEPLATE_W / 2) * SCALE,
      winLeftX: O1X - WINDOW_R * SCALE,
      winRightX: O1X + WINDOW_R * SCALE,
      fpSideW: (FACEPLATE_W / 2 - WINDOW_R) * SCALE,
    };

    const parts = [...renderMechanismLayer(ctx), ...renderOverlayLayer(ctx)];

    const readouts: readonly BlueprintReadout[] = [
      {
        id: "leverDeg",
        label: "Hand Lever",
        value: `${signedNum(sol.leverDeg, 1)}°`,
      },
      {
        id: "eyeYawDeg",
        label: "Eye Yaw",
        value: sol.closed
          ? `${signedNum(sol.eyeYawDeg, 1)}°${sol.irisWindowOccluded ? " (CLIP)" : ""}`
          : "BIND",
        tone: pickTone(!sol.closed, sol.irisWindowOccluded),
      },
      {
        id: "ratio",
        label: "Ratio (inst / nom)",
        value: `${num(sol.instantRatio, 2)}:1 (nom ${num(sol.nominalRatio, 2)}:1)`,
      },
      {
        id: "clearance",
        label: "Straw-to-Ball Edge",
        value: `${signedNum(sol.edgeClearMm, 2)} mm`,
        tone: pickTone(contact, tight || sol.edgeClearMm < 1.2),
      },
      {
        id: "centerlineClear",
        label: "Straw Centerline",
        value: `${signedNum(sol.centerlineClearMm, 2)} mm`,
        tone: sol.centerlineClearMm <= 0 ? "fault" : "normal",
      },
      {
        id: "rimClear",
        label: "Window Rim",
        value: `+${num(sol.rimClearMm, 2)} mm`,
        tone: sol.irisWindowOccluded ? "warn" : "normal",
      },
      {
        id: "muDeg",
        label: "Transmission μ",
        value: `${num(sol.muEffDeg, 1)}°`,
        tone: pickTone(!sol.closed, sol.muEffDeg < 35),
      },
    ];

    return {
      svgInner: parts.join("\n"),
      readouts,
      statusBanner: buildHandEyeBanner(sol, contact, tight),
    };
  },
};
