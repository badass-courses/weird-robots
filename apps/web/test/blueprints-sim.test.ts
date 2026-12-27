import { expect, it } from "@effect/vitest";

import {
  ALL_BLUEPRINT_SIMS,
  analyzeBlinkGap,
  blinkLidSim,
  blueprintSimRegistry,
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
} from "../src/features/blueprints/registry.js";
import type {
  BlueprintFrame,
  BlueprintSimDefinition,
} from "../src/features/blueprints/types.js";

const wrapSvg = (sim: BlueprintSimDefinition, frame: BlueprintFrame): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sim.viewBox}">${frame.svgInner}</svg>`;

const assertCleanSvg = (
  parser: DOMParser,
  sim: BlueprintSimDefinition,
  frame: BlueprintFrame,
  label: string
) => {
  const xml = wrapSvg(sim, frame);

  expect(frame.svgInner.length, `${label}: svgInner length`).toBeGreaterThan(
    200
  );
  expect(frame.readouts.length, `${label}: readouts`).toBeGreaterThanOrEqual(4);
  expect(xml, `${label}: no NaN`).not.toMatch(/\bNaN\b/u);
  expect(xml, `${label}: no Infinity`).not.toMatch(/\bInfinity\b/u);
  expect(xml, `${label}: no undefined`).not.toMatch(/\bundefined\b/u);
  expect(xml, `${label}: no script`).not.toMatch(/<script\b/iu);
  expect(xml, `${label}: no javascript:`).not.toMatch(/javascript:/iu);
  expect(frame.svgInner, `${label}: no external URL`).not.toMatch(
    /https?:\/\//iu
  );

  const fontMatches = [...xml.matchAll(/font-size="(?<size>[^"]+)"/gu)];

  expect(
    fontMatches.length,
    `${label}: expected font-size attributes`
  ).toBeGreaterThan(0);

  for (const m of fontMatches) {
    const raw = m.groups?.size ?? "";
    const val = Number(raw);

    expect(
      Number.isFinite(val) && val >= 9,
      `${label}: font-size="${raw}" violates >= 9.0 px hard floor`
    ).toBe(true);
  }

  const parsed = parser.parseFromString(xml, "image/svg+xml");

  expect(parsed.querySelector("parsererror"), `${label}: XML valid`).toBeNull();
  expect(parsed.documentElement.namespaceURI, `${label}: SVG ns`).toBe(
    "http://www.w3.org/2000/svg"
  );
};

const sweepFourBar = (parser: DOMParser) => {
  for (const crankMm of [20, 30, 55, 60, 65, 70]) {
    for (const crankDeg of [0, 45, 90, 151, 180, 180.01, 201, 209, 270, 359]) {
      const p = { ...fourBarSim.defaultParams, crankMm, crankDeg };

      assertCleanSvg(
        parser,
        fourBarSim,
        fourBarSim.render(p),
        `four-bar(${crankMm},${crankDeg})`
      );
    }
  }

  const fbDrag =
    fourBarSim.onPointerDrag?.(180, 140, fourBarSim.defaultParams) ??
    fourBarSim.defaultParams;

  assertCleanSvg(parser, fourBarSim, fourBarSim.render(fbDrag), "fb-drag");
};

const sweepHandEye = (parser: DOMParser) => {
  for (const o2Mode of [0, 1]) {
    for (const tillerMm of [22, 26, 30, 36, 40]) {
      for (const leverDeg of [-35, -15, 0, 15, 35]) {
        const p = { ...handEyeSim.defaultParams, o2Mode, tillerMm, leverDeg };

        assertCleanSvg(
          parser,
          handEyeSim,
          handEyeSim.render(p),
          `hand-eye(${o2Mode},${tillerMm},${leverDeg})`
        );
      }
    }
  }

  const heStep =
    handEyeSim.step?.(handEyeSim.defaultParams, 0.2) ??
    handEyeSim.defaultParams;

  const heDrag =
    handEyeSim.onPointerDrag?.(420, 300, handEyeSim.defaultParams) ??
    handEyeSim.defaultParams;

  assertCleanSvg(parser, handEyeSim, handEyeSim.render(heStep), "he-step");
  assertCleanSvg(parser, handEyeSim, handEyeSim.render(heDrag), "he-drag");
};

const sweepBlinkLid = (parser: DOMParser) => {
  for (const pivotOffsetMm of [-5, -2.5, 0, 2.5, 5]) {
    for (const blinkDeg of [0, 25, 45, 65]) {
      const p = { ...blinkLidSim.defaultParams, pivotOffsetMm, blinkDeg };

      assertCleanSvg(
        parser,
        blinkLidSim,
        blinkLidSim.render(p),
        `blink-lid(${pivotOffsetMm},${blinkDeg})`
      );
    }
  }

  const blAct =
    blinkLidSim.step?.(
      blinkLidSim.onAction?.("triggerBlink", blinkLidSim.defaultParams) ??
        blinkLidSim.defaultParams,
      0.12
    ) ?? blinkLidSim.defaultParams;

  const blDrag =
    blinkLidSim.onPointerDrag?.(240, 160, blinkLidSim.defaultParams) ??
    blinkLidSim.defaultParams;

  assertCleanSvg(parser, blinkLidSim, blinkLidSim.render(blAct), "bl-action");
  assertCleanSvg(parser, blinkLidSim, blinkLidSim.render(blDrag), "bl-drag");
};

