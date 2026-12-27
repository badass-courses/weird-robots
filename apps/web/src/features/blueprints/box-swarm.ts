import {
  ACCENT,
  blueprintFrame,
  clamp,
  DASH_CENTRE,
  DASH_FINE,
  DASH_HIDDEN,
  defIdsFor,
  defsBlock,
  finiteOr,
  INK,
  MUTED,
  num,
  RULE_STRONG,
  SURFACE,
  svgBadge,
  svgCircle,
  svgImpactCross,
  svgLine,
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

const VB_W = 880;

const VB_H = 460;

const IDS = defIdsFor("bsw");

const MORPH_STALE_THRESHOLD_MM = 0.05;

export type BoxSwarmFaultCode =
  | "none"
  | "stale_write_refused"
  | "one_sided_seam_refused"
  | "claim_trespass_refused"
  | "undo_others_refused";

interface SeamSpec {
  readonly index: number;
  readonly id: string;
  readonly label: string;
  readonly points: number;
  readonly minusPart: string;
  readonly plusPart: string;
  readonly sampleId: string;
  readonly x: number;
  readonly y: number;
}

const DEFAULT_SEAM: SeamSpec = {
  index: 0,
  id: "lip",
  label: "LIP SEAM",
  points: 36,
  minusPart: "HEAD",
  plusPart: "MOUTH",
  sampleId: "12.0",
  x: 294,
  y: 138,
};

const SEAM_SPECS: readonly SeamSpec[] = [
  DEFAULT_SEAM,
  {
    index: 1,
    id: "neck",
    label: "NECK SEAM",
    points: 24,
    minusPart: "HEAD",
    plusPart: "BODY",
    sampleId: "8.4",
    x: 224,
    y: 192,
  },
  {
    index: 2,
    id: "wrist",
    label: "WRIST SEAM",
    points: 12,
    minusPart: "BODY",
    plusPart: "HAND",
    sampleId: "19.2",
    x: 138,
    y: 248,
  },
  {
    index: 3,
    id: "ear",
    label: "EAR ROOT",
    points: 12,
    minusPart: "HEAD",
    plusPart: "EARS",
    sampleId: "14.7",
    x: 152,
    y: 138,
  },
];

export interface BoxSwarmState {
  readonly seam: SeamSpec;
  readonly revision: number;
  readonly changed: number;
  readonly annSaw: number;
  readonly beaSaw: number;
  readonly claimHolder: 0 | 1 | 2;
  readonly annAgrees: boolean;
  readonly beaAgrees: boolean;
  readonly baseShiftMm: number;
  readonly morphStaleCount: number;
  readonly morphStale: boolean;
  readonly fault: BoxSwarmFaultCode;
  readonly statusTone: "ok" | "warn" | "fault";
  readonly statusText: string;
  readonly lastActionLabel: string;
}

const FAULT_BY_CODE: readonly BoxSwarmFaultCode[] = [
  "none",
  "stale_write_refused",
  "one_sided_seam_refused",
  "claim_trespass_refused",
  "undo_others_refused",
];

const faultCodeOf = (n: number): BoxSwarmFaultCode =>
  FAULT_BY_CODE[clamp(Math.round(n), 0, FAULT_BY_CODE.length - 1)] ?? "none";

const seamSpecOf = (n: number): SeamSpec =>
  SEAM_SPECS[clamp(Math.round(n), 0, SEAM_SPECS.length - 1)] ?? DEFAULT_SEAM;

const resolveClaimHolder = (raw: number): 0 | 1 | 2 => {
  if (raw === 1) {
    return 1;
  }

  if (raw === 2) {
    return 2;
  }

  return 0;
};

export const solveBoxSwarm = (
  params: Readonly<Record<string, number>>
): BoxSwarmState => {
  const seam = seamSpecOf(finiteOr(params.seamIndex, 0));
  const revision = clamp(Math.round(finiteOr(params.revision, 12)), 0, 99);

  const changed = clamp(
    Math.round(finiteOr(params.changed, revision)),
    0,
    revision
  );

  const annSaw = clamp(
    Math.round(finiteOr(params.annSaw, revision)),
    0,
    revision
  );

  const beaSaw = clamp(
    Math.round(finiteOr(params.beaSaw, revision)),
    0,
    revision
  );

  const claimHolder = resolveClaimHolder(
    Math.round(finiteOr(params.claimHolder, 0))
  );

  const annAgrees = finiteOr(params.annAgrees, 1) >= 0.5;
  const beaAgrees = finiteOr(params.beaAgrees, 1) >= 0.5;
  const baseShiftMm = clamp(finiteOr(params.baseShiftMm, 0), 0, 0.25);
  const fault = faultCodeOf(finiteOr(params.faultCode, 0));
  const morphStale = baseShiftMm > MORPH_STALE_THRESHOLD_MM;

  const morphStaleCount = morphStale
    ? Math.min(
        seam.points,
        Math.max(4, Math.round((baseShiftMm / 0.25) * seam.points))
      )
    : 0;

  if (fault === "stale_write_refused") {
    return {
      seam,
      revision,
      changed,
      annSaw,
      beaSaw,
      claimHolder,
      annAgrees,
      beaAgrees,
      baseShiftMm,
      morphStaleCount,
      morphStale,
      fault,
      statusTone: "fault",
      statusText: `REFUSED · STALE WRITE (changed R${changed} > Bea saw R${beaSaw}) · Fresh ortho returned`,
      lastActionLabel: "REFUSED: SkipStale blocked",
    };
  }

  if (fault === "one_sided_seam_refused") {
    return {
      seam,
      revision,
      changed,
      annSaw,
      beaSaw,
      claimHolder,
      annAgrees,
      beaAgrees,
      baseShiftMm,
      morphStaleCount,
      morphStale,
      fault,
      statusTone: "fault",
      statusText: `REFUSED · ONE-SIDED SEAM (${seam.label} needs both ${seam.minusPart} + ${seam.plusPart})`,
      lastActionLabel: "REFUSED: seams_need_both held",
    };
  }

  if (fault === "claim_trespass_refused") {
    return {
      seam,
      revision,
      changed,
      annSaw,
      beaSaw,
      claimHolder,
      annAgrees,
      beaAgrees,
      baseShiftMm,
      morphStaleCount,
      morphStale,
      fault,
      statusTone: "fault",
      statusText: `REFUSED · ACTIVE CLAIM (Ann holds 20m region lock on ${seam.minusPart})`,
      lastActionLabel: "REFUSED: claims_hold enforced",
    };
  }

  if (fault === "undo_others_refused") {
    return {
      seam,
      revision,
      changed,
      annSaw,
      beaSaw,
      claimHolder,
      annAgrees,
      beaAgrees,
      baseShiftMm,
      morphStaleCount,
      morphStale,
      fault,
      statusTone: "fault",
      statusText: `REFUSED · UNDO BLOCKED (Bea cannot roll back Ann's R${revision} commit)`,
      lastActionLabel: "REFUSED: undo_is_your_own held",
    };
  }

  if (morphStale) {
    return {
      seam,
      revision,
      changed,
      annSaw,
      beaSaw,
      claimHolder,
      annAgrees,
      beaAgrees,
      baseShiftMm,
      morphStaleCount,
      morphStale,
      fault,
      statusTone: "warn",
      statusText: `MORPH STALE · Base shifted ${num(baseShiftMm, 2)} mm (>0.05 mm) · ${morphStaleCount} pts flagged for owner still_right`,
      lastActionLabel: `R${revision} committed · morphs marked`,
    };
  }

  const jointReady = annAgrees && beaAgrees;

  return {
    seam,
    revision,
    changed,
    annSaw,
    beaSaw,
    claimHolder,
    annAgrees,
    beaAgrees,
    baseShiftMm,
    morphStaleCount,
    morphStale,
    fault,
    statusTone: "ok",
    statusText: jointReady
      ? `CLEAN · R${revision} · ${seam.label} (${seam.points} pt) agreed by ${seam.minusPart} + ${seam.plusPart}`
      : `CLEAN · R${revision} · Both agents synced · Click a fault test or slide base shift >0.05 mm`,
    lastActionLabel: `R${revision} · ${seam.label} (${seam.points} pt)`,
  };
};

interface PartBlockOpts {
  readonly active?: boolean;
  readonly claimed?: boolean;
  readonly fault?: boolean;
}

const partFillOf = (opts?: PartBlockOpts): string => {
  if (opts?.fault === true) {
    return `url(#${IDS.hatchFault})`;
  }

  if (opts?.claimed === true) {
    return `url(#${IDS.hatch45})`;
  }

  return SURFACE;
};

const renderPartBlock = (
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  sub: string,
  opts?: PartBlockOpts
): string => {
  const stroke = opts?.fault === true ? ACCENT : INK;

  const sw =
    opts?.active === true || opts?.fault === true ? SW_HEAVY : SW_OUTLINE;

  const fill = partFillOf(opts);
  const out: string[] = [svgRect(x, y, w, h, { sw, fill: SURFACE, stroke })];

  if (fill !== SURFACE) {
    out.push(
      svgRect(x, y, w, h, { sw, fill, stroke }),
      svgRect(x + 6, y + 6, w - 12, h - 12, {
        sw: SW_HAIR,
        fill: SURFACE,
        stroke: opts?.fault === true ? ACCENT : RULE_STRONG,
      })
    );
  }

  out.push(
    svgText(x + w / 2, y + h / 2 - 4, title, {
      size: 10,
      weight: 700,
      anchor: "middle",
      fill: opts?.fault === true ? ACCENT : INK,
    }),
    svgText(x + w / 2, y + h / 2 + 10, sub, {
      size: 9,
      anchor: "middle",
      fill: MUTED,
    })
  );

  return out.join("\n");
};

const seamDotFill = (selected: boolean, isSeamFault: boolean): string => {
  if (isSeamFault) {
    return ACCENT;
  }

  if (selected) {
    return INK;
  }

  return SURFACE;
};

const renderSeamNode = (spec: SeamSpec, st: BoxSwarmState): string => {
  const selected = spec.index === st.seam.index;

  const isSeamFault =
    selected &&
    (st.fault === "one_sided_seam_refused" ||
      st.fault === "stale_write_refused");

  const isStaleWarn = selected && st.morphStale && st.fault === "none";
  const r = selected ? 9.5 : 6;
  const stroke = isSeamFault ? ACCENT : INK;
  const out: string[] = [];

  if (selected) {
    out.push(
      svgCircle(spec.x, spec.y, 16, {
        sw: SW_MED,
        fill: "none",
        stroke: isSeamFault ? ACCENT : RULE_STRONG,
        dash: DASH_FINE,
      })
    );
  }

  out.push(
    svgCircle(spec.x, spec.y, r, {
      sw: selected ? SW_HEAVY : SW_OUTLINE,
      fill: seamDotFill(selected, isSeamFault),
      stroke,
    })
  );

  if (isSeamFault) {
    out.push(svgImpactCross(spec.x, spec.y, 14));
  }

  if (isStaleWarn) {
    out.push(
      svgCircle(spec.x, spec.y, 21, {
        sw: SW_MED,
        fill: "none",
        stroke: INK,
        dash: "3 3",
      })
    );
  }

  return out.join("\n");
};

const renderLeftPanel = (st: BoxSwarmState): string => {
  const headActive =
    st.seam.minusPart === "HEAD" || st.seam.plusPart === "HEAD";

  const mouthActive = st.seam.plusPart === "MOUTH";
  const earsActive = st.seam.plusPart === "EARS";

  const bodyActive =
    st.seam.minusPart === "BODY" || st.seam.plusPart === "BODY";

  const handActive = st.seam.plusPart === "HAND";
  const claimFault = st.fault === "claim_trespass_refused";
  const headClaimed = st.claimHolder === 1;

  const lipLineStroke =
    st.seam.id === "lip" && st.fault === "one_sided_seam_refused"
      ? ACCENT
      : INK;

  const fx = 30;
  const fy = 362;
  const fw = 402;
  const fh = 48;
  const isClean = st.fault === "none";

  const out: string[] = [
    svgBadge(28, 60, "A", 22, 18, { size: 10 }),
    svgText(58, 73, "RAT 2 SEAM GRAPH · CLICK ANY RING", {
      size: 10.5,
      weight: 700,
      fill: INK,
    }),
    svgLine(224, 92, 224, 344, {
      sw: SW_HAIR,
      stroke: RULE_STRONG,
      dash: DASH_CENTRE,
    }),
    svgLine(128, 138, 174, 138, { sw: SW_HEAVY, stroke: INK }),
    svgLine(274, 138, 314, 138, { sw: SW_HEAVY, stroke: lipLineStroke }),
    svgLine(224, 168, 224, 214, { sw: SW_HEAVY, stroke: INK }),
    svgLine(116, 248, 162, 248, { sw: SW_HEAVY, stroke: INK }),
    svgLine(286, 248, 326, 248, { sw: SW_OUTLINE, stroke: RULE_STRONG }),
    svgLine(224, 286, 224, 314, { sw: SW_OUTLINE, stroke: RULE_STRONG }),
    renderPartBlock(30, 114, 98, 48, "EARS", "938q asym", {
      active: earsActive,
    }),
    renderPartBlock(174, 108, 100, 60, "HEAD · ANN", "1,012q", {
      active: headActive,
      claimed: headClaimed,
      fault: claimFault && headActive,
    }),
    renderPartBlock(314, 114, 118, 48, "MOUTH · BEA", "1,820q", {
      active: mouthActive,
      fault: st.fault === "stale_write_refused" && mouthActive,
    }),
    renderPartBlock(30, 222, 86, 52, "HAND x2", "4,416q", {
      active: handActive,
    }),
    renderPartBlock(162, 214, 124, 72, "BODY · CAL", "1,404q · 6 rings", {
      active: bodyActive,
    }),
    renderPartBlock(326, 226, 106, 44, "TAIL", "933q · 12 pt"),
    renderPartBlock(162, 314, 124, 38, "FOOT x2", "2,812q · 12 pt"),
    ...SEAM_SPECS.map((spec) => renderSeamNode(spec, st)),
    svgRect(fx, fy, fw, fh, {
      sw: isClean ? SW_OUTLINE : SW_HEAVY,
      fill: SURFACE,
      stroke: isClean ? INK : ACCENT,
    }),
    svgText(
      fx + 10,
      fy + 18,
      `${st.seam.label}: ${st.seam.points} PT · ID ${st.seam.sampleId} · ${st.seam.minusPart} <-> ${st.seam.plusPart}`,
      { size: 9.5, weight: 700, fill: isClean ? INK : ACCENT }
    ),
    svgText(
      fx + 10,
      fy + 35,
      st.morphStale
        ? `BASE SHIFT ${num(st.baseShiftMm, 2)} MM (>0.05) -> ${st.morphStaleCount}/${st.seam.points} MORPH PTS FLAGGED`
        : `3-ROW LOCK: minus1 + ${st.seam.points}-pt weld + plus1 · BASE SHIFT ${num(st.baseShiftMm, 2)} MM`,
      { size: 9, fill: MUTED }
    ),
  ];

  return out.join("\n");
};

const renderRevisionMarker = (
  nx: number,
  trackY: number,
  isAnn: boolean,
  isBea: boolean,
  staleFault: boolean
): string => {
  if (isAnn && isBea) {
    return svgText(nx, trackY + 24, "ANN+BEA", {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: INK,
    });
  }

  if (isAnn) {
    return svgText(nx, trackY + 24, "ANN SAW", {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: INK,
    });
  }

  if (isBea) {
    return svgText(nx, trackY + 24, "BEA SAW", {
      size: 9,
      weight: 700,
      anchor: "middle",
      fill: staleFault ? ACCENT : MUTED,
    });
  }

  return "";
};

const renderRevisionTrack = (
  rx: number,
  rw: number,
  st: BoxSwarmState
): string => {
  const ty = 88;
  const th = 92;
  const staleFault = st.fault === "stale_write_refused";
  const isClean = st.fault === "none";
  const startRev = Math.max(0, st.revision - 5);
  const trackY = ty + 48;

  const out: string[] = [
    svgRect(rx, ty, rw, th, {
      sw: staleFault ? SW_HEAVY : SW_OUTLINE,
      fill: SURFACE,
      stroke: staleFault ? ACCENT : INK,
    }),
    svgText(rx + 12, ty + 18, `EVENT LOG HEAD: R${st.revision}`, {
      size: 9.5,
      weight: 700,
      fill: INK,
    }),
    svgText(rx + rw - 12, ty + 18, st.lastActionLabel, {
      size: 9,
      weight: 700,
      anchor: "end",
      fill: isClean ? MUTED : ACCENT,
    }),
    svgLine(rx + 28, trackY, rx + rw - 28, trackY, {
      sw: SW_MED,
      stroke: RULE_STRONG,
    }),
  ];

  for (let i = 0; i < 6; i += 1) {
    const rev = startRev + i;
    const nx = rx + 28 + i * 65.6;
    const isHead = rev === st.revision;

    const marker = renderRevisionMarker(
      nx,
      trackY,
      rev === st.annSaw,
      rev === st.beaSaw,
      staleFault
    );

    out.push(
      svgCircle(nx, trackY, isHead ? 7 : 5, {
        sw: isHead ? SW_HEAVY : SW_OUTLINE,
        fill: isHead ? INK : SURFACE,
        stroke: isHead ? INK : RULE_STRONG,
      }),
      svgText(nx, trackY - 12, `R${rev}`, {
        size: 9,
        weight: isHead ? 700 : 400,
        anchor: "middle",
        fill: isHead ? INK : MUTED,
      })
    );

    if (marker.length > 0) {
      out.push(marker);
    }
  }

  return out.join("\n");
};

const renderSpockInvariants = (rx: number, st: BoxSwarmState): string => {
  const invariants: readonly {
    readonly name: string;
    readonly rule: string;
    readonly triggered: boolean;
  }[] = [
    {
      name: "nothing_overwritten",
      rule: `changed R${st.changed} <= saw`,
      triggered: st.fault === "stale_write_refused",
    },
    {
      name: "seams_need_both",
      rule: `Ann:${st.annAgrees ? "Y" : "N"} Bea:${st.beaAgrees ? "Y" : "N"}`,
      triggered: st.fault === "one_sided_seam_refused",
    },
    {
      name: "claims_hold",
      rule: st.claimHolder === 1 ? "Ann 20m lock" : "no active lock",
      triggered: st.fault === "claim_trespass_refused",
    },
    {
      name: "undo_is_your_own",
      rule: `R${st.revision} owner = Ann`,
      triggered: st.fault === "undo_others_refused",
    },
    {
      name: "one_holder",
      rule: "lapsed != active",
      triggered: false,
    },
    {
      name: "in_step",
      rule: `0 <= R${st.changed} <= R${st.revision}`,
      triggered: false,
    },
  ];

  const gy = 192;
  const colW = 186;
  const rowH = 44;
  const out: string[] = [];

  for (const [idx, inv] of invariants.entries()) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ix = rx + col * (colW + 12);
    const iy = gy + row * (rowH + 8);
    const stroke = inv.triggered ? ACCENT : INK;

    out.push(
      svgRect(ix, iy, colW, rowH, {
        sw: inv.triggered ? SW_HEAVY : SW_OUTLINE,
        fill: inv.triggered ? `url(#${IDS.hatchFault})` : SURFACE,
        stroke,
      })
    );

    if (inv.triggered) {
      out.push(
        svgRect(ix + 4, iy + 4, colW - 8, rowH - 8, {
          sw: SW_HAIR,
          fill: SURFACE,
          stroke: ACCENT,
        })
      );
    }

    out.push(
      svgBadge(ix + 8, iy + 7, inv.triggered ? "BLOCK" : "HELD", 40, 15, {
        fill: inv.triggered ? ACCENT : INK,
        textFill: SURFACE,
        size: 9,
      }),
      svgText(ix + 54, iy + 18, inv.name, {
        size: 9,
        weight: 700,
        fill: inv.triggered ? ACCENT : INK,
      }),
      svgText(ix + 10, iy + 36, inv.rule, {
        size: 9,
        fill: MUTED,
      })
    );
  }

  return out.join("\n");
};

