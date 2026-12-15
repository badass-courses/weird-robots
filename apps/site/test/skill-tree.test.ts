// @effect-diagnostics-next-line nodeBuiltinImport:off -- Read canonical JSON fixture in a synchronous unit test.
import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  ancestorsOf,
  BRANCH_CODE,
  layoutSkillTree,
  layoutSkillTreeOrthogonal,
  SkillTreeSchema,
  uniquePatternsOf,
  unlocksOf,
  validateSkillTree,
} from "../src/skill-tree.ts";
import type {
  OrthogonalSkillLayout,
  OrthogonalSkillNodeBox,
  SkillTreeAxis,
} from "../src/skill-tree.ts";

const rawJson = readFileSync(
  new URL("../../../.brain/data/skill-tree.json", import.meta.url),
  "utf-8"
);

const decodeSkillTree = Schema.decodeUnknownSync(
  Schema.fromJsonString(SkillTreeSchema)
);

const byIdOrder = (left: string, right: string) =>
  left.localeCompare(right, "en");

it("decodes, validates, and lays out the canonical skill tree with zero cycles", () => {
  const tree = decodeSkillTree(rawJson);

  expect(() => {
    validateSkillTree(tree);
  }).not.toThrow();
  expect(tree.skills.length).toBeGreaterThanOrEqual(18);

  const layout = layoutSkillTree(tree);

  expect(layout.nodes).toHaveLength(tree.skills.length);
  expect(layout.edges.length).toBeGreaterThan(20);

  expect(tree.spaces.map(({ id }) => id)).toEqual(["desk", "garage", "flex"]);
  expect(tree.branches.some(({ id }) => id === "video")).toBe(true);
  expect(tree.skills.every((skill) => skill.patterns.length > 0)).toBe(true);
  expect(uniquePatternsOf(tree).length).toBeGreaterThanOrEqual(8);
  expect(
    tree.skills.filter((skill) => skill.space === "desk").length
  ).toBeGreaterThanOrEqual(10);
  expect(
    tree.skills.filter((skill) => skill.space === "flex").length
  ).toBeGreaterThanOrEqual(3);

  const dynamicAncestors = ancestorsOf(tree, "dynamic-legged-foc");

  expect(dynamicAncestors.has("can-qdd-foc")).toBe(true);
  expect(dynamicAncestors.has("bench-power")).toBe(true);
  expect(dynamicAncestors.has("print-tolerances")).toBe(true);
  expect(unlocksOf(tree, "bench-power").length).toBeGreaterThanOrEqual(3);
});

it("rejects backward or missing prerequisites", () => {
  const tree = decodeSkillTree(rawJson);

  const broken = {
    ...tree,
    skills: tree.skills.map((skill) =>
      skill.id === "bench-power" ? { ...skill, requires: ["wire-edm"] } : skill
    ),
  };

  expect(() => {
    validateSkillTree(broken);
  }).toThrow(/must sit after/u);

  const dangling = {
    ...tree,
    skills: tree.skills.map((skill) =>
      skill.id === "wire-edm"
        ? { ...skill, requires: ["nonexistent-skill"] }
        : skill
    ),
  };

  expect(() => {
    validateSkillTree(dangling);
  }).toThrow(/unknown skill/u);
});

it("wires all five side quests to their exact skill nodes and updates bench-power E-stop proof", () => {
  const tree = decodeSkillTree(rawJson);

  const expectedByHref = {
    "/projects/eyeball/servo-types": [
      "mcu-serial-pwm",
      "servo-streaming",
      "smt-pick-and-place",
      "multi-cam-shop-edit",
      "can-qdd-foc",
    ],
    "/projects/eyeball/electronics-and-pcb": [
      "bench-power",
      "mcu-serial-pwm",
      "smt-pick-and-place",
    ],
    "/projects/eyeball/materials-and-manufacturing": [
      "print-tolerances",
      "cnc-aluminum",
      "injection-molding",
    ],
    "/projects/eyeball/linkages-and-transmission": [
      "gearboxes-mechanisms",
      "kinematics-frames",
    ],
    "/projects/parol6/steppers-vs-foc": [
      "kinematics-frames",
      "can-qdd-foc",
      "imitation-learning",
      "dynamic-legged-foc",
      "contact-manipulation",
    ],
  } as const;

  for (const [href, expectedSkillIds] of Object.entries(expectedByHref)) {
    const actualSkillIds = tree.skills
      .filter((skill) =>
        (skill.sideQuests ?? []).some((link) => link.href === href)
      )
      .map(({ id }) => id);

    expect(actualSkillIds.toSorted(byIdOrder)).toEqual(
      expectedSkillIds.toSorted(byIdOrder)
    );
  }

  const withoutSideQuests = tree.skills.filter(
    (skill) => skill.sideQuests === undefined
  );

  expect(withoutSideQuests.length).toBeGreaterThan(0);

  const benchPower = tree.skills.find((skill) => skill.id === "bench-power");

  expect(benchPower?.proof).toContain(
    "verify a normally-closed E-stop reports open and a switched mains strip cuts power"
  );
  expect(benchPower?.proof).not.toContain("E-stop breaks power");
});

