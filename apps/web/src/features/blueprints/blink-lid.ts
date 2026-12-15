import {
  ACCENT,
  annularArcPath,
  blueprintFrame,
  circularArcPath,
  clamp,
  DASH_CENTRE,
  DASH_HIDDEN,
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
  svgImpactCross,
  svgLeader,
  svgLine,
  svgPath,
  svgPivot,
  svgRect,
  svgSpecBox,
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

const LID_R_IN = 23;

const LID_R_OUT = 25;

const LID_OPEN_A0 = 25;

const LID_OPEN_A1 = 115;

const BLINK_MAX_DEG = 65;

const OFFSET_MIN_MM = -5;

const OFFSET_MAX_MM = 5;

const STAND_H = 38;

const TAIL_DX = -32;

const TAIL_DY_SVG = 24;

const TAIL_L = Math.hypot(TAIL_DX, TAIL_DY_SVG);

const TAIL_A_OPEN = radToDeg(Math.atan2(-TAIL_DY_SVG, TAIL_DX));

const ARM_HW = 7;

const TAIL_END = 6;

const PIVOT_FRONT_U = -12;

const BLINK_DURATION_S = 0.36;

const PERIODIC_CYCLE_S = 1.8;

const VB_W = 880;

const VB_H = 420;

const CX = 372;

const CY = 196;

const SCALE = 3.65;

const IDS = defIdsFor("bl");

export interface BlinkGapAnalysis {
  readonly blinkDeg: number;
  readonly pivotOffsetMm: number;
  readonly lidA0: number;
  readonly lidA1: number;
  readonly minGapMm: number;
  readonly maxGapMm: number;
  readonly minGapAngleDeg: number;
  readonly maxGapAngleDeg: number;
  readonly openMinGapMm: number;
  readonly closedMinGapMm: number;
  readonly worstGapMm: number;
  readonly worstGapAngleDeg: number;
  readonly scrapeSpan: readonly [number, number] | null;
}

interface GapRange {
  readonly minGapMm: number;
  readonly maxGapMm: number;
  readonly minAngleDeg: number;
  readonly maxAngleDeg: number;
}

interface BlinkRenderState {
  readonly analysis: BlinkGapAnalysis;
  readonly rBallPx: number;
  readonly rLidInPx: number;
  readonly rLidOutPx: number;
  readonly pivX: number;
  readonly pivY: number;
  readonly baseY: number;
  readonly tailPt: Point;
  readonly baseNotch: Point;
  readonly scraping: boolean;
  readonly willScrapeOnBlink: boolean;
  readonly tight: boolean;
  readonly offsetTag: string;
}

const evalGapRange = (e: number, a0: number, a1: number): GapRange => {
  const gapAt = (thetaDeg: number): number => {
    const rad = degToRad(thetaDeg);
    const x = e + LID_R_IN * Math.cos(rad);
    const y = LID_R_IN * Math.sin(rad);

    return Math.hypot(x, y) - BALL_R;
  };

  const candidates: number[] = [a0, a1];

  if (a0 <= 0 && a1 >= 0) {
    candidates.push(0);
  }

  if (a0 <= 180 && a1 >= 180) {
    candidates.push(180);
  }

  let minGapMm = Number.POSITIVE_INFINITY;
  let maxGapMm = Number.NEGATIVE_INFINITY;
  let minAngleDeg = a0;
  let maxAngleDeg = a1;

  for (const ang of candidates) {
    const g = gapAt(ang);

    if (g < minGapMm) {
      minGapMm = g;
      minAngleDeg = ang;
    }

    if (g > maxGapMm) {
      maxGapMm = g;
      maxAngleDeg = ang;
    }
  }

  return { minGapMm, maxGapMm, minAngleDeg, maxAngleDeg };
};

const computeScrapeSpan = (
  e: number,
  lidA0: number,
  lidA1: number,
  minGapMm: number
): readonly [number, number] | null => {
  if (minGapMm > 0 || Math.abs(e) <= 1e-6) {
    return null;
  }

  let s0: number;
  let s1: number;

  if (e < 0) {
    const absE = -e;

    const cosCrit = clamp(
      (LID_R_IN * LID_R_IN + absE * absE - BALL_R * BALL_R) /
        (2 * LID_R_IN * absE),
      -1,
      1
    );

    const critDeg = radToDeg(Math.acos(cosCrit));

    s0 = Math.max(lidA0, -critDeg);
    s1 = Math.min(lidA1, critDeg);
  } else {
    const cosCrit = clamp(
      (BALL_R * BALL_R - LID_R_IN * LID_R_IN - e * e) / (2 * LID_R_IN * e),
      -1,
      1
    );

    const critDeg = radToDeg(Math.acos(cosCrit));

    s0 = Math.max(lidA0, critDeg);
    s1 = Math.min(lidA1, 360 - critDeg);
  }

  return s1 >= s0 ? [s0, s1] : null;
};

export const analyzeBlinkGap = (
  rawBlinkDeg: number,
  rawPivotOffsetMm: number
): BlinkGapAnalysis => {
  const blinkDeg = clamp(rawBlinkDeg, 0, BLINK_MAX_DEG);
  const e = clamp(rawPivotOffsetMm, OFFSET_MIN_MM, OFFSET_MAX_MM);
  const lidA0 = LID_OPEN_A0 - blinkDeg;
  const lidA1 = LID_OPEN_A1 - blinkDeg;

  const current = evalGapRange(e, lidA0, lidA1);
  const openPose = evalGapRange(e, LID_OPEN_A0, LID_OPEN_A1);

  const closedPose = evalGapRange(
    e,
    LID_OPEN_A0 - BLINK_MAX_DEG,
    LID_OPEN_A1 - BLINK_MAX_DEG
  );

  const fullSweep = evalGapRange(e, LID_OPEN_A0 - BLINK_MAX_DEG, LID_OPEN_A1);
  const scrapeSpan = computeScrapeSpan(e, lidA0, lidA1, current.minGapMm);

  return {
    blinkDeg,
    pivotOffsetMm: e,
    lidA0,
    lidA1,
    minGapMm: current.minGapMm,
    maxGapMm: current.maxGapMm,
    minGapAngleDeg: current.minAngleDeg,
    maxGapAngleDeg: current.maxAngleDeg,
    openMinGapMm: openPose.minGapMm,
    closedMinGapMm: closedPose.minGapMm,
    worstGapMm: fullSweep.minGapMm,
    worstGapAngleDeg: fullSweep.minAngleDeg,
    scrapeSpan,
  };
};

const blinkProfileDeg = (elapsedS: number): number => {
  const t = clamp(elapsedS / BLINK_DURATION_S, 0, 1);

  if (t <= 0.3333) {
    const u = t / 0.3333;
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * u);

    return BLINK_MAX_DEG * ease;
  }

  if (t <= 0.4444) {
    return BLINK_MAX_DEG;
  }

  const u = (t - 0.4444) / 0.5556;
  const ease = 0.5 + 0.5 * Math.cos(Math.PI * u);

  return BLINK_MAX_DEG * ease;
};