const renderMorphStalenessBar = (
  rx: number,
  rw: number,
  st: BoxSwarmState
): string => {
  const my = 352;
  const mh = 58;
  const barX = rx + 12;
  const barW = rw - 24;
  const barY = my + 34;
  const threshX = barX + (MORPH_STALE_THRESHOLD_MM / 0.25) * barW;
  const valX = barX + (st.baseShiftMm / 0.25) * barW;

  return [
    svgRect(rx, my, rw, mh, {
      sw: st.morphStale ? SW_HEAVY : SW_OUTLINE,
      fill: SURFACE,
      stroke: INK,
    }),
    svgText(
      rx + 12,
      my + 18,
      "MORPH / WEIGHT STALENESS BAR (0.05 MM THRESHOLD)",
      {
        size: 9.2,
        weight: 700,
        fill: INK,
      }
    ),
    svgRect(barX, barY, barW, 10, {
      sw: SW_THIN,
      fill: SURFACE,
      stroke: RULE_STRONG,
    }),
    svgRect(barX, barY, Math.max(0, valX - barX), 10, {
      sw: SW_THIN,
      fill: st.morphStale ? `url(#${IDS.hatch45})` : INK,
      stroke: INK,
    }),
    svgLine(threshX, barY - 4, threshX, barY + 14, {
      sw: SW_HEAVY,
      stroke: INK,
    }),
    svgText(threshX + 5, barY - 2, "0.05 MM", {
      size: 9,
      weight: 700,
      fill: INK,
    }),
    svgText(barX + barW, barY - 2, `${num(st.baseShiftMm, 2)} MM`, {
      size: 9,
      weight: 700,
      anchor: "end",
      fill: st.morphStale ? INK : MUTED,
    }),
  ].join("\n");
};