const INTERIOR_EPS = 1e-3;

const SVG_PATH_PATTERN =
  /^M-?\d+\.\d,-?\d+\.\d(?: [LQ]-?\d+\.\d,-?\d+\.\d(?: -?\d+\.\d,-?\d+\.\d)?)+$/u;

const segmentIntersectsBoxInterior = (
  p1: readonly [number, number],
  p2: readonly [number, number],
  box: OrthogonalSkillNodeBox,
  eps: number
): boolean => {
  const minX = box.x + eps;
  const maxX = box.x + box.width - eps;
  const minY = box.y + eps;
  const maxY = box.y + box.height - eps;
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];

  const planes: readonly (readonly [number, number])[] = [
    [-dx, p1[0] - minX],
    [dx, maxX - p1[0]],
    [-dy, p1[1] - minY],
    [dy, maxY - p1[1]],
  ];

  let t0 = 0;
  let t1 = 1;

  for (const [p, q] of planes) {
    if (p === 0) {
      if (q < 0) {
        return false;
      }
    } else {
      const ratio = q / p;

      if (p < 0) {
        if (ratio > t1) {
          return false;
        }

        if (ratio > t0) {
          t0 = ratio;
        }
      } else {
        if (ratio < t0) {
          return false;
        }

        if (ratio < t1) {
          t1 = ratio;
        }
      }
    }
  }

  return t0 <= t1;
};

const boxesOverlap = (
  left: OrthogonalSkillNodeBox,
  right: OrthogonalSkillNodeBox
): boolean =>
  left.x < right.x + right.width &&
  left.x + left.width > right.x &&
  left.y < right.y + right.height &&
  left.y + left.height > right.y;

const assertZeroBoxCrossings = (
  layout: OrthogonalSkillLayout,
  axis: SkillTreeAxis
): void => {
  const nodeById = new Map(layout.nodes.map((node) => [node.skill.id, node]));
  const nonEndpointCrossings: string[] = [];
  const endpointCrossings: string[] = [];
  const edgeIds = new Set<string>();

  for (const edge of layout.edges) {
    expect(edgeIds.has(edge.id)).toBe(false);
    edgeIds.add(edge.id);
    expect(edge.points.length).toBeGreaterThanOrEqual(2);
    expect(edge.d).toMatch(SVG_PATH_PATTERN);

    const fromBox = nodeById.get(edge.from);
    const toBox = nodeById.get(edge.to);

    expect(fromBox).toBeDefined();
    expect(toBox).toBeDefined();

    if (fromBox === undefined || toBox === undefined) {
      continue;
    }

    const [first, second] = edge.points;
    const penultimate = edge.points.at(-2);
    const last = edge.points.at(-1);

    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(penultimate).toBeDefined();
    expect(last).toBeDefined();

    if (
      first !== undefined &&
      second !== undefined &&
      penultimate !== undefined &&
      last !== undefined
    ) {
      if (axis === "vertical") {
        expect(first[1]).toBeCloseTo(fromBox.y + fromBox.height, 6);
        expect(first[0]).toBeGreaterThan(fromBox.x);
        expect(first[0]).toBeLessThan(fromBox.x + fromBox.width);
        expect(second[1]).toBeGreaterThan(fromBox.y + fromBox.height);

        expect(last[1]).toBeCloseTo(toBox.y, 6);
        expect(last[0]).toBeGreaterThan(toBox.x);
        expect(last[0]).toBeLessThan(toBox.x + toBox.width);
        expect(penultimate[1]).toBeLessThan(toBox.y);
      } else {
        expect(first[0]).toBeCloseTo(fromBox.x + fromBox.width, 6);
        expect(first[1]).toBeGreaterThan(fromBox.y);
        expect(first[1]).toBeLessThan(fromBox.y + fromBox.height);
        expect(second[0]).toBeGreaterThan(fromBox.x + fromBox.width);

        expect(last[0]).toBeCloseTo(toBox.x, 6);
        expect(last[1]).toBeGreaterThan(toBox.y);
        expect(last[1]).toBeLessThan(toBox.y + toBox.height);
        expect(penultimate[0]).toBeLessThan(toBox.x);
      }
    }

    for (let index = 0; index < edge.points.length - 1; index += 1) {
      const p1 = edge.points[index];
      const p2 = edge.points[index + 1];

      if (p1 === undefined || p2 === undefined) {
        continue;
      }

      const isOrthogonal =
        Math.abs(p2[0] - p1[0]) < 1e-6 || Math.abs(p2[1] - p1[1]) < 1e-6;

      expect(isOrthogonal).toBe(true);

      for (const box of layout.nodes) {
        if (!segmentIntersectsBoxInterior(p1, p2, box, INTERIOR_EPS)) {
          continue;
        }

        const violation = `${edge.id}[seg ${index}] crosses ${box.skill.id}`;

        if (box.skill.id === edge.from || box.skill.id === edge.to) {
          endpointCrossings.push(violation);
        } else {
          nonEndpointCrossings.push(violation);
        }
      }
    }
  }

  expect(nonEndpointCrossings).toEqual([]);
  expect(endpointCrossings).toEqual([]);
};