const earOutlinePath = (
  pivX: number,
  pivY: number,
  blinkDeg: number
): string => {
  const a0 = LID_OPEN_A0 - blinkDeg;
  const a1 = LID_OPEN_A1 - blinkDeg;
  const at = TAIL_A_OPEN - blinkDeg;
  const rOutPx = LID_R_OUT * SCALE;

  const pTop = polar(pivX, pivY, rOutPx, a1);
  const pFront = polar(pivX, pivY, rOutPx, a0);

  const rad = degToRad(at);
  const ux = Math.cos(rad);
  const uy = -Math.sin(rad);
  const vx = -Math.sin(rad);
  const vy = -Math.cos(rad);

  const uv = (uMm: number, vMm: number): Point => ({
    x: pivX + (uMm * ux + vMm * vx) * SCALE,
    y: pivY + (uMm * uy + vMm * vy) * SCALE,
  });

  const uTopMm = ((pTop.x - pivX) * ux + (pTop.y - pivY) * uy) / SCALE;
  const qPivFront = uv(PIVOT_FRONT_U, ARM_HW);
  const qTailBot = uv(TAIL_L + TAIL_END, ARM_HW);
  const qTailTop = uv(TAIL_L + TAIL_END, -ARM_HW);
  const qElbow = uv(uTopMm, -ARM_HW);

  return (
    `M${num(pTop.x)},${num(pTop.y)} ` +
    `A${num(rOutPx)},${num(rOutPx)} 0 0 1 ${num(pFront.x)},${num(pFront.y)} ` +
    `L${num(qPivFront.x)},${num(qPivFront.y)} ` +
    `L${num(qTailBot.x)},${num(qTailBot.y)} ` +
    `L${num(qTailTop.x)},${num(qTailTop.y)} ` +
    `L${num(qElbow.x)},${num(qElbow.y)} Z`
  );
};