const sweepConcentric = (parser: DOMParser) => {
  for (const eyeOdMm of [30, 24]) {
    for (const coupling of [0.75, 0]) {
      for (const pitchDeg of [-20, -10, 0, 10, 20]) {
        for (const blinkFrac of [0, 0.6, 1]) {
          const p = {
            ...concentricSectionSim.defaultParams,
            eyeOdMm,
            coupling,
            pitchDeg,
            blinkFrac,
          };

          assertCleanSvg(
            parser,
            concentricSectionSim,
            concentricSectionSim.render(p),
            `concentric(${eyeOdMm},${coupling},${pitchDeg},${blinkFrac})`
          );
        }
      }
    }
  }

  const csStep =
    concentricSectionSim.step?.(concentricSectionSim.defaultParams, 0.2) ??
    concentricSectionSim.defaultParams;

  const csBlink =
    concentricSectionSim.step?.(
      concentricSectionSim.onAction?.(
        "triggerBlink",
        concentricSectionSim.defaultParams
      ) ?? concentricSectionSim.defaultParams,
      0.12
    ) ?? concentricSectionSim.defaultParams;

  const csDrag =
    concentricSectionSim.onPointerDrag?.(
      620,
      160,
      concentricSectionSim.defaultParams
    ) ?? concentricSectionSim.defaultParams;

  assertCleanSvg(
    parser,
    concentricSectionSim,
    concentricSectionSim.render(csStep),
    "cs-step"
  );
  assertCleanSvg(
    parser,
    concentricSectionSim,
    concentricSectionSim.render(csBlink),
    "cs-blink"
  );
  assertCleanSvg(
    parser,
    concentricSectionSim,
    concentricSectionSim.render(csDrag),
    "cs-drag"
  );
};

const sweepEyeballQuad = (parser: DOMParser) => {
  for (const yawDeg of [-35, -14, 0, 14, 35]) {
    for (const pitchDeg of [-20, 0, 20]) {
      for (const blinkActive of [0, 1]) {
        const p = {
          ...eyeballQuadSim.defaultParams,
          yawDeg,
          pitchDeg,
          blinkActive,
          blinkElapsed: blinkActive === 1 ? 0.14 : 0,
        };

        const frame = eyeballQuadSim.render(p);

        assertCleanSvg(
          parser,
          eyeballQuadSim,
          frame,
          `eyeball-quad(${yawDeg},${pitchDeg},${blinkActive})`
        );

        for (const panel of frame.panels ?? []) {
          const panelXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${panel.viewBox}">${panel.svgInner}</svg>`;
          const parsed = parser.parseFromString(panelXml, "image/svg+xml");

          expect(
            parsed.querySelector("parsererror"),
            `eyeball-quad panel ${panel.id} XML valid`
          ).toBeNull();
        }
      }
    }
  }

  const eqStep =
    eyeballQuadSim.step?.(eyeballQuadSim.defaultParams, 0.04) ??
    eyeballQuadSim.defaultParams;

  const eqDrag =
    eyeballQuadSim.onPointerDrag?.(640, 420, eyeballQuadSim.defaultParams) ??
    eyeballQuadSim.defaultParams;

  assertCleanSvg(
    parser,
    eyeballQuadSim,
    eyeballQuadSim.render(eqStep),
    "eq-step"
  );
  assertCleanSvg(
    parser,
    eyeballQuadSim,
    eyeballQuadSim.render(eqDrag),
    "eq-drag"
  );
};

