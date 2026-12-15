import {
  ACCENT,
  blueprintFrame,
  circleIntersections,
  circularArcPath,
  clamp,
  DASH_CENTRE,
  DASH_FINE,
  DASH_HIDDEN,
  DASH_TRACE,
  defIdsFor,
  defsBlock,
  degToRad,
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

const L1_GROUND = 100;

const L3_COUPLER = 90;

const L4_ROCKER = 70;

const CRANK_MIN_MM = 20;

const CRANK_MAX_MM = 70;

const TRACE_DIST_MM = 60;

const EXTRA_HOLE_MM = 30;

const CRANK_SPEED_DEG_S = 90;

const VB_W = 880;

const VB_H = 440;

const AX = 276;

const AY = 232;

const SCALE = 1.72;

const IDS = defIdsFor("fb");

export interface FourBarSolution {
  readonly crankDeg: number;
  readonly crankMm: number;
  readonly locked: boolean;
  readonly lockLimitDeg: number | null;
  readonly lockSide: 1 | -1;
  readonly grashofMarginMm: number;
  readonly sPlusL: number;
  readonly pPlusQ: number;
  readonly B: Point;
  readonly BRequested: Point;
  readonly C: Point;
  readonly D: Point;
  readonly tracePoint: Point;
  readonly extraHolePoint: Point;
  readonly rockerDeg: number;
  readonly muDeg: number;
  readonly muEffDeg: number;
  readonly muMinDeg: number;
  readonly muMaxDeg: number;
  readonly omegaRatio: number;
  readonly overReachMm: number;
}

interface MuBounds {
  readonly muMinDeg: number;
  readonly muMaxDeg: number;
}

interface ValidAngleSolve {
  readonly B: Point;
  readonly C: Point;
  readonly rockerDeg: number;
  readonly muDeg: number;
}

interface SweepGeometry {
  readonly tracePath: string;
  readonly minRockerDeg: number;
  readonly maxRockerDeg: number;
  readonly cMinRocker: Point;
  readonly cMaxRocker: Point;
  readonly closedLoop: boolean;
}

interface GapLabelInfo {
  readonly x: number;
  readonly y: number;
  readonly txt: string;
}

interface FourBarRenderCtx {
  readonly sol: FourBarSolution;
  readonly sweep: SweepGeometry;
  readonly totalSwingDeg: number;
  readonly sA: Point;
  readonly sD: Point;
  readonly sB: Point;
  readonly sBReq: Point;
  readonly sC: Point;
  readonly sTrace: Point;
  readonly sExtra: Point;
  readonly sCMin: Point;
  readonly sCMax: Point;
  readonly inBradClearanceZone: boolean;
  readonly isPreInteraction: boolean;
  readonly baseY: number;
  readonly rSweepPx: number;
}

const normalizeDeg = (deg: number): number => {
  const m = deg % 360;

  return m < 0 ? m + 360 : m;
};

const toSignedDeg = (deg: number): number => {
  const n = normalizeDeg(deg);

  return n > 180 ? n - 360 : n;
};

const wrapAngleDiff = (raw: number): number => {
  if (raw > 180) {
    return raw - 360;
  }

  if (raw < -180) {
    return raw + 360;
  }

  return raw;
};

const lockupLimitDeg = (crankMm: number): number | null => {
  const maxReach = L3_COUPLER + L4_ROCKER;

  if (L1_GROUND + crankMm <= maxReach + 1e-9) {
    return null;
  }

  const cosLock = clamp(
    (L1_GROUND * L1_GROUND + crankMm * crankMm - maxReach * maxReach) /
      (2 * L1_GROUND * crankMm),
    -1,
    1
  );

  return radToDeg(Math.acos(cosLock));
};

const analyticalMuBounds = (crankMm: number): MuBounds => {
  const dMin = Math.abs(L1_GROUND - crankMm);

  const cosMuMin = clamp(
    (L3_COUPLER * L3_COUPLER + L4_ROCKER * L4_ROCKER - dMin * dMin) /
      (2 * L3_COUPLER * L4_ROCKER),
    -1,
    1
  );

  const muMinDeg = radToDeg(Math.acos(cosMuMin));
  const dMax = Math.min(L1_GROUND + crankMm, L3_COUPLER + L4_ROCKER);

  const cosMuMax = clamp(
    (L3_COUPLER * L3_COUPLER + L4_ROCKER * L4_ROCKER - dMax * dMax) /
      (2 * L3_COUPLER * L4_ROCKER),
    -1,
    1
  );

  const muMaxDeg = radToDeg(Math.acos(cosMuMax));

  return { muMinDeg, muMaxDeg };
};

const pickUpperIntersection = (pts: readonly Point[]): Point | null => {
  const [first, second] = pts;

  if (first === undefined) {
    return null;
  }

  if (second === undefined) {
    return first;
  }

  return first.y >= second.y ? first : second;
};

const solveAtValidAngle = (
  crankDeg: number,
  crankMm: number
): ValidAngleSolve | null => {
  const rad = degToRad(crankDeg);
  const B: Point = { x: crankMm * Math.cos(rad), y: crankMm * Math.sin(rad) };
  const D: Point = { x: L1_GROUND, y: 0 };
  const d = Math.hypot(D.x - B.x, D.y - B.y);

  const C = pickUpperIntersection(
    circleIntersections(B, L3_COUPLER, D, L4_ROCKER)
  );

  if (C === null) {
    return null;
  }

  const rockerDeg = normalizeDeg(radToDeg(Math.atan2(C.y - D.y, C.x - D.x)));

  const cosMu = clamp(
    (L3_COUPLER * L3_COUPLER + L4_ROCKER * L4_ROCKER - d * d) /
      (2 * L3_COUPLER * L4_ROCKER),
    -1,
    1
  );

  const muDeg = radToDeg(Math.acos(cosMu));

  return { B, C, rockerDeg, muDeg };
};

const computeOmegaRatio = (crankDeg: number, crankMm: number): number => {
  const h = 0.25;
  const sp = solveAtValidAngle(normalizeDeg(crankDeg + h), crankMm);
  const sm = solveAtValidAngle(normalizeDeg(crankDeg - h), crankMm);

  if (sp !== null && sm !== null) {
    return wrapAngleDiff(sp.rockerDeg - sm.rockerDeg) / (2 * h);
  }

  const s0 = solveAtValidAngle(crankDeg, crankMm);

  if (s0 === null) {
    return 0;
  }

  if (sp !== null) {
    return wrapAngleDiff(sp.rockerDeg - s0.rockerDeg) / h;
  }

  if (sm !== null) {
    return wrapAngleDiff(s0.rockerDeg - sm.rockerDeg) / h;
  }

  return 0;
};

export const solveFourBar = (
  rawCrankDeg: number,
  rawCrankMm: number,
  rawLockSide?: number
): FourBarSolution => {
  const crankDeg = normalizeDeg(rawCrankDeg);
  const crankMm = clamp(rawCrankMm, CRANK_MIN_MM, CRANK_MAX_MM);

  const sorted = [L1_GROUND, crankMm, L3_COUPLER, L4_ROCKER].toSorted(
    (a, b) => a - b
  );

  const sPlusL = (sorted[0] ?? 0) + (sorted[3] ?? 0);
  const pPlusQ = (sorted[1] ?? 0) + (sorted[2] ?? 0);
  const grashofMarginMm = pPlusQ - sPlusL;
  const lockLimit = lockupLimitDeg(crankMm);
  const { muMinDeg, muMaxDeg } = analyticalMuBounds(crankMm);

  const reqRad = degToRad(crankDeg);

  const BRequested: Point = {
    x: crankMm * Math.cos(reqRad),
    y: crankMm * Math.sin(reqRad),
  };

  const D: Point = { x: L1_GROUND, y: 0 };
  const dReq = Math.hypot(D.x - BRequested.x, D.y - BRequested.y);
  const maxReach = L3_COUPLER + L4_ROCKER;
  const minReach = Math.abs(L3_COUPLER - L4_ROCKER);

  const direct = solveAtValidAngle(crankDeg, crankMm);

  if (direct !== null) {
    const tTrace = TRACE_DIST_MM / L3_COUPLER;
    const tExtra = EXTRA_HOLE_MM / L3_COUPLER;
    const validSide: 1 | -1 = crankDeg <= 180 ? 1 : -1;
    const omegaRatio = computeOmegaRatio(crankDeg, crankMm);

    return {
      crankDeg,
      crankMm,
      locked: false,
      lockLimitDeg: lockLimit,
      lockSide: validSide,
      grashofMarginMm,
      sPlusL,
      pPlusQ,
      B: direct.B,
      BRequested,
      C: direct.C,
      D,
      tracePoint: {
        x: direct.B.x + (direct.C.x - direct.B.x) * tTrace,
        y: direct.B.y + (direct.C.y - direct.B.y) * tTrace,
      },
      extraHolePoint: {
        x: direct.B.x + (direct.C.x - direct.B.x) * tExtra,
        y: direct.B.y + (direct.C.y - direct.B.y) * tExtra,
      },
      rockerDeg: direct.rockerDeg,
      muDeg: direct.muDeg,
      muEffDeg: Math.min(direct.muDeg, 180 - direct.muDeg),
      muMinDeg,
      muMaxDeg,
      omegaRatio,
      overReachMm: 0,
    };
  }

  const limit = lockLimit ?? 151.045;
  const lockSide: 1 | -1 = (rawLockSide ?? 1) >= 0 ? 1 : -1;
  const boundaryDeg = lockSide >= 0 ? limit - 1e-4 : 360 - limit + 1e-4;
  const bRad = degToRad(boundaryDeg);

  const BLock: Point = {
    x: crankMm * Math.cos(bRad),
    y: crankMm * Math.sin(bRad),
  };

  const dx = D.x - BLock.x;
  const dy = D.y - BLock.y;
  const dLock = Math.hypot(dx, dy);

  const CLock: Point = {
    x: BLock.x + (dx / dLock) * L3_COUPLER,
    y: BLock.y + (dy / dLock) * L3_COUPLER,
  };

  const rockerDeg = normalizeDeg(
    radToDeg(Math.atan2(CLock.y - D.y, CLock.x - D.x))
  );

  const overReachMm = dReq > maxReach ? dReq - maxReach : minReach - dReq;
  const tTrace = TRACE_DIST_MM / L3_COUPLER;
  const tExtra = EXTRA_HOLE_MM / L3_COUPLER;

  return {
    crankDeg,
    crankMm,
    locked: true,
    lockLimitDeg: lockLimit,
    lockSide,
    grashofMarginMm,
    sPlusL,
    pPlusQ,
    B: BLock,
    BRequested,
    C: CLock,
    D,
    tracePoint: {
      x: BLock.x + (CLock.x - BLock.x) * tTrace,
      y: BLock.y + (CLock.y - BLock.y) * tTrace,
    },
    extraHolePoint: {
      x: BLock.x + (CLock.x - BLock.x) * tExtra,
      y: BLock.y + (CLock.y - BLock.y) * tExtra,
    },
    rockerDeg,
    muDeg: 180,
    muEffDeg: 0,
    muMinDeg,
    muMaxDeg,
    omegaRatio: 0,
    overReachMm: Math.max(overReachMm, 0),
  };
};

const toScreen = (p: Point): Point => ({
  x: AX + p.x * SCALE,
  y: AY - p.y * SCALE,
});

const computeSweepGeometry = (crankMm: number): SweepGeometry => {
  const lockLimit = lockupLimitDeg(crankMm);
  const closedLoop = lockLimit === null;
  const angles: number[] = [];

  if (closedLoop) {
    for (let deg = 0; deg < 360; deg += 3) {
      angles.push(deg);
    }
  } else {
    const lim = lockLimit - 0.05;

    for (let s = -lim; s <= lim; s += 3) {
      angles.push(normalizeDeg(s));
    }

    angles.push(normalizeDeg(lim));
  }

  const tracePts: Point[] = [];
  let minR = Number.POSITIVE_INFINITY;
  let maxR = Number.NEGATIVE_INFINITY;
  let cMin: Point = { x: L1_GROUND, y: L4_ROCKER };
  let cMax: Point = { x: L1_GROUND, y: L4_ROCKER };

  for (const deg of angles) {
    const sol = solveAtValidAngle(deg, crankMm);

    if (sol === null) {
      continue;
    }

    const t = TRACE_DIST_MM / L3_COUPLER;

    const tp: Point = {
      x: sol.B.x + (sol.C.x - sol.B.x) * t,
      y: sol.B.y + (sol.C.y - sol.B.y) * t,
    };

    tracePts.push(toScreen(tp));

    if (sol.rockerDeg < minR) {
      minR = sol.rockerDeg;
      cMin = sol.C;
    }

    if (sol.rockerDeg > maxR) {
      maxR = sol.rockerDeg;
      cMax = sol.C;
    }
  }

  if (closedLoop) {
    const psiExt = radToDeg(
      Math.acos(
        clamp(
          (L1_GROUND * L1_GROUND +
            L4_ROCKER * L4_ROCKER -
            (L3_COUPLER + crankMm) ** 2) /
            (2 * L1_GROUND * L4_ROCKER),
          -1,
          1
        )
      )
    );

    const psiFold = radToDeg(
      Math.acos(
        clamp(
          (L1_GROUND * L1_GROUND +
            L4_ROCKER * L4_ROCKER -
            (L3_COUPLER - crankMm) ** 2) /
            (2 * L1_GROUND * L4_ROCKER),
          -1,
          1
        )
      )
    );

    minR = 180 - psiExt;
    maxR = 180 - psiFold;
    cMin = {
      x: L1_GROUND + L4_ROCKER * Math.cos(degToRad(minR)),
      y: L4_ROCKER * Math.sin(degToRad(minR)),
    };
    cMax = {
      x: L1_GROUND + L4_ROCKER * Math.cos(degToRad(maxR)),
      y: L4_ROCKER * Math.sin(degToRad(maxR)),
    };
  }

  const tracePath =
    tracePts.length > 1
      ? `M${tracePts.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")}${closedLoop ? " Z" : ""}`
      : "";

  return {
    tracePath,
    minRockerDeg: minR,
    maxRockerDeg: maxR,
    cMinRocker: cMin,
    cMaxRocker: cMax,
    closedLoop,
  };
};

const SWEEP_20 = computeSweepGeometry(20);

const SWEEP_25 = computeSweepGeometry(25);

const SWEEP_30 = computeSweepGeometry(30);

const SWEEP_35 = computeSweepGeometry(35);

const SWEEP_40 = computeSweepGeometry(40);

const SWEEP_45 = computeSweepGeometry(45);

const SWEEP_50 = computeSweepGeometry(50);

const SWEEP_55 = computeSweepGeometry(55);

const SWEEP_60 = computeSweepGeometry(60);

const SWEEP_65 = computeSweepGeometry(65);

const SWEEP_70 = computeSweepGeometry(70);

const getSweepGeometry = (crankMm: number): SweepGeometry => {
  switch (crankMm) {
    case 20: {
      return SWEEP_20;
    }

    case 25: {
      return SWEEP_25;
    }

    case 30: {
      return SWEEP_30;
    }

    case 35: {
      return SWEEP_35;
    }

    case 40: {
      return SWEEP_40;
    }

    case 45: {
      return SWEEP_45;
    }

    case 50: {
      return SWEEP_50;
    }

    case 55: {
      return SWEEP_55;
    }

    case 60: {
      return SWEEP_60;
    }

    case 65: {
      return SWEEP_65;
    }

    case 70: {
      return SWEEP_70;
    }

    default: {
      return computeSweepGeometry(crankMm);
    }
  }
};

const groundBracket = (sx: number, sy: number, baseY: number): string =>
  svgPath(
    `M${num(sx - 8)},${num(baseY)} L${num(sx - 4.5)},${num(sy + 2)} H${num(sx + 4.5)} L${num(sx + 8)},${num(baseY)} Z`,
    { sw: SW_MED, fill: SURFACE, stroke: INK }
  );

const renderReferenceLayer = (ctx: FourBarRenderCtx): string[] => {
  const {
    sol,
    sweep,
    sA,
    sD,
    sCMin,
    sCMax,
    baseY,
    rSweepPx,
    isPreInteraction,
  } = ctx;

  const rCrankPx = sol.crankMm * SCALE;

  const parts: string[] = [
    defsBlock(IDS),
    blueprintFrame({
      w: VB_W,
      h: VB_H,
      ids: IDS,
      badge: "SIM 01",
      title: "FOUR-BAR CRANK-ROCKER · GRASHOF KINEMATICS & COUPLER TRACE",
      rightTag: `L1=100 · L2=${num(sol.crankMm, 0)} · L3=90 · L4=70 MM`,
      bottomStrip: isPreInteraction
        ? "CRANK = SERVO HORN · COUPLER = PUSHROD · ROCKER = EYE ARM · SLIDE L2 CRANK LENGTH TO TEST LIMITS"
        : "CRANK = SERVO HORN · COUPLER = PUSHROD · ROCKER = EYE ARM · GRASHOF BOUNDARY AT L2 = 60 MM",
    }),
    svgCircle(sA.x, sA.y, rCrankPx, {
      sw: SW_THIN,
      fill: "none",
      stroke: RULE_STRONG,
      dash: DASH_FINE,
    }),
  ];

  const rTickIn = rCrankPx + 5;
  const rTickOut = rCrankPx + 10.5;

  for (let deg = 0; deg < 360; deg += 30) {
    const p0 = polar(sA.x, sA.y, rTickIn, deg);

    const p1 = polar(
      sA.x,
      sA.y,
      deg % 90 === 0 ? rTickOut + 2.5 : rTickOut,
      deg
    );

    const isInDeadZone =
      sol.lockLimitDeg !== null &&
      deg > sol.lockLimitDeg &&
      deg < 360 - sol.lockLimitDeg;

    parts.push(
      svgLine(p0.x, p0.y, p1.x, p1.y, {
        sw: deg % 90 === 0 ? SW_THIN : SW_HAIR,
        stroke: isInDeadZone ? ACCENT : RULE_STRONG,
      })
    );
  }

  if (sol.lockLimitDeg !== null) {
    const a0 = sol.lockLimitDeg;
    const a1 = 360 - sol.lockLimitDeg;

    parts.push(
      svgPath(circularArcPath(sA.x, sA.y, rCrankPx + 3.2, a0, a1, true), {
        sw: 1.4,
        stroke: INK,
        dash: "6 3",
      }),
      svgPath(circularArcPath(sA.x, sA.y, rCrankPx, a0, a1, true), {
        sw: 3,
        stroke: ACCENT,
        dash: "5 3",
      })
    );

    for (const lim of [a0, a1]) {
      const t0 = polar(sA.x, sA.y, rCrankPx - 6, lim);
      const t1 = polar(sA.x, sA.y, rCrankPx + 8, lim);

      parts.push(
        svgLine(t0.x, t0.y, t1.x, t1.y, { sw: SW_OUTLINE, stroke: INK })
      );
    }

    const lockLblX = Math.max(134, sA.x - rCrankPx - 16);
    const lockLblY = AY + 84;

    parts.push(
      svgRect(lockLblX - 104, lockLblY - 11.5, 108, 28, {
        sw: SW_THIN,
        fill: SURFACE,
        stroke: ACCENT,
        dash: "3 2",
      }),
      svgText(lockLblX - 50, lockLblY, "[!] LOCKUP ZONE", {
        size: 9.2,
        weight: 700,
        anchor: "middle",
        fill: ACCENT,
      }),
      svgText(lockLblX - 50, lockLblY + 12.5, `${num(a0, 1)}°–${num(a1, 1)}°`, {
        size: 9,
        weight: 700,
        anchor: "middle",
        fill: INK,
      })
    );
  }

  if (!isPreInteraction) {
    parts.push(
      svgLine(sD.x, sD.y, sCMin.x, sCMin.y, {
        sw: SW_THIN,
        stroke: MUTED,
        dash: DASH_HIDDEN,
      }),
      svgLine(sD.x, sD.y, sCMax.x, sCMax.y, {
        sw: SW_THIN,
        stroke: MUTED,
        dash: DASH_HIDDEN,
      }),
      svgPath(
        circularArcPath(
          sD.x,
          sD.y,
          rSweepPx,
          sweep.minRockerDeg,
          sweep.maxRockerDeg,
          true
        ),
        {
          sw: SW_MED,
          stroke: INK,
          markerStart: IDS.arrow,
          markerEnd: IDS.arrow,
        }
      )
    );
  }

  if (sweep.tracePath.length > 0) {
    parts.push(
      svgPath(sweep.tracePath, {
        sw: 1.5,
        stroke: sol.grashofMarginMm >= 0 ? INK : MUTED,
        dash: DASH_TRACE,
      })
    );
  }

  parts.push(
    svgLine(sA.x - 28, AY, sD.x + 32, AY, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgGroundStrip(sA.x - 18, baseY, sD.x - sA.x + 36, 9, IDS.hatch45, true),
    groundBracket(sA.x, sA.y, baseY),
    groundBracket(sD.x, sD.y, baseY),
    svgHDim(sA.x, sD.x, 381, baseY + 10, "L1 = 100.0 mm GROUND", IDS.tick, {
      size: 9.5,
    })
  );

  return parts;
};

interface LinksLayerResult {
  readonly parts: string[];
  readonly gapLabelInfo: GapLabelInfo | null;
}

const renderLinksLayer = (ctx: FourBarRenderCtx): LinksLayerResult => {
  const { sol, sA, sD, sB, sBReq, sC, sTrace, sExtra, inBradClearanceZone } =
    ctx;

  const parts: string[] = [
    svgSquareLink(sD, sC, 12, {
      fill: sol.locked ? `url(#${IDS.hatchAccent})` : SURFACE,
      stroke: sol.locked ? ACCENT : INK,
      sw: SW_OUTLINE,
    }),
  ];

  let gapLabelInfo: GapLabelInfo | null = null;

  if (sol.locked) {
    parts.push(
      svgSquareLink(sA, sBReq, 10, {
        fill: "none",
        stroke: INK,
        sw: SW_OUTLINE,
        dash: "6 3",
      }),
      svgSquareLink(sA, sBReq, 8, {
        fill: "none",
        stroke: ACCENT,
        sw: SW_THIN,
        dash: "3 3",
      })
    );

    const vx = sBReq.x - sD.x;
    const vy = sBReq.y - sD.y;
    const vLen = Math.hypot(vx, vy);
    const maxReachPx = (L3_COUPLER + L4_ROCKER) * SCALE;

    if (vLen > 1e-6) {
      const reachPt: Point = {
        x: sD.x + (vx / vLen) * maxReachPx,
        y: sD.y + (vy / vLen) * maxReachPx,
      };

      parts.push(
        svgLine(sBReq.x, sBReq.y, reachPt.x, reachPt.y, { sw: 4, stroke: INK }),
        svgLine(sBReq.x, sBReq.y, reachPt.x, reachPt.y, {
          sw: 2.2,
          stroke: ACCENT,
        })
      );
      gapLabelInfo = {
        x: Math.max(96, sBReq.x - 14),
        y: sBReq.y - 14,
        txt: `GAP +${num(sol.overReachMm, 1)} mm`,
      };
    }
  }

  parts.push(
    svgSquareLink(sA, sB, 12, {
      fill: sol.locked ? `url(#${IDS.hatchFault})` : INK,
      stroke: sol.locked ? ACCENT : INK,
      sw: SW_OUTLINE,
    }),
    svgSquareLink(sB, sC, 12, {
      fill: SURFACE,
      stroke: sol.locked ? ACCENT : INK,
      sw: SW_OUTLINE,
    }),
    svgCircle(sExtra.x, sExtra.y, 2.8, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: INK,
    }),
    svgCircle(sTrace.x, sTrace.y, 5.2, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: sol.locked ? ACCENT : INK,
    }),
    svgCircle(sTrace.x, sTrace.y, 2.2, {
      sw: 0,
      fill: sol.locked ? ACCENT : INK,
      stroke: "none",
    }),
    svgPivot(sA.x, sA.y, 5.2, { accent: inBradClearanceZone }),
    svgPivot(sD.x, sD.y, 5.2),
    svgPivot(sC.x, sC.y, 4.6, { accent: sol.locked }),
    svgDragHandle(sB.x, sB.y, 12.5, { accent: sol.locked })
  );

  if (sol.locked) {
    parts.push(svgImpactCross(sBReq.x, sBReq.y, 5.5));
  }

  return { parts, gapLabelInfo };
};