const drawRubberBand = (a: Point, b: Point): string => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);

  if (len < 16) {
    return svgLine(a.x, a.y, b.x, b.y, { sw: SW_MED, stroke: INK });
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const startOff = Math.min(13.5, len * 0.28);
  const endOff = 4;
  const p0: Point = { x: a.x + ux * startOff, y: a.y + uy * startOff };
  const p1: Point = { x: b.x - ux * endOff, y: b.y - uy * endOff };
  const span = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const hw = clamp(3.4 - (len - 55) * 0.009, 2, 3.4);

  const out: string[] = [
    svgPath(
      `M${num(p0.x + nx * hw)},${num(p0.y + ny * hw)} ` +
        `L${num(p1.x + nx * hw)},${num(p1.y + ny * hw)} ` +
        `L${num(p1.x - nx * hw)},${num(p1.y - ny * hw)} ` +
        `L${num(p0.x - nx * hw)},${num(p0.y - ny * hw)} Z`,
      { sw: 0, fill: SURFACE, stroke: "none" }
    ),
    svgLine(p0.x + nx * hw, p0.y + ny * hw, p1.x + nx * hw, p1.y + ny * hw, {
      sw: SW_MED,
      stroke: INK,
    }),
    svgLine(p0.x - nx * hw, p0.y - ny * hw, p1.x - nx * hw, p1.y - ny * hw, {
      sw: SW_MED,
      stroke: INK,
    }),
  ];

  const segCount = Math.max(3, Math.min(10, Math.round(span / 18)));

  for (let i = 1; i < segCount; i += 1) {
    const t = i / segCount;
    const cx = p0.x + (p1.x - p0.x) * t;
    const cy = p0.y + (p1.y - p0.y) * t;

    out.push(
      svgLine(cx + nx * hw, cy + ny * hw, cx - nx * hw, cy - ny * hw, {
        sw: SW_THIN,
        stroke: RULE_STRONG,
      })
    );
  }

  out.push(
    svgLine(p0.x + nx * hw, p0.y + ny * hw, p0.x - nx * hw, p0.y - ny * hw, {
      sw: SW_MED,
      stroke: INK,
    }),
    svgLine(p1.x + nx * hw, p1.y + ny * hw, b.x, b.y, {
      sw: SW_MED,
      stroke: INK,
    }),
    svgLine(p1.x - nx * hw, p1.y - ny * hw, b.x, b.y, {
      sw: SW_MED,
      stroke: INK,
    })
  );

  return out.join("\n");
};

const drawSideIris = (cx: number, cy: number, rPx: number): string => {
  const p1 = polar(cx, cy, rPx, -18);
  const p2 = polar(cx, cy, rPx, 18);
  const ix = cx + rPx * Math.cos(degToRad(18)) - 5.5;
  const dIris = `M${num(ix)},${num(p1.y)} L${num(p1.x)},${num(p1.y)} A${num(rPx)},${num(rPx)} 0 0 0 ${num(p2.x)},${num(p2.y)} L${num(ix)},${num(p2.y)} Z`;

  const q1 = polar(cx, cy, rPx, -8);
  const q2 = polar(cx, cy, rPx, 8);
  const dPupil = `M${num(ix)},${num(q1.y)} L${num(q1.x)},${num(q1.y)} A${num(rPx)},${num(rPx)} 0 0 0 ${num(q2.x)},${num(q2.y)} L${num(ix)},${num(q2.y)} Z`;

  return [
    svgPath(dIris, { sw: SW_MED, fill: `url(#${IDS.xhatch})`, stroke: INK }),
    svgPath(dPupil, { sw: SW_THIN, fill: INK, stroke: INK }),
  ].join("\n");
};