it("SIM 01 four-bar: continuous 20..70 mm crank, exact raw mu_min, non-jumping 180 deg lockup, and omega ratio", () => {
  const crankCtrl = fourBarSim.controls.find((c) => c.id === "crankMm");

  expect(crankCtrl?.type).toBe("range");

  if (crankCtrl?.type === "range") {
    expect(crankCtrl.min).toBe(20);
    expect(crankCtrl.max).toBe(70);
    expect(crankCtrl.step).toBe(5);
  }

  let minRocker = Number.POSITIVE_INFINITY;
  let maxRocker = Number.NEGATIVE_INFINITY;
  let minMu = Number.POSITIVE_INFINITY;
  let maxMu = Number.NEGATIVE_INFINITY;
  let minOmega = Number.POSITIVE_INFINITY;
  let maxOmega = Number.NEGATIVE_INFINITY;

  for (let deg = 0; deg <= 360; deg += 1) {
    const sol = solveFourBar(deg, 30);

    expect(sol.locked, `30 mm crank closes at ${deg}°`).toBe(false);
    expect(sol.grashofMarginMm).toBe(30);
    minRocker = Math.min(minRocker, sol.rockerDeg);
    maxRocker = Math.max(maxRocker, sol.rockerDeg);
    minMu = Math.min(minMu, sol.muDeg);
    maxMu = Math.max(maxMu, sol.muDeg);
    minOmega = Math.min(minOmega, sol.omegaRatio);
    maxOmega = Math.max(maxOmega, sol.omegaRatio);
  }

  const swing = maxRocker - minRocker;

  expect(Math.abs(minRocker - 92.05)).toBeLessThan(0.05);
  expect(Math.abs(maxRocker - 143.82)).toBeLessThan(0.05);
  expect(Math.abs(swing - 51.77)).toBeLessThan(0.05);
  expect(Math.abs(minMu - 49.99)).toBeLessThan(0.05);
  expect(Math.abs(maxMu - 108.03)).toBeLessThan(0.05);
  expect(minOmega).toBeLessThan(-0.3);
  expect(maxOmega).toBeGreaterThan(0.3);

  expect(Math.abs(solveFourBar(45, 30).muMinDeg - 49.99)).toBeLessThan(0.05);
  expect(Math.abs(solveFourBar(45, 65).muMinDeg - 20.85)).toBeLessThan(0.05);
  expect(Math.abs(solveFourBar(180, 65).muMinDeg - 20.85)).toBeLessThan(0.05);

  expect(solveFourBar(180, 55).locked).toBe(false);
  expect(solveFourBar(180, 60).grashofMarginMm).toBe(0);
  expect(solveFourBar(180, 60).locked).toBe(false);
  expect(solveFourBar(180, 65).locked).toBe(true);
  expect(solveFourBar(180, 65).grashofMarginMm).toBe(-5);
  expect(Math.abs(solveFourBar(180, 65).overReachMm - 5)).toBeLessThan(0.01);
  expect(solveFourBar(180, 70).locked).toBe(true);
  expect(solveFourBar(180, 70).grashofMarginMm).toBe(-10);

  const at180 = solveFourBar(180, 65);
  const at18001 = solveFourBar(180.01, 65);

  const jumpDist = Math.hypot(at18001.B.x - at180.B.x, at18001.B.y - at180.B.y);

  expect(jumpDist).toBeLessThan(0.01);

  const dragStart = {
    ...fourBarSim.defaultParams,
    crankMm: 65,
    crankDeg: 220,
    lockSide: -1,
  };

  const sLower1 = solveFourBar(180, 65, dragStart.lockSide);

  const dragEnd = fourBarSim.onPointerDrag?.(180, 232, dragStart) ?? dragStart;

  const sLower2 = solveFourBar(dragEnd.crankDeg ?? 180, 65, dragEnd.lockSide);

  const dragJump = Math.hypot(
    sLower2.B.x - sLower1.B.x,
    sLower2.B.y - sLower1.B.y
  );

  expect(dragJump).toBeLessThan(0.01);
});

it("SIM 01 four-bar: hides 51.77 deg swing and L2=60 boundary spoilers until user interacts", () => {
  expect(fourBarSim.autoPlay).toBe(false);

  const fDefault = fourBarSim.render(fourBarSim.defaultParams);

  expect(fDefault.svgInner).not.toMatch(
    /51\.77|GRASHOF BOUNDARY AT L2 = 60 MM/u
  );
  expect(fDefault.statusBanner?.text ?? "").not.toMatch(
    /51\.77|GRASHOF BOUNDARY AT L2 = 60 MM/u
  );
  expect(fDefault.readouts.map((r) => r.value).join(" ")).not.toMatch(
    /51\.77|GRASHOF BOUNDARY AT L2 = 60 MM/u
  );
  expect(fDefault.svgInner).toMatch(/Drag crank 360° to measure swing/u);
  expect(fDefault.svgInner).toMatch(/SLIDE L2 CRANK LENGTH TO TEST LIMITS/u);
  expect(fDefault.svgInner).toMatch(/\?° SWEEP/u);
  expect(fDefault.svgInner).not.toMatch(/marker-start="url\(#bp-arrow-fb\)"/u);

  const fMovedDeg = fourBarSim.render({
    ...fourBarSim.defaultParams,
    crankDeg: 90,
  });

  expect(fMovedDeg.svgInner).toMatch(/marker-start="url\(#bp-arrow-fb\)"/u);
  expect(fMovedDeg.svgInner).toMatch(/51\.77° SWEEP/u);
  expect(fMovedDeg.svgInner).toMatch(/GRASHOF BOUNDARY AT L2 = 60 MM/u);
  expect(fMovedDeg.statusBanner?.text ?? "").toMatch(/51\.77° swing/u);
  expect(
    fMovedDeg.readouts.find((r) => r.id === "rockerDeg")?.value ?? ""
  ).toMatch(/51\.77° swing/u);

  const fMovedMm = fourBarSim.render({
    ...fourBarSim.defaultParams,
    crankMm: 35,
  });

  expect(fMovedMm.svgInner).toMatch(/GRASHOF BOUNDARY AT L2 = 60 MM/u);
  expect(fMovedMm.svgInner).toMatch(/Swing: /u);
});