const renderRightPanel = (st: BoxSwarmState): string => {
  const rx = 468;
  const rw = 384;

  return [
    svgLine(450, 56, 450, 412, {
      sw: SW_THIN,
      stroke: RULE_STRONG,
      dash: DASH_HIDDEN,
    }),
    svgBadge(rx, 60, "B", 22, 18, { size: 10 }),
    svgText(rx + 30, 73, "SQLITE LEDGER & SPOCK INVARIANTS", {
      size: 10.5,
      weight: 700,
      fill: INK,
    }),
    renderRevisionTrack(rx, rw, st),
    renderSpockInvariants(rx, st),
    renderMorphStalenessBar(rx, rw, st),
  ].join("\n");
};

const renderBoxSwarm = (
  params: Readonly<Record<string, number>>
): BlueprintFrame => {
  const st = solveBoxSwarm(params);

  const svgInner = [
    defsBlock(IDS),
    blueprintFrame({
      w: VB_W,
      h: VB_H,
      ids: IDS,
      badge: "SIM 06",
      title: "@RAT-STACK/BOX-MODELING · LIVE SEAM & COMMIT-RULE SIMULATOR",
      rightTag: "SPOCK 6 INVARIANTS · SQLITE",
      bottomStrip: `R${st.revision} · ${st.seam.label} (${st.seam.points} PT) · ${st.fault === "none" ? "ALL 6 SPOCK INVARIANTS HOLD" : "COMMIT GUARD BLOCKED ILLEGAL WRITE"}`,
    }),
    renderLeftPanel(st),
    renderRightPanel(st),
  ].join("\n");

  const readouts: readonly BlueprintReadout[] = [
    {
      id: "revision",
      label: "Ledger HEAD",
      value: `R${st.revision} (Ann R${st.annSaw} · Bea R${st.beaSaw})`,
      tone: st.fault === "stale_write_refused" ? "fault" : "normal",
    },
    {
      id: "seam",
      label: "Focused Seam",
      value: `${st.seam.label} · ${st.seam.points} pt (${st.seam.minusPart}/${st.seam.plusPart})`,
      tone: st.fault === "one_sided_seam_refused" ? "fault" : "normal",
    },
    {
      id: "commitGuard",
      label: "Commit Guard",
      value:
        st.fault === "none" ? "6/6 Spock invariants green" : st.lastActionLabel,
      tone: st.fault === "none" ? "normal" : "fault",
    },
    {
      id: "morphStale",
      label: "Morph Drift",
      value: st.morphStale
        ? `${num(st.baseShiftMm, 2)} mm (${st.morphStaleCount} pts flagged)`
        : `${num(st.baseShiftMm, 2)} mm (clean <=0.05)`,
      tone: st.morphStale ? "warn" : "normal",
    },
  ];

  return {
    svgInner,
    readouts,
    statusBanner: {
      tone: st.statusTone,
      text: st.statusText,
    },
  };
};