const formatOffsetDir = (e: number): string => {
  if (Math.abs(e) < 1e-6) {
    return "centered";
  }

  return e < 0 ? "aft" : "fwd";
};

const pickBoxHeader = (st: BlinkRenderState): string => {
  if (st.scraping) {
    return "BALL COLLISION · FAULT";
  }

  if (st.willScrapeOnBlink) {
    return "BLINK COLLISION · WARN";
  }

  if (st.tight || Math.abs(st.analysis.pivotOffsetMm) > 0.01) {
    return "ECCENTRIC CLEARANCE · WARN";
  }

  return "CONCENTRIC SHELL · OK";
};

const pickStatusLabel = (st: BlinkRenderState): string => {
  if (st.scraping) {
    return "BALL COLLISION";
  }

  if (st.willScrapeOnBlink) {
    return "HITS ON BLINK";
  }

  if (st.tight) {
    return "TIGHT GAP";
  }

  if (Math.abs(st.analysis.pivotOffsetMm) > 0.01) {
    return "ECCENTRIC";
  }

  return "CONCENTRIC";
};

const pickGapTone = (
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

const renderBaseAndMechanism = (st: BlinkRenderState): string[] => {
  const { analysis, rBallPx, rLidInPx, rLidOutPx, pivX, pivY, baseY } = st;
  const { tailPt, baseNotch, scraping } = st;

  const lidD = annularArcPath(
    pivX,
    pivY,
    rLidInPx,
    rLidOutPx,
    analysis.lidA0,
    analysis.lidA1
  );

  const threadStartY = tailPt.y - 16;
  const threadTopY = Math.max(72, Math.min(82, threadStartY - 34));
  const sweepR = rLidOutPx + 14;

  const parts: string[] = [
    defsBlock(IDS),
    blueprintFrame({
      w: VB_W,
      h: VB_H,
      ids: IDS,
      badge: "SIM 03",
      title: "CONCENTRIC BLINK LID · SIDE VIEW & PIVOT OFFSET TOLERANCE",
      rightTag: `Ø40 BALL · R_LID=23..25 MM · ${st.offsetTag}`,
    }),
    svgLine(CX - 165, CY, CX + 132, CY, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(CX, 74, CX, baseY + 4, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgRect(CX - 12, CY + rBallPx - 2, 24, baseY - (CY + rBallPx - 2), {
      sw: SW_MED,
      fill: `url(#${IDS.hatch45})`,
      stroke: INK,
    }),
    svgGroundStrip(CX - 168, baseY, 276, 12, IDS.hatch45, true),
    svgVDim(CX + 136, CY, baseY, CX + 96, "38 mm", IDS.tick, { size: 9.2 }),
    svgPath(
      annularArcPath(
        pivX,
        pivY,
        rLidInPx,
        rLidOutPx,
        LID_OPEN_A0 - BLINK_MAX_DEG,
        LID_OPEN_A1 - BLINK_MAX_DEG
      ),
      { sw: SW_THIN, fill: "none", stroke: RULE_STRONG, dash: DASH_HIDDEN }
    ),
    svgCircle(CX, CY, rBallPx, { sw: SW_OUTLINE, fill: SURFACE, stroke: INK }),
    drawSideIris(CX, CY, rBallPx),
    svgPath(earOutlinePath(pivX, pivY, analysis.blinkDeg), {
      sw: SW_MED,
      fill: "none",
      stroke: scraping ? ACCENT : INK,
    }),
    svgPath(lidD, { sw: 0, fill: SURFACE, stroke: "none" }),
    svgPath(lidD, {
      sw: SW_OUTLINE,
      fill: `url(#${scraping ? IDS.hatchFault : IDS.hatch135})`,
      stroke: scraping ? ACCENT : INK,
    }),
  ];

  if (analysis.scrapeSpan !== null) {
    const [s0, s1] = analysis.scrapeSpan;

    if (s1 - s0 > 0.5) {
      parts.push(
        svgPath(circularArcPath(pivX, pivY, rLidInPx, s0, s1, true), {
          sw: 4.8,
          stroke: INK,
          dash: "6 3",
        }),
        svgPath(circularArcPath(pivX, pivY, rLidInPx, s0, s1, true), {
          sw: 2.8,
          stroke: ACCENT,
        })
      );
    }
  }

  parts.push(
    drawRubberBand(tailPt, baseNotch),
    svgCircle(baseNotch.x, baseNotch.y, 3.2, {
      sw: 0,
      fill: INK,
      stroke: "none",
    }),
    svgLine(tailPt.x, threadStartY, tailPt.x, threadTopY, {
      sw: SW_MED,
      stroke: INK,
      markerEnd: IDS.arrow,
    }),
    svgText(tailPt.x, threadTopY - 8, "PULL UP = BLINK", {
      size: 9.2,
      weight: 700,
      anchor: "middle",
      fill: INK,
    }),
    svgPath(
      circularArcPath(
        CX,
        CY,
        sweepR,
        LID_OPEN_A0,
        LID_OPEN_A0 - BLINK_MAX_DEG,
        false
      ),
      { sw: SW_THIN, stroke: MUTED, markerEnd: IDS.arrowMuted }
    )
  );

  for (const sDeg of [0, 15, 30, 45, 60]) {
    const ang = LID_OPEN_A0 - sDeg;
    const t0 = polar(CX, CY, sweepR - 3.5, ang);
    const t1 = polar(CX, CY, sweepR + 3.5, ang);

    parts.push(
      svgLine(t0.x, t0.y, t1.x, t1.y, { sw: SW_HAIR, stroke: RULE_STRONG })
    );
  }

  parts.push(svgPivot(CX, CY, 4.4));

  if (Math.abs(analysis.pivotOffsetMm) > 0.01) {
    parts.push(
      svgLine(pivX, pivY, CX, CY, { sw: 2.6, stroke: INK }),
      svgLine(pivX, pivY, CX, CY, { sw: 1.5, stroke: ACCENT }),
      svgPivot(pivX, pivY, 5.2, { accent: true })
    );
  }

  parts.push(svgDragHandle(tailPt.x, tailPt.y, 12.5, { accent: scraping }));

  return parts;
};

const renderBlinkFooterNote = (pivotOffsetMm: number): string[] => {
  if (Math.abs(pivotOffsetMm) < 0.05) {
    return [
      svgText(578, 294, "Try shifting pivot offset (-5..+5 mm)", {
        size: 9.2,
        weight: 700,
        fill: INK,
      }),
      svgText(578, 309, "then close the lid to test top gap", {
        size: 9,
        fill: MUTED,
      }),
      svgText(578, 324, "and front lip clearance on the ball.", {
        size: 9,
        fill: MUTED,
      }),
    ];
  }

  return [
    svgText(578, 294, "Rule: ball center & lid pivot MUST", {
      size: 9.2,
      weight: 700,
      fill: INK,
    }),
    svgText(578, 309, "share (0,0): -aft hits ping-pong", {
      size: 9,
      fill: MUTED,
    }),
    svgText(578, 324, "ball; +fwd opens a wide front gap.", {
      size: 9,
      fill: MUTED,
    }),
  ];
};

const renderAnnotations = (st: BlinkRenderState): string[] => {
  const { analysis, rLidInPx, pivX, pivY, baseY } = st;
  const { tailPt, baseNotch, scraping, willScrapeOnBlink, tight } = st;
  const minLidPt = polar(pivX, pivY, rLidInPx, analysis.minGapAngleDeg);
  const parts: string[] = [];

  if (scraping) {
    parts.push(svgImpactCross(minLidPt.x, minLidPt.y, 5.2));
  } else {
    parts.push(
      svgCircle(minLidPt.x, minLidPt.y, 3.4, {
        sw: 1.5,
        fill: SURFACE,
        stroke: tight ? ACCENT : INK,
      })
    );
  }

  if (Math.abs(analysis.pivotOffsetMm) > 0.01) {
    const midX = (pivX + CX) / 2;
    const lblY = CY + 36;
    const dirLabel = analysis.pivotOffsetMm < 0 ? "AFT" : "FWD";
    const offTxt = `e = ${signedNum(analysis.pivotOffsetMm, 1)} mm (${dirLabel})`;
    const offW = Math.ceil(offTxt.length * 9 * 0.63 + 10);

    parts.push(
      svgLine(midX, CY + 5, midX, lblY - 11, { sw: SW_THIN, stroke: ACCENT }),
      svgRect(CX - offW / 2, lblY - 11, offW, 15.5, {
        sw: SW_THIN,
        fill: SURFACE,
        stroke: ACCENT,
      }),
      svgText(CX, lblY, offTxt, {
        size: 9,
        weight: 700,
        anchor: "middle",
        fill: ACCENT,
      })
    );
  }

  const rbLabelX = Math.min(baseNotch.x - 20, tailPt.x - 24);
  const isEccentric = Math.abs(analysis.pivotOffsetMm) > 0.01;
  let offsetRowFill = MUTED;

  if (scraping) {
    offsetRowFill = ACCENT;
  } else if (isEccentric) {
    offsetRowFill = INK;
  }

  parts.push(
    svgLeader(
      minLidPt.x,
      minLidPt.y,
      496,
      102,
      14,
      [
        {
          text: scraping
            ? `[!] BALL HIT ${signedNum(analysis.minGapMm, 2)} mm`
            : `CURRENT GAP +${num(analysis.minGapMm, 2)} mm`,
          size: 9.2,
          weight: 700,
          fill: scraping || tight ? ACCENT : INK,
        },
        {
          text: `Worst (0..65°): ${signedNum(analysis.worstGapMm, 2)} mm`,
          size: 9,
          weight: analysis.worstGapMm <= 0 ? 700 : 400,
          fill: analysis.worstGapMm <= 0 ? ACCENT : MUTED,
        },
      ],
      {
        stroke: scraping || tight || willScrapeOnBlink ? ACCENT : INK,
        lineStep: 13.5,
      }
    ),
    svgText(rbLabelX, baseY - 24, "RUBBER BAND", {
      size: 9.2,
      weight: 700,
      anchor: "end",
      fill: INK,
    }),
    svgText(rbLabelX, baseY - 11, "(holds lid open)", {
      size: 9,
      anchor: "end",
      fill: MUTED,
      italic: true,
    }),
    svgDragHint(126, 378, "DRAG TAIL PIN OR LID", {
      anchor: "middle",
      accent: scraping,
      size: 9.5,
    }),
    svgSpecBox(
      578,
      150,
      272,
      pickBoxHeader(st),
      [
        {
          text: `Blink Sweep: ${num(analysis.blinkDeg, 1)}° / ${BLINK_MAX_DEG}°`,
          bold: true,
        },
        {
          text: `Pivot Offset: ${signedNum(analysis.pivotOffsetMm, 1)} mm (${formatOffsetDir(analysis.pivotOffsetMm)})`,
          bold: isEccentric,
          fill: offsetRowFill,
        },
        {
          text: `Current Gap: ${signedNum(analysis.minGapMm, 2)} mm (target 3.00)`,
          bold: scraping || tight,
          fill: scraping || tight ? ACCENT : INK,
        },
        {
          text: `Worst Gap (0..65°): ${signedNum(analysis.worstGapMm, 2)} mm`,
          bold: analysis.worstGapMm <= 0,
          fill: analysis.worstGapMm <= 0 ? ACCENT : MUTED,
        },
        {
          text: `Open ${signedNum(analysis.openMinGapMm, 2)} · Closed ${signedNum(analysis.closedMinGapMm, 2)} mm`,
          fill: MUTED,
        },
      ],
      { accentHeader: scraping || willScrapeOnBlink, rowStep: 17.5 }
    ),
    ...renderBlinkFooterNote(analysis.pivotOffsetMm)
  );

  return parts;
};

const buildBlinkBanner = (
  st: BlinkRenderState
): NonNullable<BlueprintFrame["statusBanner"]> => {
  const { analysis, scraping, willScrapeOnBlink, tight } = st;

  if (scraping) {
    const poseNote =
      analysis.blinkDeg < 1
        ? `already scrapes ${num(-analysis.openMinGapMm, 2)} mm open and ${num(-analysis.closedMinGapMm, 2)} mm closed`
        : `drives lid ${num(-analysis.minGapMm, 2)} mm into the Ø40 mm ping-pong ball (open: ${signedNum(analysis.openMinGapMm, 2)} mm, closed: ${signedNum(analysis.closedMinGapMm, 2)} mm)`;

    return {
      tone: "fault",
      text: `BALL COLLISION: ${signedNum(analysis.pivotOffsetMm, 1)} mm ${formatOffsetDir(analysis.pivotOffsetMm)} pivot ${poseNote}.`,
    };
  }

  if (willScrapeOnBlink) {
    return {
      tone: "warn",
      text: `BALL COLLISION ON BLINK: current gap +${num(analysis.minGapMm, 2)} mm, but ${signedNum(analysis.pivotOffsetMm, 1)} mm aft pivot hits ball (${signedNum(analysis.worstGapMm, 2)} mm) by 65° closed.`,
    };
  }

  if (tight) {
    return {
      tone: "warn",
      text: `TIGHT CLEARANCE (+${num(analysis.minGapMm, 2)} mm): offset pivot narrows gap below 1.0 mm.`,
    };
  }

  if (analysis.pivotOffsetMm > 0.01) {
    return {
      tone: "warn",
      text: `ECCENTRIC FORWARD PIVOT (+${num(analysis.pivotOffsetMm, 1)} mm fwd): gap widens to +${num(analysis.maxGapMm, 2)} mm in front (worst 0..65°: +${num(analysis.worstGapMm, 2)} mm).`,
    };
  }

  if (analysis.pivotOffsetMm < -0.01) {
    return {
      tone: "warn",
      text: `ECCENTRIC AFT PIVOT (${signedNum(analysis.pivotOffsetMm, 1)} mm aft): gap varies +${num(analysis.minGapMm, 2)}..+${num(analysis.maxGapMm, 2)} mm (worst 0..65°: +${num(analysis.worstGapMm, 2)} mm).`,
    };
  }

  return {
    tone: "ok",
    text: "CONCENTRIC: uniform 3.00 mm radial gap to Ø40 mm ping-pong ball across full 0°..65° blink sweep.",
  };
};

export const blinkLidSim: BlueprintSimDefinition = {
  kind: "blink-lid",
  viewBox: `0 0 ${VB_W} ${VB_H}`,
  defaultParams: {
    blinkDeg: 0,
    pivotOffsetMm: 0,
    blinkAnim: 0,
    cycleT: 0,
  },
  controls: [
    {
      type: "range",
      id: "blinkDeg",
      label: "Blink Sweep",
      min: 0,
      max: 65,
      step: 1,
      unit: "°",
    },
    {
      type: "range",
      id: "pivotOffsetMm",
      label: "Pivot Offset (-aft / +fwd)",
      min: OFFSET_MIN_MM,
      max: OFFSET_MAX_MM,
      step: 0.5,
      unit: " mm",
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
        cycleT: BLINK_DURATION_S,
        blinkDeg: 0,
      };
    }

    if (actionId === "pivot_offset_5mm") {
      return {
        ...params,
        pivotOffsetMm: -5,
        blinkDeg: 65,
        blinkAnim: 0,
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

      const blinkDeg =
        nextRem <= 1e-6 ? 0 : Number(blinkProfileDeg(elapsed).toFixed(2));

      return {
        ...params,
        blinkAnim: Number(nextRem.toFixed(4)),
        blinkDeg,
      };
    }

    const nextCycle = (finiteOr(params.cycleT, 0) + dt) % PERIODIC_CYCLE_S;

    const blinkDeg =
      nextCycle <= BLINK_DURATION_S
        ? Number(blinkProfileDeg(nextCycle).toFixed(2))
        : 0;

    return {
      ...params,
      cycleT: Number(nextCycle.toFixed(4)),
      blinkDeg,
    };
  },

  onPointerDrag(x, y, params) {
    const e = clamp(
      finiteOr(params.pivotOffsetMm, 0),
      OFFSET_MIN_MM,
      OFFSET_MAX_MM
    );

    const pivX = CX + e * SCALE;
    const dx = x - pivX;
    const dy = -(y - CY);

    if (Math.hypot(dx, dy) < 1e-6) {
      return params;
    }

    let deg: number;

    if (dx < 0) {
      let ang = radToDeg(Math.atan2(dy, dx));

      if (ang > 0) {
        ang -= 360;
      }

      deg = clamp(TAIL_A_OPEN - ang, 0, BLINK_MAX_DEG);
    } else {
      const ang = radToDeg(Math.atan2(dy, dx));

      deg = clamp(LID_OPEN_A0 - ang, 0, BLINK_MAX_DEG);
    }

    return {
      ...params,
      blinkDeg: Math.round(deg),
      blinkAnim: 0,
    };
  },

  render(params): BlueprintFrame {
    const analysis = analyzeBlinkGap(
      finiteOr(params.blinkDeg, 0),
      finiteOr(params.pivotOffsetMm, 0)
    );

    const pivX = CX + analysis.pivotOffsetMm * SCALE;
    const pivY = CY;
    const baseY = CY + STAND_H * SCALE;
    const tailAngle = TAIL_A_OPEN - analysis.blinkDeg;
    const tailPt = polar(pivX, pivY, TAIL_L * SCALE, tailAngle);
    const baseNotch: Point = { x: CX + TAIL_DX * SCALE, y: baseY };
    const scraping = analysis.minGapMm <= 0;
    const willScrapeOnBlink = !scraping && analysis.worstGapMm <= 0;
    const tight = !scraping && analysis.minGapMm < 1;

    const offsetTag =
      Math.abs(analysis.pivotOffsetMm) < 1e-6
        ? "OFFSET 0.0 MM"
        : `OFFSET ${signedNum(analysis.pivotOffsetMm, 1)} MM ${analysis.pivotOffsetMm < 0 ? "AFT" : "FWD"}`;

    const st: BlinkRenderState = {
      analysis,
      rBallPx: BALL_R * SCALE,
      rLidInPx: LID_R_IN * SCALE,
      rLidOutPx: LID_R_OUT * SCALE,
      pivX,
      pivY,
      baseY,
      tailPt,
      baseNotch,
      scraping,
      willScrapeOnBlink,
      tight,
      offsetTag,
    };

    const parts = [...renderBaseAndMechanism(st), ...renderAnnotations(st)];
    const isEccentric = Math.abs(analysis.pivotOffsetMm) > 0.01;

    const readouts: readonly BlueprintReadout[] = [
      {
        id: "blinkDeg",
        label: "Blink Sweep",
        value: `${num(analysis.blinkDeg, 0)}° / ${BLINK_MAX_DEG}°`,
      },
      {
        id: "pivotOffset",
        label: "Pivot Offset",
        value: `${signedNum(analysis.pivotOffsetMm, 1)} mm (${formatOffsetDir(analysis.pivotOffsetMm)})`,
        tone: pickGapTone(scraping, isEccentric),
      },
      {
        id: "minGap",
        label: "Current Gap",
        value: `${signedNum(analysis.minGapMm, 2)} mm`,
        tone: pickGapTone(scraping, tight),
      },
      {
        id: "worstGap",
        label: "Worst Gap (0..65°)",
        value: `${signedNum(analysis.worstGapMm, 2)} mm`,
        tone: pickGapTone(analysis.worstGapMm <= 0, analysis.worstGapMm < 1),
      },
      {
        id: "maxGap",
        label: "Max Gap",
        value: `+${num(analysis.maxGapMm, 2)} mm`,
      },
      {
        id: "status",
        label: "Status",
        value: pickStatusLabel(st),
        tone: pickGapTone(scraping, willScrapeOnBlink || tight || isEccentric),
      },
    ];

    return {
      svgInner: parts.join("\n"),
      readouts,
      statusBanner: buildBlinkBanner(st),
    };
  },
};