it("SIM 01 four-bar: 201 deg brad zone, deliberate-break actions, and step loop", () => {
  const f201 = fourBarSim.render({
    ...fourBarSim.defaultParams,
    crankDeg: 201,
    crankMm: 30,
  });

  expect(f201.svgInner).toMatch(/INVERT LEFT BRAD/u);

  for (const actionId of ["trigger_deliberate_break", "crank_65mm_lockup"]) {
    const breakParams = fourBarSim.onAction?.(
      actionId,
      fourBarSim.defaultParams
    );

    expect(breakParams?.crankMm).toBe(65);
    expect(breakParams?.crankDeg).toBe(180);

    const fLocked = fourBarSim.render(breakParams ?? fourBarSim.defaultParams);

    expect(fLocked.statusBanner?.tone).toBe("fault");
    expect(fLocked.statusBanner?.text).toMatch(/GRASHOF LOCKUP/u);
    expect(fLocked.svgInner).toMatch(/20\.85°/u);
    expect(fLocked.svgInner).toMatch(/CRANK = SERVO HORN/u);
  }

  const p30Start = {
    ...fourBarSim.defaultParams,
    crankDeg: 350,
    crankMm: 30,
  };

  const p30Next = fourBarSim.step?.(p30Start, 0.2) ?? p30Start;

  expect(p30Next.crankDeg ?? 360).toBeLessThan(20);

  let p65 = fourBarSim.step?.(
    { ...fourBarSim.defaultParams, crankDeg: 145, crankMm: 65, dir: 1 },
    0.05
  );

  for (let i = 0; i < 40; i += 1) {
    const current = p65 ?? fourBarSim.defaultParams;
    const s = solveFourBar(current.crankDeg ?? 0, 65, current.lockSide);

    expect(s.locked, `65 mm bounce unlocked at step ${i}`).toBe(false);
    p65 = fourBarSim.step?.(current, 0.05);
  }
});

it("SIM 02 hand-eye: fixed O2 default, re-centered toggle, 22..40 mm tiller, contact and iris window occlusion", () => {
  expect(handEyeSim.defaultParams.o2Mode).toBe(0);

  for (const tiller of [22, 26, 30, 36, 40]) {
    const fixedSol = solveHandEye(0, tiller, 0);

    expect(fixedSol.O2.x).toBe(54);
    expect(fixedSol.O2.y).toBe(0);

    if (tiller !== 30) {
      expect(Math.abs(fixedSol.eyeYawDeg)).toBeGreaterThan(0.2);
    }

    const recenterSol = solveHandEye(0, tiller, 1);

    expect(recenterSol.O2.y).toBe(tiller - 30);
    expect(Math.abs(recenterSol.eyeYawDeg)).toBeLessThan(0.01);
  }

  let minMu30 = Number.POSITIVE_INFINITY;
  let minCl30 = Number.POSITIVE_INFINITY;
  let minEdge30 = Number.POSITIVE_INFINITY;

  for (let ld = -35; ld <= 35; ld += 1) {
    const sol = solveHandEye(ld, 30, 0);

    expect(sol.closed, `30 mm tiller closes at ${ld}°`).toBe(true);
    expect(Math.abs(sol.eyeYawDeg - ld)).toBeLessThan(0.01);
    expect(sol.irisWindowOccluded).toBe(false);
    minMu30 = Math.min(minMu30, sol.muEffDeg);
    minCl30 = Math.min(minCl30, sol.centerlineClearMm);
    minEdge30 = Math.min(minEdge30, sol.edgeClearMm);
  }

  expect(Math.abs(minMu30 - 55)).toBeLessThan(0.05);
  expect(Math.abs(minCl30 - 4.57)).toBeLessThan(0.05);
  expect(minEdge30).toBeGreaterThan(1.5);

  for (const o2Mode of [0, 1]) {
    for (let tiller = 22; tiller <= 40; tiller += 2) {
      for (const ld of [-35, -15, 0, 15, 35]) {
        const sol = solveHandEye(ld, tiller, o2Mode);

        expect(
          sol.closed,
          `o2Mode=${o2Mode} tiller=${tiller} lever=${ld}`
        ).toBe(true);
      }
    }
  }

  const sol22 = solveHandEye(35, 22, 0);

  expect(sol22.edgeClearMm).toBeLessThanOrEqual(0);
  expect(Math.abs(sol22.eyeYawDeg)).toBeGreaterThan(37.7);
  expect(sol22.irisWindowOccluded).toBe(true);

  const breakParams = handEyeSim.onAction?.(
    "short_tiller_bind",
    handEyeSim.defaultParams
  );

  expect(breakParams?.tillerMm).toBe(22);
  expect(breakParams?.leverDeg).toBe(35);
  expect(breakParams?.o2Mode).toBe(0);

  const fScrape = handEyeSim.render(breakParams ?? handEyeSim.defaultParams);

  expect(fScrape.statusBanner?.tone).toBe("fault");
  expect(fScrape.statusBanner?.text).toMatch(/PUSHROD SCRAPES BALL/u);
  expect(fScrape.svgInner).toMatch(/IRIS CLIP &gt;37\.7°/u);

  const solOcc = solveHandEye(-35, 26, 0);

  expect(solOcc.edgeClearMm).toBeGreaterThan(0);
  expect(solOcc.irisWindowOccluded).toBe(true);

  const fOcc = handEyeSim.render({
    ...handEyeSim.defaultParams,
    tillerMm: 26,
    leverDeg: -35,
    o2Mode: 0,
  });

  expect(fOcc.statusBanner?.tone).toBe("warn");
  expect(fOcc.statusBanner?.text).toMatch(/IRIS WINDOW OCCLUSION/u);

  const fDefault = handEyeSim.render(handEyeSim.defaultParams);

  expect(fDefault.svgInner).toMatch(/25 mm alt hole \(closer tiller\)/u);
  const tillerCtrl = handEyeSim.controls.find((c) => c.id === "tillerMm");

  expect(tillerCtrl?.type).toBe("range");

  if (tillerCtrl?.type === "range") {
    expect(tillerCtrl.step).toBe(1);
  }

  expect(fDefault.svgInner).not.toMatch(/hits ball|1\.36:1|0\.75:1|±37\.7°/u);

  const labels = fScrape.readouts.map((r) => r.label);

  expect(labels).toContain("Straw-to-Ball Edge");
  expect(labels).toContain("Straw Centerline");
  expect(labels).toContain("Window Rim");
});