const pickSpecHeader = (isGrashof: boolean, isBoundary: boolean): string => {
  if (isGrashof) {
    return "GRASHOF CRANK-ROCKER · OK";
  }

  if (isBoundary) {
    return "CHANGE-POINT BOUNDARY · L2=60";
  }

  return "NON-GRASHOF · LOCKUP";
};

const formatMarginMode = (isGrashof: boolean, isBoundary: boolean): string => {
  if (isGrashof) {
    return "360° crank";
  }

  if (isBoundary) {
    return "collinear @ 180°";
  }

  return "stalls";
};

const formatVelDirection = (omegaRatio: number): string => {
  if (Math.abs(omegaRatio) < 0.05) {
    return "dead pt";
  }

  return omegaRatio > 0 ? "CCW" : "CW";
};

const renderTelemetryColumn = (ctx: FourBarRenderCtx): string[] => {
  const { sol, sweep, totalSwingDeg, isPreInteraction } = ctx;
  const isGrashof = sol.grashofMarginMm > 0;
  const isBoundary = Math.abs(sol.grashofMarginMm) < 1e-6;
  const velY = 186;
  const velW = 274;
  const velH = 82;
  const barX = 592;
  const barW = 242;
  const barMid = barX + barW / 2;
  const barTop = velY + 32;
  const barH = 12;
  const normVel = clamp(sol.omegaRatio, -1, 1);
  const fillW = Math.abs(normVel) * (barW / 2 - 1);

  const velReadoutTxt = sol.locked
    ? "LOCKED (0.00×)"
    : `${signedNum(sol.omegaRatio, 2)}× (${formatVelDirection(sol.omegaRatio)})`;

  const legY = 278;

  const parts: string[] = [
    svgSpecBox(
      576,
      60,
      274,
      pickSpecHeader(isGrashof, isBoundary),
      [
        {
          text: `s + l = ${num(sol.sPlusL, 0)} mm · p + q = ${num(sol.pPlusQ, 0)} mm`,
          bold: true,
          fill: sol.grashofMarginMm < 0 ? ACCENT : INK,
        },
        {
          text: `Margin: ${signedNum(sol.grashofMarginMm, 0)} mm (${formatMarginMode(isGrashof, isBoundary)})`,
          bold: sol.grashofMarginMm < 0,
          fill: sol.grashofMarginMm < 0 ? ACCENT : MUTED,
        },
        {
          text: isPreInteraction
            ? "Drag crank 360° to measure swing"
            : `Swing: ${num(totalSwingDeg, 2)}° (${num(sweep.minRockerDeg, 1)}°–${num(sweep.maxRockerDeg, 1)}°)`,
        },
        {
          text: `μ_min = ${num(sol.muMinDeg, 2)}° · μ_max = ${num(sol.muMaxDeg, 2)}°`,
          bold: true,
        },
        {
          text: sol.locked
            ? "Live μ: 180.0° (eff 0.0° LOCKED)"
            : `Live μ: ${num(sol.muDeg, 1)}° (eff ${num(sol.muEffDeg, 1)}°)`,
          fill: sol.locked || sol.muEffDeg < 35 ? ACCENT : MUTED,
        },
      ],
      { accentHeader: sol.grashofMarginMm < 0, rowStep: 16.5 }
    ),
    svgRect(576, velY, velW, velH, {
      sw: SW_MED,
      fill: SURFACE,
      stroke: INK,
    }),
    `<rect x="576" y="${num(velY)}" width="${num(velW)}" height="19" fill="${INK}"/>`,
    svgText(584, velY + 13.2, "ROCKER SPEED (ω_rocker / ω_crank)", {
      size: 9.2,
      weight: 700,
      fill: SURFACE,
    }),
    svgRect(barX, barTop, barW, barH, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: RULE_STRONG,
    }),
    svgLine(barMid, barTop - 3, barMid, barTop + barH + 3, {
      sw: SW_MED,
      stroke: INK,
    }),
  ];

  if (fillW > 0.5) {
    const fx = normVel >= 0 ? barMid : barMid - fillW;

    parts.push(
      `<rect x="${num(fx)}" y="${num(barTop + 1)}" width="${num(fillW)}" height="${num(barH - 2)}" fill="${sol.locked ? ACCENT : INK}"/>`
    );
  }

  parts.push(
    svgText(barX, barTop + 26, "-1.0×", {
      size: 9,
      anchor: "start",
      fill: MUTED,
    }),
    svgText(barMid, barTop + 26, "0", {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: INK,
    }),
    svgText(barX + barW, barTop + 26, "+1.0×", {
      size: 9,
      anchor: "end",
      fill: MUTED,
    }),
    svgText(584, velY + 74, `Live ratio: ${velReadoutTxt}`, {
      size: 9.2,
      weight: 700,
      fill: sol.locked ? ACCENT : INK,
    }),
    svgRect(576, legY, 274, 86, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: RULE_STRONG,
    }),
    svgText(586, legY + 16, "LINK LEGEND", {
      size: 9.2,
      weight: 700,
      fill: INK,
    }),
    svgLine(586, legY + 31, 616, legY + 31, { sw: 5.5, stroke: INK }),
    svgText(624, legY + 34.5, `INPUT CRANK (L2 = ${num(sol.crankMm, 0)} mm)`, {
      size: 9.2,
      weight: 700,
    }),
    svgLine(586, legY + 49, 616, legY + 49, {
      sw: 2,
      stroke: INK,
      dash: DASH_TRACE,
    }),
    svgText(624, legY + 52.5, "PENCIL TRACE AT 60 MM", {
      size: 9,
      fill: MUTED,
    }),
    svgCircle(601, legY + 68, 5.5, {
      sw: 1.1,
      fill: "none",
      stroke: INK,
      dash: "2.5 2",
    }),
    svgCircle(601, legY + 68, 2, { sw: 0, fill: INK, stroke: "none" }),
    svgText(624, legY + 71.5, "DRAG HANDLE (CRANK PIN B)", {
      size: 9.2,
      weight: 700,
      fill: INK,
    })
  );

  return parts;
};