const assertNoNodeOverlapsAndValidPct = (
  layout: OrthogonalSkillLayout
): void => {
  for (let i = 0; i < layout.nodes.length; i += 1) {
    const left = layout.nodes[i];

    if (left === undefined) {
      continue;
    }

    expect(left.x).toBeGreaterThanOrEqual(0);
    expect(left.y).toBeGreaterThanOrEqual(0);
    expect(left.x + left.width).toBeLessThanOrEqual(layout.width);
    expect(left.y + left.height).toBeLessThanOrEqual(layout.height);
    expect(left.leftPct).toBeCloseTo((left.x / layout.width) * 100, 8);
    expect(left.topPct).toBeCloseTo((left.y / layout.height) * 100, 8);
    expect(left.widthPct).toBeCloseTo((left.width / layout.width) * 100, 8);
    expect(left.heightPct).toBeCloseTo((left.height / layout.height) * 100, 8);

    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const right = layout.nodes[j];

      if (right !== undefined) {
        expect(boxesOverlap(left, right)).toBe(false);
      }
    }
  }
};

it("lays out vertical (L0->L4 rows) orthogonal DAG at 1106x688 with 0 crossings across all 46 edges", () => {
  const tree = decodeSkillTree(rawJson);
  const layout = layoutSkillTreeOrthogonal(tree, "vertical");

  expect(BRANCH_CODE).toEqual({
    bench: "ELC",
    fab: "FAB",
    motion: "KIN",
    ai: "AI",
    factory: "FAC",
    video: "VID",
  });

  expect(layout.axis).toBe("vertical");
  expect(layout.width).toBe(1106);
  expect(layout.height).toBe(688);
  expect(layout.nodeWidth).toBe(148);
  expect(layout.nodeHeight).toBe(92);
  expect(layout.nodes).toHaveLength(28);
  expect(layout.edges).toHaveLength(46);
  expect(layout.colHeaders).toHaveLength(6);
  expect(layout.rowHeaders).toHaveLength(5);

  expect(layout.colHeaders.map((header) => header.code)).toEqual([
    "ELC",
    "FAB",
    "KIN",
    "AI",
    "FAC",
    "VID",
  ]);
  expect(layout.rowHeaders.map((header) => header.code)).toEqual([
    "L0",
    "L1",
    "L2",
    "L3",
    "L4",
  ]);

  const [firstCol] = layout.colHeaders;
  const lastCol = layout.colHeaders.at(-1);
  const [firstRow] = layout.rowHeaders;
  const lastRow = layout.rowHeaders.at(-1);

  expect(firstCol?.x).toBe(80);
  expect(firstCol?.height).toBe(48);
  expect((lastCol?.x ?? 0) + (lastCol?.width ?? 0)).toBe(1106);
  expect(firstRow?.y).toBe(48);
  expect(firstRow?.width).toBe(80);
  expect((lastRow?.y ?? 0) + (lastRow?.height ?? 0)).toBe(688);

  assertNoNodeOverlapsAndValidPct(layout);
  assertZeroBoxCrossings(layout, "vertical");
  expect(layoutSkillTreeOrthogonal(tree, "vertical")).toEqual(layout);
});

it("lays out horizontal (L0->L4 cols) orthogonal DAG at 1122x706 with 0 crossings across all 46 edges", () => {
  const tree = decodeSkillTree(rawJson);
  const layout = layoutSkillTreeOrthogonal(tree, "horizontal");

  expect(layout.axis).toBe("horizontal");
  expect(layout.width).toBe(1122);
  expect(layout.height).toBe(706);
  expect(layout.nodeWidth).toBe(166);
  expect(layout.nodeHeight).toBe(84);
  expect(layout.nodes).toHaveLength(28);
  expect(layout.edges).toHaveLength(46);
  expect(layout.colHeaders).toHaveLength(5);
  expect(layout.rowHeaders).toHaveLength(6);

  expect(layout.colHeaders.map((header) => header.code)).toEqual([
    "L0",
    "L1",
    "L2",
    "L3",
    "L4",
  ]);
  expect(layout.rowHeaders.map((header) => header.code)).toEqual([
    "ELC",
    "FAB",
    "KIN",
    "AI",
    "FAC",
    "VID",
  ]);

  const [firstCol] = layout.colHeaders;
  const lastCol = layout.colHeaders.at(-1);
  const [firstRow] = layout.rowHeaders;
  const lastRow = layout.rowHeaders.at(-1);

  expect(firstCol?.x).toBe(136);
  expect(firstCol?.height).toBe(44);
  expect((lastCol?.x ?? 0) + (lastCol?.width ?? 0)).toBe(1122);
  expect(firstRow?.y).toBe(44);
  expect(firstRow?.width).toBe(136);
  expect((lastRow?.y ?? 0) + (lastRow?.height ?? 0)).toBe(706);

  assertNoNodeOverlapsAndValidPct(layout);
  assertZeroBoxCrossings(layout, "horizontal");
  expect(layoutSkillTreeOrthogonal(tree, "horizontal")).toEqual(layout);
});