it("SIM 03 blink-lid: signed -5..+5 mm offset, BALL COLLISION, open vs closed collision, and 360 ms blink", () => {
  const offsetCtrl = blinkLidSim.controls.find((c) => c.id === "pivotOffsetMm");

  expect(offsetCtrl?.type).toBe("range");

  if (offsetCtrl?.type === "range") {
    expect(offsetCtrl.min).toBe(-5);
    expect(offsetCtrl.max).toBe(5);
    expect(offsetCtrl.step).toBe(0.5);
  }

  const blinkCtrl = blinkLidSim.controls.find((c) => c.id === "triggerBlink");

  expect(blinkCtrl?.label).toBe("Blink (120 ms)");

  const fBlinkDefault = blinkLidSim.render(blinkLidSim.defaultParams);

  expect(fBlinkDefault.svgInner).toMatch(
    /Try shifting pivot offset \(-5\.\.\+5 mm\)/u
  );
  expect(fBlinkDefault.svgInner).not.toMatch(/Rule: ball center/u);

  for (let blink = 0; blink <= 65; blink += 5) {
    const gap = analyzeBlinkGap(blink, 0);

    expect(Math.abs(gap.minGapMm - 3)).toBeLessThan(1e-6);
    expect(Math.abs(gap.maxGapMm - 3)).toBeLessThan(1e-6);
    expect(Math.abs(gap.worstGapMm - 3)).toBeLessThan(1e-6);
    expect(gap.scrapeSpan).toBeNull();
  }

  const gAftOpen = analyzeBlinkGap(0, -5);

  expect(gAftOpen.minGapMm).toBeLessThan(0);
  expect(Math.abs(gAftOpen.closedMinGapMm - -2)).toBeLessThan(1e-6);
  expect(Math.abs(gAftOpen.worstGapMm - -2)).toBeLessThan(1e-6);

  const gAftClosed = analyzeBlinkGap(65, -5);

  expect(Math.abs(gAftClosed.minGapMm - -2)).toBeLessThan(1e-6);
  expect(gAftClosed.scrapeSpan).not.toBeNull();

  const breakParams = blinkLidSim.onAction?.(
    "pivot_offset_5mm",
    blinkLidSim.defaultParams
  );

  expect(breakParams?.pivotOffsetMm).toBe(-5);
  expect(breakParams?.blinkDeg).toBe(65);

  const fScrape = blinkLidSim.render(breakParams ?? blinkLidSim.defaultParams);

  expect(fScrape.statusBanner?.tone).toBe("fault");
  expect(fScrape.statusBanner?.text).toMatch(/BALL COLLISION/u);
  expect(fScrape.statusBanner?.text).not.toMatch(/CORNEA/iu);
  expect(fScrape.svgInner).not.toMatch(/CORNEA/iu);
  expect(fScrape.readouts.find((r) => r.id === "minGap")?.value).toBe(
    "-2.00 mm"
  );

  const gFwdClosed = analyzeBlinkGap(65, 5);

  expect(gFwdClosed.minGapMm).toBeGreaterThan(1);
  expect(Math.abs(gFwdClosed.maxGapMm - 8)).toBeLessThan(1e-6);

  let p =
    blinkLidSim.onAction?.("triggerBlink", blinkLidSim.defaultParams) ??
    blinkLidSim.defaultParams;

  let maxBlinkSeen = 0;

  for (let i = 0; i < 20; i += 1) {
    p = blinkLidSim.step?.(p, 0.025) ?? p;
    maxBlinkSeen = Math.max(maxBlinkSeen, p.blinkDeg ?? 0);
  }

  expect(maxBlinkSeen).toBeGreaterThan(60);
  expect(p.blinkDeg).toBe(0);
});