const renderOverlayAndTelemetry = (
  ctx: FourBarRenderCtx,
  gapLabelInfo: GapLabelInfo | null
): string[] => {
  const { sol, sweep, totalSwingDeg, sA, sD, sC, sTrace } = ctx;
  const { inBradClearanceZone, isPreInteraction, baseY, rSweepPx } = ctx;

  const swingMidDeg = clamp(
    (sweep.minRockerDeg + sweep.maxRockerDeg) / 2,
    72,
    126
  );

  const swingLbl = polar(sD.x, sD.y, rSweepPx + 20, swingMidDeg);

  const swingTxt = isPreInteraction
    ? "?° SWEEP"
    : `${num(totalSwingDeg, 2)}° SWEEP`;

  const swingW = Math.ceil(swingTxt.length * 9.2 * 0.63 + 10);

  const parts: string[] = [
    `<rect x="${num(swingLbl.x - swingW / 2)}" y="${num(swingLbl.y - 10.5)}" width="${num(swingW)}" height="14.5" fill="${SURFACE}"/>`,
    svgText(swingLbl.x, swingLbl.y, swingTxt, {
      size: 9.2,
      weight: 700,
      anchor: "middle",
      fill: INK,
    }),
  ];

  const angCB = normalizeDeg(
    radToDeg(Math.atan2(sol.B.y - sol.C.y, sol.B.x - sol.C.x))
  );

  const angCD = normalizeDeg(
    radToDeg(Math.atan2(sol.D.y - sol.C.y, sol.D.x - sol.C.x))
  );

  const muDiffCCW = normalizeDeg(angCD - angCB);
  const muStart = muDiffCCW <= 180 ? angCB : angCD;
  const muEnd = muDiffCCW <= 180 ? angCD : angCB;
  const muArcStroke = sol.locked || sol.muEffDeg < 35 ? ACCENT : INK;

  if (!sol.locked && sol.muDeg > 2 && sol.muDeg < 178) {
    const muMid = muStart + normalizeDeg(muEnd - muStart) / 2;
    const muLbl = polar(sC.x, sC.y, 42, muMid);
    const muTxt = `μ=${num(sol.muDeg, 1)}°`;
    const muW = Math.ceil(muTxt.length * 9.2 * 0.63 + 10);

    parts.push(
      svgPath(circularArcPath(sC.x, sC.y, 24, muStart, muEnd, true), {
        sw: 1.4,
        stroke: muArcStroke,
      }),
      svgRect(muLbl.x - muW / 2, muLbl.y - 9.5, muW, 14.5, {
        sw: SW_HAIR,
        fill: SURFACE,
        stroke: muArcStroke,
      }),
      svgText(muLbl.x, muLbl.y + 1.2, muTxt, {
        size: 9.2,
        weight: 700,
        anchor: "middle",
        fill: muArcStroke,
      })
    );
  }

  if (gapLabelInfo !== null) {
    const gw = Math.ceil(gapLabelInfo.txt.length * 9.5 * 0.63 + 10);

    parts.push(
      svgRect(gapLabelInfo.x - gw, gapLabelInfo.y - 10.5, gw, 15, {
        sw: SW_THIN,
        fill: SURFACE,
        stroke: ACCENT,
      }),
      svgText(gapLabelInfo.x - 5, gapLabelInfo.y, gapLabelInfo.txt, {
        size: 9.5,
        weight: 700,
        anchor: "end",
        fill: ACCENT,
      })
    );
  }

  parts.push(
    `<rect x="${num(sA.x - 42)}" y="${num(baseY + 11)}" width="44" height="14" fill="${SURFACE}"/>`,
    svgText(sA.x - 20, baseY + 21.5, "A (O2)", {
      size: 9.5,
      weight: 700,
      anchor: "middle",
    }),
    `<rect x="${num(sD.x - 2)}" y="${num(baseY + 11)}" width="44" height="14" fill="${SURFACE}"/>`,
    svgText(sD.x + 20, baseY + 21.5, "D (O4)", {
      size: 9.5,
      weight: 700,
      anchor: "middle",
    }),
    `<rect x="${num(sC.x + 9)}" y="${num(sC.y - 20)}" width="14" height="13" fill="${SURFACE}"/>`,
    svgText(sC.x + 12, sC.y - 10, "C", {
      size: 9.5,
      weight: 700,
      fill: sol.locked ? ACCENT : INK,
    }),
    svgDragHint(126, 378, "DRAG PIN B TO SPIN", {
      anchor: "middle",
      accent: sol.locked,
      size: 9.5,
    })
  );

  if (inBradClearanceZone) {
    parts.push(
      svgCircle(sA.x, sA.y, 16, {
        sw: 1.6,
        fill: "none",
        stroke: INK,
        dash: "4 2.5",
      }),
      svgCircle(sA.x, sA.y, 13.5, {
        sw: 1.4,
        fill: "none",
        stroke: ACCENT,
        dash: "3 2",
      }),
      svgLeader(
        sA.x - 10,
        sA.y - 10,
        208,
        82,
        -14,
        [
          {
            text: "COUPLER OVER PIVOT A",
            size: 9.2,
            weight: 700,
            fill: ACCENT,
          },
          { text: "INVERT LEFT BRAD", size: 9.2, weight: 700, fill: INK },
        ],
        { stroke: ACCENT, lineStep: 13.5 }
      )
    );
  } else {
    parts.push(
      svgLeader(
        sTrace.x,
        sTrace.y - 5,
        198,
        82,
        -14,
        [
          { text: "60 MM COUPLER TRACE", size: 9.5, weight: 700, fill: INK },
          {
            text:
              sol.lockLimitDeg === null
                ? "Closed loop (Grashof)"
                : `Open arc (locks ${num(sol.lockLimitDeg, 0)}°–${num(360 - sol.lockLimitDeg, 0)}°)`,
            size: 9,
            fill: MUTED,
          },
        ],
        { lineStep: 13.5 }
      )
    );
  }

  return [...parts, ...renderTelemetryColumn(ctx)];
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

const formatRockerReadout = (
  sol: FourBarSolution,
  totalSwingDeg: number,
  isPreInteraction: boolean
): string => {
  if (sol.locked) {
    return `LOCKED (${num(sol.rockerDeg, 1)}°)`;
  }

  if (isPreInteraction) {
    return `${num(sol.rockerDeg, 2)}° (Drag crank 360° to measure swing)`;
  }

  return `${num(sol.rockerDeg, 2)}° (${num(totalSwingDeg, 2)}° swing)`;
};

const buildFourBarBanner = (
  sol: FourBarSolution,
  totalSwingDeg: number,
  inBradClearanceZone: boolean,
  isBoundary: boolean,
  isPreInteraction: boolean
): NonNullable<BlueprintFrame["statusBanner"]> => {
  if (sol.locked) {
    return {
      tone: "fault",
      text: `GRASHOF LOCKUP: s + l (${num(sol.sPlusL, 0)} mm) > p + q (160 mm) — crank stalls at ${num(sol.lockLimitDeg ?? 151, 1)}°; ghost crank shows +${num(sol.overReachMm, 1)} mm over-reach.`,
    };
  }

  if (sol.grashofMarginMm < 0) {
    const lim = sol.lockLimitDeg ?? 151;

    return {
      tone: "warn",
      text: `NON-GRASHOF (${num(sol.crankMm, 0)} mm): margin ${signedNum(sol.grashofMarginMm, 0)} mm — locks between ${num(lim, 1)}° and ${num(360 - lim, 1)}° (raw μ_min = ${num(sol.muMinDeg, 2)}°).`,
    };
  }

  if (isBoundary) {
    return {
      tone: "warn",
      text: "GRASHOF CHANGE-POINT (60 mm): s + l = p + q = 160 mm — hits exact collinear toggle (μ = 180°) at 180°.",
    };
  }

  if (inBradClearanceZone) {
    return {
      tone: "warn",
      text: "COUPLER PASSES OVER PIVOT A — INVERT LEFT BRAD (head under ground strip).",
    };
  }

  return {
    tone: "ok",
    text: isPreInteraction
      ? `GRASHOF CRANK-ROCKER (L2 = ${num(sol.crankMm, 0)} mm): Drag crank 360° to measure swing · Slide L2 crank length to test limits.`
      : `GRASHOF CRANK-ROCKER (L2 = ${num(sol.crankMm, 0)} mm): full 360° rotation, ${num(totalSwingDeg, 2)}° swing, μ ∈ [${num(sol.muMinDeg, 2)}°, ${num(sol.muMaxDeg, 2)}°].`,
  };
};

export const fourBarSim: BlueprintSimDefinition = {
  kind: "four-bar",
  viewBox: `0 0 ${VB_W} ${VB_H}`,
  defaultParams: {
    crankDeg: 45,
    crankMm: 30,
    dir: 1,
    lockSide: 1,
  },
  controls: [
    {
      type: "range",
      id: "crankDeg",
      label: "Crank Angle",
      min: 0,
      max: 360,
      step: 1,
      unit: "°",
    },
    {
      type: "range",
      id: "crankMm",
      label: "Crank Length",
      min: CRANK_MIN_MM,
      max: CRANK_MAX_MM,
      step: 5,
      unit: " mm",
    },
    {
      type: "action",
      id: "trigger_deliberate_break",
      label: "Try 65 mm Crank",
    },
  ],
  hasPlayLoop: true,
  autoPlay: false,

  onAction(actionId, params) {
    if (
      actionId === "trigger_deliberate_break" ||
      actionId === "crank_65mm_lockup"
    ) {
      return {
        ...params,
        crankMm: 65,
        crankDeg: 180,
        lockSide: 1,
      };
    }

    return params;
  },

  step(params, dtSeconds) {
    const dt = clamp(dtSeconds, 0, 0.25);

    const crankMm = clamp(
      finiteOr(params.crankMm, 30),
      CRANK_MIN_MM,
      CRANK_MAX_MM
    );

    const crankDeg = normalizeDeg(finiteOr(params.crankDeg, 45));
    const lockLimit = lockupLimitDeg(crankMm);

    if (lockLimit === null) {
      const nextDeg = Number(
        normalizeDeg(crankDeg + CRANK_SPEED_DEG_S * dt).toFixed(2)
      );

      return {
        ...params,
        crankDeg: nextDeg,
        dir: 1,
        lockSide: nextDeg <= 180 ? 1 : -1,
      };
    }

    const limit = lockLimit - 0.5;
    let dir = finiteOr(params.dir, 1) >= 0 ? 1 : -1;
    let signed = toSignedDeg(crankDeg);

    if (signed > limit) {
      signed = limit;
      dir = -1;
    } else if (signed < -limit) {
      signed = -limit;
      dir = 1;
    } else {
      signed += dir * CRANK_SPEED_DEG_S * dt;

      if (signed >= limit) {
        signed = limit - (signed - limit);
        dir = -1;
      } else if (signed <= -limit) {
        signed = -limit + (-limit - signed);
        dir = 1;
      }

      signed = clamp(signed, -limit, limit);
    }

    return {
      ...params,
      crankDeg: Number(normalizeDeg(signed).toFixed(2)),
      dir,
      lockSide: signed >= 0 ? 1 : -1,
    };
  },

  onPointerDrag(x, y, params) {
    const dx = x - AX;
    const dy = -(y - AY);

    if (Math.hypot(dx, dy) < 1e-6) {
      return params;
    }

    const deg = Math.round(normalizeDeg(radToDeg(Math.atan2(dy, dx))));

    const crankMm = clamp(
      finiteOr(params.crankMm, 30),
      CRANK_MIN_MM,
      CRANK_MAX_MM
    );

    const prevLockSide = finiteOr(params.lockSide, 1) >= 0 ? 1 : -1;
    const check = solveFourBar(deg, crankMm, prevLockSide);
    let nextLockSide: 1 | -1 = prevLockSide;

    if (!check.locked) {
      nextLockSide = deg <= 180 ? 1 : -1;
    }

    return {
      ...params,
      crankDeg: deg,
      lockSide: nextLockSide,
    };
  },

  render(params): BlueprintFrame {
    const sol = solveFourBar(
      finiteOr(params.crankDeg, 45),
      finiteOr(params.crankMm, 30),
      finiteOr(params.lockSide, 1)
    );

    const sweep = getSweepGeometry(sol.crankMm);
    const totalSwingDeg = sweep.maxRockerDeg - sweep.minRockerDeg;
    const baseY = AY + 16;
    const rRockerPx = L4_ROCKER * SCALE;
    let rSweepPx = rRockerPx + 10;

    if (sweep.maxRockerDeg > 180) {
      const sinBelow = Math.sin(degToRad(sweep.maxRockerDeg - 180));

      if (sinBelow > 1e-4) {
        rSweepPx = clamp(Math.floor((baseY - AY - 4) / sinBelow), 34, rSweepPx);
      }
    }

    const inBradClearanceZone =
      sol.crankMm <= 35 && sol.crankDeg >= 185 && sol.crankDeg <= 215;

    const isPreInteraction =
      Math.abs(sol.crankMm - 30) < 1e-6 && Math.abs(sol.crankDeg - 45) < 1e-6;

    const ctx: FourBarRenderCtx = {
      sol,
      sweep,
      totalSwingDeg,
      sA: toScreen({ x: 0, y: 0 }),
      sD: toScreen(sol.D),
      sB: toScreen(sol.B),
      sBReq: toScreen(sol.BRequested),
      sC: toScreen(sol.C),
      sTrace: toScreen(sol.tracePoint),
      sExtra: toScreen(sol.extraHolePoint),
      sCMin: toScreen(sweep.cMinRocker),
      sCMax: toScreen(sweep.cMaxRocker),
      inBradClearanceZone,
      isPreInteraction,
      baseY,
      rSweepPx,
    };

    const refParts = renderReferenceLayer(ctx);
    const { parts: linkParts, gapLabelInfo } = renderLinksLayer(ctx);
    const overlayParts = renderOverlayAndTelemetry(ctx, gapLabelInfo);
    const isBoundary = Math.abs(sol.grashofMarginMm) < 1e-6;

    const readouts: readonly BlueprintReadout[] = [
      {
        id: "crankDeg",
        label: "Crank Angle",
        value: `${num(sol.crankDeg, 1)}°`,
      },
      {
        id: "rockerDeg",
        label: "Rocker Angle",
        value: formatRockerReadout(sol, totalSwingDeg, isPreInteraction),
        tone: sol.locked ? "fault" : "normal",
      },
      {
        id: "muDeg",
        label: "Transmission μ",
        value: sol.locked
          ? `180.0° (eff 0.0° LOCK · μ_min ${num(sol.muMinDeg, 2)}°)`
          : `${num(sol.muDeg, 2)}° (μ_min ${num(sol.muMinDeg, 2)}°)`,
        tone: pickTone(sol.locked, sol.muEffDeg < 35),
      },
      {
        id: "omegaRatio",
        label: "ω_rocker / ω_crank",
        value: sol.locked ? "0.00× (LOCK)" : `${signedNum(sol.omegaRatio, 2)}×`,
        tone: sol.locked ? "fault" : "normal",
      },
      {
        id: "grashof",
        label: "Grashof Margin",
        value: `${signedNum(sol.grashofMarginMm, 0)} mm`,
        tone: pickTone(sol.grashofMarginMm < 0, isBoundary),
      },
    ];

    return {
      svgInner: [...refParts, ...linkParts, ...overlayParts].join("\n"),
      readouts,
      statusBanner: buildFourBarBanner(
        sol,
        totalSwingDeg,
        inBradClearanceZone,
        isBoundary,
        isPreInteraction
      ),
    };
  },
};