const defaultParams = {
  seamIndex: 0,
  revision: 12,
  changed: 12,
  annSaw: 12,
  beaSaw: 12,
  claimHolder: 0,
  annAgrees: 1,
  beaAgrees: 1,
  baseShiftMm: 0,
  faultCode: 0,
};

export const boxSwarmSim: BlueprintSimDefinition = {
  kind: "box-swarm",
  viewBox: `0 0 ${VB_W} ${VB_H}`,
  defaultParams,
  controls: [
    {
      type: "toggle",
      id: "seamIndex",
      label: "Inspect Seam",
      options: [
        { value: 0, label: "Lip (36 pt)" },
        { value: 1, label: "Neck (24 pt)" },
        { value: 2, label: "Wrist (12 pt)" },
        { value: 3, label: "Ear (12 pt)" },
      ],
    },
    {
      type: "range",
      id: "baseShiftMm",
      label: "Base Vertex Shift",
      min: 0,
      max: 0.25,
      step: 0.01,
      unit: " mm",
    },
    {
      type: "action",
      id: "joint_lip_commit",
      label: "Joint Seam Commit",
    },
    {
      type: "action",
      id: "stale_write_refused",
      label: "Test: Stale Write",
    },
    {
      type: "action",
      id: "one_sided_seam_refused",
      label: "Test: One-Sided Seam",
    },
    {
      type: "action",
      id: "claim_trespass_refused",
      label: "Test: Claim Trespass",
    },
    {
      type: "action",
      id: "undo_others_refused",
      label: "Test: Undo Peer",
    },
  ],
  onPointerDrag: (x, y, params) => {
    if (x < 445) {
      let best = DEFAULT_SEAM;
      let bestDist = Number.POSITIVE_INFINITY;

      for (const spec of SEAM_SPECS) {
        const d = Math.hypot(x - spec.x, y - spec.y);

        if (d < bestDist) {
          bestDist = d;
          best = spec;
        }
      }

      if (bestDist <= 64) {
        return {
          ...params,
          seamIndex: best.index,
          faultCode: 0,
        };
      }
    }

    return params;
  },
  onAction: (actionId, params) => {
    const rev = clamp(Math.round(finiteOr(params.revision, 12)), 0, 98);

    if (actionId === "joint_lip_commit") {
      const nextRev = rev + 1;

      return {
        ...params,
        revision: nextRev,
        changed: nextRev,
        annSaw: nextRev,
        beaSaw: nextRev,
        claimHolder: 0,
        annAgrees: 1,
        beaAgrees: 1,
        faultCode: 0,
      };
    }

    if (
      actionId === "stale_write_refused" ||
      actionId === "trigger_deliberate_break"
    ) {
      const nextRev = Math.max(rev, 12);

      return {
        ...params,
        seamIndex: 0,
        revision: nextRev,
        changed: nextRev,
        annSaw: nextRev,
        beaSaw: Math.max(0, nextRev - 2),
        claimHolder: 0,
        annAgrees: 1,
        beaAgrees: 1,
        faultCode: 1,
      };
    }

    if (actionId === "one_sided_seam_refused") {
      return {
        ...params,
        seamIndex: 0,
        annAgrees: 0,
        beaAgrees: 1,
        claimHolder: 0,
        faultCode: 2,
      };
    }

    if (actionId === "claim_trespass_refused") {
      return {
        ...params,
        seamIndex: 1,
        claimHolder: 1,
        annAgrees: 1,
        beaAgrees: 1,
        faultCode: 3,
      };
    }

    if (actionId === "undo_others_refused") {
      return {
        ...params,
        revision: Math.max(rev, 12),
        changed: Math.max(rev, 12),
        annSaw: Math.max(rev, 12),
        beaSaw: Math.max(rev, 12),
        claimHolder: 0,
        faultCode: 4,
      };
    }

    return params;
  },
  render: renderBoxSwarm,
};