it("SIM 04 concentric-section: flush cornea 0.80 mm gap, constant-length pushrod, 10 mm horn, and live blink", () => {
  for (const eyeOdMm of [30, 24]) {
    const baseRodLen = solveConcentricSection(eyeOdMm, 0, 0.75, 0).rodLengthMm;

    for (const pitchDeg of [-20, -15, -10, -5, 0, 5, 10, 15, 20]) {
      for (const blinkFrac of [0, 0.5, 1]) {
        const st = solveConcentricSection(eyeOdMm, pitchDeg, 0.75, blinkFrac);

        expect(Math.abs(st.scleraGapMm - 0.8)).toBeLessThan(1e-9);
        expect(Math.abs(st.corneaGapMm - 0.8)).toBeLessThan(1e-9);
        expect(st.rCorneaOutMm).toBe(st.rEyeMm);

        const measuredRod = Math.hypot(
          st.lugPtMm.x - st.hornTipMm.x,
          st.lugPtMm.y - st.hornTipMm.y
        );

        expect(Math.abs(measuredRod - baseRodLen)).toBeLessThan(1e-6);

        const measuredHorn = Math.hypot(
          st.hornTipMm.x - st.servoShaftMm.x,
          st.hornTipMm.y - st.servoShaftMm.y
        );

        expect(Math.abs(measuredHorn - 10)).toBeLessThan(1e-6);
        expect(st.muEffDeg).toBeGreaterThan(25);
      }
    }
  }

  const s30Coupled = solveConcentricSection(30, 20, 0.75, 0);

  expect(s30Coupled.upperLidPitchDeg).toBe(15);
  expect(s30Coupled.wallMm).toBe(2);
  expect(s30Coupled.irisOccluded).toBe(false);
  expect(s30Coupled.visibleIrisPct).toBeGreaterThan(84);

  const s30Static = solveConcentricSection(30, 20, 0, 0);

  expect(s30Static.upperLidPitchDeg).toBe(0);
  expect(s30Static.irisOccluded).toBe(true);
  expect(s30Static.visibleIrisPct).toBeLessThan(65);

  const sBlinkShut = solveConcentricSection(30, 0, 0.75, 1);

  expect(sBlinkShut.visibleIrisPct).toBe(0);

  const stareParams = concentricSectionSim.onAction?.(
    "mannequin_stare",
    concentricSectionSim.defaultParams
  );

  expect(stareParams?.coupling).toBe(0);
  expect(stareParams?.pitchDeg).toBe(20);

  const fStatic = concentricSectionSim.render(
    stareParams ?? concentricSectionSim.defaultParams
  );

  expect(fStatic.statusBanner?.tone).toBe("warn");
  expect(fStatic.statusBanner?.text).toMatch(/STATIC LID OCCLUDES IRIS/u);
  expect(fStatic.svgInner).toMatch(/6 PX\/MM/u);
  expect(fStatic.svgInner).toMatch(/M2 PIVOT BOSS \+ FASTENER ENVELOPE/u);

  const s24 = solveConcentricSection(24, 0, 0.75, 0);

  expect(s24.wallMm).toBe(0.9);
  expect(s24.thinWall).toBe(true);
  expect(Math.abs(s24.m2ClearanceMm)).toBeLessThan(1e-6);

  const scaleParams = concentricSectionSim.onAction?.(
    "scale_24mm_collapse",
    concentricSectionSim.defaultParams
  );

  expect(scaleParams?.eyeOdMm).toBe(24);

  const f24 = concentricSectionSim.render(
    scaleParams ?? concentricSectionSim.defaultParams
  );

  const wallReadout = f24.readouts.find((r) => r.id === "scleraWall");

  expect(wallReadout?.tone).toBe("warn");
  expect(wallReadout?.value).toMatch(/0\.9 mm/u);
});

it("SIM 04 concentric-section: triggerBlink runs open -> shut -> open", () => {
  const blinkCtrl = concentricSectionSim.controls.find(
    (c) => c.id === "triggerBlink"
  );

  expect(blinkCtrl?.type).toBe("action");
  expect(blinkCtrl?.label).toBe("Blink (120 ms)");

  let p =
    concentricSectionSim.onAction?.(
      "triggerBlink",
      concentricSectionSim.defaultParams
    ) ?? concentricSectionSim.defaultParams;

  let maxBlink = 0;

  for (let i = 0; i < 20; i += 1) {
    p = concentricSectionSim.step?.(p, 0.025) ?? p;
    maxBlink = Math.max(maxBlink, p.blinkFrac ?? 0);
  }

  expect(maxBlink).toBeGreaterThan(0.95);
  expect(p.blinkFrac).toBe(0);
});

it("SIM 00 eyeball-quad: 4-servo 4-panel 3D quad view, 0.75x lid coupling, and readouts", () => {
  const s0 = solveEyeballQuad(0, 0, 0);

  expect(s0.upperFrontDeg).toBe(32);
  expect(s0.lowerFrontDeg).toBe(-30);

  const sUp = solveEyeballQuad(20, 20, 0);

  expect(Math.abs(sUp.upperFrontDeg - 47)).toBeLessThan(1e-6);
  expect(Math.abs(sUp.lowerFrontDeg - -25)).toBeLessThan(1e-6);

  const sBlink = solveEyeballQuad(0, 0, 1);

  expect(sBlink.upperFrontDeg).toBeLessThanOrEqual(-5.9);
  expect(sBlink.upperLidLug.y).not.toBe(s0.upperLidLug.y);
  expect(sBlink.lowerLidLug.y).not.toBe(s0.lowerLidLug.y);
  expect(sBlink.upperLidHornTip.z).not.toBe(s0.upperLidHornTip.z);
  expect(sBlink.lowerLidHornTip.z).not.toBe(s0.lowerLidHornTip.z);

  const frame = eyeballQuadSim.render(eyeballQuadSim.defaultParams);

  expect(frame.panels).toHaveLength(4);
  expect(frame.panels?.map((p) => p.id)).toEqual([
    "top",
    "rear",
    "right",
    "iso",
  ]);
  expect(frame.panels?.[3]?.touchDrag).toBe(true);
  expect(frame.readouts.map((r) => r.label)).toEqual([
    "Yaw",
    "Pitch",
    "Up Lid",
    "Blink",
  ]);

  const topSvg = frame.panels?.[0]?.svgInner ?? "";

  expect(topSvg).toMatch(/>UP</u);
  expect(topSvg).toMatch(/>LO</u);
  expect(topSvg).toMatch(/>PI</u);
  expect(topSvg).toMatch(/>YW</u);
  expect(topSvg).toMatch(/4× MG90S BANK/u);

  const rearSvg = frame.panels?.[1]?.svgInner ?? "";

  expect(rearSvg).toMatch(/UP LID LUG/u);
  expect(rearSvg).toMatch(/LO LID LUG/u);
  expect(rearSvg).toMatch(/PITCH LUG/u);
  expect(rearSvg).toMatch(/YAW LUG/u);
});

it("SIM 00 eyeball-quad: ballistic saccades, blink action, and mouse/touch steering", () => {
  const tapped =
    eyeballQuadSim.onPanelPointer?.(
      "iso",
      216,
      152,
      eyeballQuadSim.defaultParams,
      "tap"
    ) ?? eyeballQuadSim.defaultParams;

  expect(tapped.blinkActive).toBe(1);

  const dragged =
    eyeballQuadSim.onPanelPointer?.(
      "iso",
      360,
      60,
      eyeballQuadSim.defaultParams,
      "drag"
    ) ?? eyeballQuadSim.defaultParams;

  expect(dragged.yawDeg ?? 0).toBeGreaterThan(20);
  expect(dragged.pitchDeg ?? 0).toBeGreaterThan(10);

  let p =
    eyeballQuadSim.onAction?.("triggerBlink", eyeballQuadSim.defaultParams) ??
    eyeballQuadSim.defaultParams;

  for (let i = 0; i < 30; i += 1) {
    p = eyeballQuadSim.step?.(p, 0.02) ?? p;
  }

  expect(p.blinkActive).toBe(0);
});

const sweepJumperXray = (parser: DOMParser) => {
  for (const xrayPct of [0, 50, 85, 100]) {
    for (const harnessLayer of [0, 1, 2, 3]) {
      for (const gaitMode of [0, 1, 2, 3]) {
        const p = {
          ...jumperXraySim.defaultParams,
          gaitMode,
          harnessLayer,
          phaseDeg: gaitMode * 75,
          xrayPct,
        };

        assertCleanSvg(
          parser,
          jumperXraySim,
          jumperXraySim.render(p),
          `jumper-xray(${xrayPct},${harnessLayer},${gaitMode})`
        );
      }
    }
  }

  const dragged =
    jumperXraySim.onPointerDrag?.(440, 220, jumperXraySim.defaultParams) ??
    jumperXraySim.defaultParams;

  const stepped =
    jumperXraySim.step?.(dragged, 0.25) ?? jumperXraySim.defaultParams;

  assertCleanSvg(
    parser,
    jumperXraySim,
    jumperXraySim.render(stepped),
    "jumper-xray-drag-step"
  );
};

it("SIM 05 jumper-xray: 22-DoF kinematics from jumper.xml, X-ray cutaway, orbit drag, and gait loop", () => {
  const solved = solveJumperXray(jumperXraySim.defaultParams);
  const totalDof = solved.limbs.reduce((sum, limb) => sum + limb.dof, 0);

  expect(solved.limbs).toHaveLength(6);
  expect(totalDof).toBe(22);
  expect(solved.spanXMm).toBeGreaterThan(220);
  expect(solved.spanYMm).toBeGreaterThan(260);

  const dragged =
    jumperXraySim.onPointerDrag?.(500, 300, jumperXraySim.defaultParams) ??
    jumperXraySim.defaultParams;

  expect(dragged.yawDeg ?? 0).toBeGreaterThan(60);
  expect(dragged.pitchDeg ?? 0).toBeGreaterThan(50);

  const next =
    jumperXraySim.step?.(jumperXraySim.defaultParams, 0.5) ??
    jumperXraySim.defaultParams;

  expect(next.phaseDeg).toBeCloseTo(60, 4);
});

const sweepBoxSwarm = (parser: DOMParser) => {
  for (const seamIndex of [0, 1, 2, 3]) {
    for (const baseShiftMm of [0, 0.05, 0.06, 0.15, 0.25]) {
      const p = { ...boxSwarmSim.defaultParams, seamIndex, baseShiftMm };

      assertCleanSvg(
        parser,
        boxSwarmSim,
        boxSwarmSim.render(p),
        `box-swarm(${seamIndex},${baseShiftMm})`
      );
    }
  }

  for (const actionId of [
    "joint_lip_commit",
    "stale_write_refused",
    "one_sided_seam_refused",
    "claim_trespass_refused",
    "undo_others_refused",
  ]) {
    const next =
      boxSwarmSim.onAction?.(actionId, boxSwarmSim.defaultParams) ??
      boxSwarmSim.defaultParams;

    assertCleanSvg(
      parser,
      boxSwarmSim,
      boxSwarmSim.render(next),
      `box-swarm(${actionId})`
    );
  }

  const clicked =
    boxSwarmSim.onPointerDrag?.(224, 192, boxSwarmSim.defaultParams) ??
    boxSwarmSim.defaultParams;

  assertCleanSvg(
    parser,
    boxSwarmSim,
    boxSwarmSim.render(clicked),
    "box-swarm-click-neck"
  );
};

it("SIM 06 box-swarm: 7-part seam graph, 0.05 mm morph staleness threshold, joint commit, and 4 Spock fault blocks", () => {
  const clean = solveBoxSwarm(boxSwarmSim.defaultParams);

  expect(clean.seam.id).toBe("lip");
  expect(clean.seam.points).toBe(36);
  expect(clean.morphStale).toBe(false);
  expect(clean.statusTone).toBe("ok");

  const stale = solveBoxSwarm({
    ...boxSwarmSim.defaultParams,
    baseShiftMm: 0.08,
  });

  expect(stale.morphStale).toBe(true);
  expect(stale.morphStaleCount).toBeGreaterThan(0);
  expect(stale.statusTone).toBe("warn");

  const joint =
    boxSwarmSim.onAction?.("joint_lip_commit", boxSwarmSim.defaultParams) ??
    boxSwarmSim.defaultParams;

  expect(joint.revision).toBe(13);

  for (const scenario of [
    "stale_write_refused",
    "one_sided_seam_refused",
    "claim_trespass_refused",
    "undo_others_refused",
  ]) {
    const faultParams =
      boxSwarmSim.onAction?.(scenario, boxSwarmSim.defaultParams) ??
      boxSwarmSim.defaultParams;

    const frame = boxSwarmSim.render(faultParams);

    expect(frame.statusBanner?.tone, scenario).toBe("fault");
    expect(frame.statusBanner?.text, scenario).toMatch(/REFUSED/u);
  }

  const pickedNeck =
    boxSwarmSim.onPointerDrag?.(224, 192, boxSwarmSim.defaultParams) ??
    boxSwarmSim.defaultParams;

  expect(pickedNeck.seamIndex).toBe(1);
});

it("All 7 sims: unique defs IDs, >= 9.0 px font floor, and valid SVG XML across full sweeps", () => {
  expect(ALL_BLUEPRINT_SIMS).toHaveLength(7);
  expect(Object.keys(blueprintSimRegistry).toSorted()).toEqual([
    "blink-lid",
    "box-swarm",
    "concentric-section",
    "eyeball-quad",
    "four-bar",
    "hand-eye",
    "jumper-xray",
  ]);

  const seenIds = new Map<string, string>();

  for (const sim of ALL_BLUEPRINT_SIMS) {
    const frame = sim.render(sim.defaultParams);
    const idMatches = [...frame.svgInner.matchAll(/\bid="(?<id>[^"]+)"/gu)];

    expect(idMatches.length, `${sim.kind} defs IDs`).toBeGreaterThanOrEqual(4);

    for (const m of idMatches) {
      const id = m.groups?.id ?? "";

      expect(
        seenIds.has(id),
        `Duplicate SVG id="${id}" between ${seenIds.get(id) ?? ""} and ${sim.kind}`
      ).toBe(false);
      seenIds.set(id, sim.kind);
    }
  }

  const parser = new DOMParser();

  sweepFourBar(parser);
  sweepHandEye(parser);
  sweepBlinkLid(parser);
  sweepConcentric(parser);
  sweepEyeballQuad(parser);
  sweepJumperXray(parser);
  sweepBoxSwarm(parser);
});
