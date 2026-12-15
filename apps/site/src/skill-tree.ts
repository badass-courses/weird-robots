import { Schema } from "effect";

export const SkillStatus = Schema.Literals([
  "mastered",
  "in-progress",
  "ready",
  "planned",
]);

export type SkillStatusValue = typeof SkillStatus.Type;

export const SkillSpaceId = Schema.Literals(["desk", "garage", "flex"]);

export type SkillSpaceIdValue = typeof SkillSpaceId.Type;

export const SkillSpace = Schema.Struct({
  id: SkillSpaceId,
  label: Schema.String,
  shortLabel: Schema.String,
  footprint: Schema.String,
  utilities: Schema.String,
  equipment: Schema.String,
  story: Schema.String,
});

export type SkillSpaceValue = typeof SkillSpace.Type;

export const SkillBranch = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
});

export type SkillBranchValue = typeof SkillBranch.Type;

export const SkillLevel = Schema.Struct({
  level: Schema.Int,
  label: Schema.String,
  hint: Schema.String,
});

export type SkillLevelValue = typeof SkillLevel.Type;

export const SkillProjectLink = Schema.Struct({
  label: Schema.String,
  href: Schema.String,
});

export type SkillProjectLinkValue = typeof SkillProjectLink.Type;

export const SkillPatternLink = Schema.Struct({
  slug: Schema.String,
  label: Schema.String,
  href: Schema.String,
});

export type SkillPatternLinkValue = typeof SkillPatternLink.Type;

export const SkillNode = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  branch: Schema.String,
  level: Schema.Int,
  status: SkillStatus,
  space: SkillSpaceId,
  requires: Schema.Array(Schema.String),
  equipment: Schema.String,
  story: Schema.String,
  proof: Schema.String,
  patterns: Schema.Array(SkillPatternLink),
  projects: Schema.Array(SkillProjectLink),
  sideQuests: Schema.optional(Schema.Array(SkillProjectLink)),
});

export type SkillNodeValue = typeof SkillNode.Type;

export const SkillTreeSchema = Schema.Struct({
  levels: Schema.Array(SkillLevel),
  branches: Schema.Array(SkillBranch),
  spaces: Schema.Array(SkillSpace),
  skills: Schema.Array(SkillNode),
});

export type SkillTreeData = typeof SkillTreeSchema.Type;

export type SkillTree = SkillTreeData;

export type SkillTreeAxis = "vertical" | "horizontal";

export const BRANCH_CODE = {
  bench: "ELC",
  fab: "FAB",
  motion: "KIN",
  ai: "AI",
  factory: "FAC",
  video: "VID",
} as const;

export interface OrthogonalSkillNodeBox {
  readonly skill: SkillNodeValue;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly col: number;
  readonly row: number;
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
}

export interface OrthogonalSkillEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly d: string;
  readonly points: readonly (readonly [number, number])[];
}

export interface OrthogonalSkillHeader {
  readonly id: string;
  readonly label: string;
  readonly code: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
}

export interface OrthogonalSkillLayout {
  readonly axis: SkillTreeAxis;
  readonly width: number;
  readonly height: number;
  readonly nodeWidth: number;
  readonly nodeHeight: number;
  readonly nodes: readonly OrthogonalSkillNodeBox[];
  readonly edges: readonly OrthogonalSkillEdge[];
  readonly colHeaders: readonly OrthogonalSkillHeader[];
  readonly rowHeaders: readonly OrthogonalSkillHeader[];
}

export interface PositionedSkill {
  readonly skill: SkillNodeValue;
  readonly row: number;
  readonly col: number;
  readonly x: number;
  readonly y: number;
}

export interface SkillEdge {
  readonly from: string;
  readonly to: string;
  readonly path: string;
}

export interface SkillTreeLayout {
  readonly width: number;
  readonly height: number;
  readonly nodeWidth: number;
  readonly nodeHeight: number;
  readonly columnWidth: number;
  readonly rowHeight: number;
  readonly padX: number;
  readonly padY: number;
  readonly nodes: readonly PositionedSkill[];
  readonly edges: readonly SkillEdge[];
}

export const validateSkillTree = (tree: SkillTreeData): void => {
  const branchIds = new Set(tree.branches.map(({ id }) => id));
  const levelNums = new Set(tree.levels.map(({ level }) => level));
  const spaceIds = new Set(tree.spaces.map(({ id }) => id));
  const byId = new Map<string, SkillNodeValue>();
  const cells = new Set<string>();

  for (const skill of tree.skills) {
    if (byId.has(skill.id)) {
      throw new Error(`Duplicate skill id: ${skill.id}`);
    }

    if (!branchIds.has(skill.branch)) {
      throw new Error(
        `Unknown branch "${skill.branch}" on skill "${skill.id}"`
      );
    }

    if (!levelNums.has(skill.level)) {
      throw new Error(`Unknown level ${skill.level} on skill "${skill.id}"`);
    }

    if (!spaceIds.has(skill.space)) {
      throw new Error(`Unknown space "${skill.space}" on skill "${skill.id}"`);
    }

    const cell = `${skill.branch}:${skill.level}`;

    if (cells.has(cell)) {
      throw new Error(
        `Two skills occupy the same grid cell (${cell}): "${skill.id}"`
      );
    }

    cells.add(cell);
    byId.set(skill.id, skill);
  }

  for (const skill of tree.skills) {
    for (const depId of skill.requires) {
      const dep = byId.get(depId);

      if (dep === undefined) {
        throw new Error(
          `Skill "${skill.id}" requires unknown skill "${depId}"`
        );
      }

      if (dep.level >= skill.level) {
        throw new Error(
          `Skill "${skill.id}" (level ${skill.level}) must sit after prerequisite "${depId}" (level ${dep.level})`
        );
      }
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (id: string) => {
    if (visited.has(id)) {
      return;
    }

    if (visiting.has(id)) {
      throw new Error(`Skill tree cycle detected at "${id}"`);
    }

    visiting.add(id);

    for (const dep of byId.get(id)?.requires ?? []) {
      visit(dep);
    }

    visiting.delete(id);
    visited.add(id);
  };

  for (const skill of tree.skills) {
    visit(skill.id);
  }
};

export const ancestorsOf = (
  tree: SkillTreeData,
  skillId: string
): ReadonlySet<string> => {
  const byId = new Map(tree.skills.map((skill) => [skill.id, skill]));
  const result = new Set<string>();
  const stack = [...(byId.get(skillId)?.requires ?? [])];

  while (stack.length > 0) {
    const current = stack.pop();

    if (current !== undefined && !result.has(current)) {
      result.add(current);

      for (const parent of byId.get(current)?.requires ?? []) {
        stack.push(parent);
      }
    }
  }

  return result;
};

export const unlocksOf = (
  tree: SkillTreeData,
  skillId: string
): readonly SkillNodeValue[] =>
  tree.skills.filter((skill) => skill.requires.includes(skillId));

export const uniquePatternsOf = (
  tree: SkillTreeData
): readonly SkillPatternLinkValue[] => {
  const seen = new Map<string, SkillPatternLinkValue>();

  for (const skill of tree.skills) {
    for (const pattern of skill.patterns) {
      if (!seen.has(pattern.slug)) {
        seen.set(pattern.slug, pattern);
      }
    }
  }

  return [...seen.values()].toSorted((a, b) =>
    a.label.localeCompare(b.label, "en")
  );
};

export const layoutSkillTree = (tree: SkillTreeData): SkillTreeLayout => {
  const nodeWidth = 184;
  const nodeHeight = 90;
  const columnGap = 26;
  const rowGap = 20;
  const padX = 12;
  const padY = 12;
  const columnWidth = nodeWidth + columnGap;
  const rowHeight = nodeHeight + rowGap;

  const rowOfBranch = new Map(
    tree.branches.map((branch, index) => [branch.id, index])
  );

  const colOfLevel = new Map(
    tree.levels.map(({ level }, index) => [level, index])
  );

  const nodes: PositionedSkill[] = tree.skills.map((skill) => {
    const row = rowOfBranch.get(skill.branch) ?? 0;
    const col = colOfLevel.get(skill.level) ?? 0;

    return {
      skill,
      row,
      col,
      x: padX + col * columnWidth,
      y: padY + row * rowHeight,
    };
  });

  const byId = new Map(nodes.map((node) => [node.skill.id, node]));

  const edges: SkillEdge[] = tree.skills.flatMap((skill) => {
    const target = byId.get(skill.id);

    if (target === undefined) {
      return [];
    }

    return skill.requires.flatMap((depId) => {
      const source = byId.get(depId);

      if (source === undefined) {
        return [];
      }

      const x1 = source.x + nodeWidth;
      const y1 = source.y + nodeHeight / 2;
      const x2 = target.x;
      const y2 = target.y + nodeHeight / 2;
      const dx = Math.max(32, (x2 - x1) * 0.5);

      return [
        {
          from: depId,
          to: skill.id,
          path: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
        },
      ];
    });
  });

  const width =
    padX * 2 +
    tree.levels.length * nodeWidth +
    (tree.levels.length - 1) * columnGap;

  const height =
    padY * 2 +
    tree.branches.length * nodeHeight +
    (tree.branches.length - 1) * rowGap;

  return {
    width,
    height,
    nodeWidth,
    nodeHeight,
    columnWidth,
    rowHeight,
    padX,
    padY,
    nodes,
    edges,
  };
};

type OrthogonalPoint = readonly [number, number];

interface RawOrthogonalEdge {
  readonly from: OrthogonalSkillNodeBox;
  readonly to: OrthogonalSkillNodeBox;
}

const ORTHOGONAL_CORNER_RADIUS = 5;

const VERTICAL_METRICS = {
  rowLabelWidth: 80,
  colHeaderHeight: 48,
  pad: 14,
  nodeWidth: 148,
  nodeHeight: 92,
  colGap: 22,
  rowGap: 38,
} as const;

const HORIZONTAL_METRICS = {
  rowLabelWidth: 136,
  colHeaderHeight: 44,
  pad: 14,
  nodeWidth: 166,
  nodeHeight: 84,
  colGap: 32,
  rowGap: 26,
} as const;

const toPct = (value: number, total: number): number =>
  total === 0 ? 0 : (value / total) * 100;

const branchCodeOf = (branchId: string): string => {
  switch (branchId) {
    case "bench": {
      return BRANCH_CODE.bench;
    }

    case "fab": {
      return BRANCH_CODE.fab;
    }

    case "motion": {
      return BRANCH_CODE.motion;
    }

    case "ai": {
      return BRANCH_CODE.ai;
    }

    case "factory": {
      return BRANCH_CODE.factory;
    }

    case "video": {
      return BRANCH_CODE.video;
    }

    default: {
      return branchId.slice(0, 3).toUpperCase();
    }
  }
};

const headerSpan = (
  index: number,
  count: number,
  origin: number,
  pad: number,
  nodeSize: number,
  gap: number
) => {
  const nodePos = origin + pad + index * (nodeSize + gap);
  const startAdjust = index === 0 ? gap / 2 - pad : 0;
  const start = nodePos - gap / 2 + startAdjust;
  const firstAdjust = index === 0 ? pad - gap / 2 : 0;
  const lastAdjust = index === count - 1 ? pad - gap / 2 : 0;
  const size = nodeSize + gap + firstAdjust + lastAdjust;

  return { start, size };
};

const makeHeader = (
  id: string,
  label: string,
  code: string,
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number
): OrthogonalSkillHeader => ({
  id,
  label,
  code,
  x,
  y,
  width,
  height,
  leftPct: toPct(x, canvasWidth),
  topPct: toPct(y, canvasHeight),
  widthPct: toPct(width, canvasWidth),
  heightPct: toPct(height, canvasHeight),
});

const pickSkipGutterIndex = (
  fromIndex: number,
  toIndex: number,
  laneCount: number
): number => {
  if (toIndex > fromIndex) {
    return fromIndex;
  }

  if (toIndex < fromIndex) {
    return fromIndex - 1;
  }

  return Math.min(fromIndex, laneCount - 2);
};

const nextGutterSlot = (counts: Map<string, number>, key: string): number => {
  const slot = counts.get(key) ?? 0;

  counts.set(key, slot + 1);

  return slot;
};

const cleanPolylinePoints = (
  points: readonly OrthogonalPoint[]
): readonly OrthogonalPoint[] => {
  const [first] = points;

  if (first === undefined) {
    return [];
  }

  const clean: OrthogonalPoint[] = [first];

  for (let index = 1; index < points.length; index += 1) {
    const current = points[index];
    const previous = clean.at(-1);

    if (
      current !== undefined &&
      previous !== undefined &&
      Math.hypot(current[0] - previous[0], current[1] - previous[1]) > 0.5
    ) {
      clean.push(current);
    }
  }

  return clean;
};

const roundedOrthogonalPath = (
  points: readonly OrthogonalPoint[],
  radius: number
): string => {
  const [first] = points;
  const last = points.at(-1);

  if (points.length < 2 || first === undefined || last === undefined) {
    return "";
  }

  if (points.length === 2) {
    return `M${first[0].toFixed(1)},${first[1].toFixed(1)} L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
  }

  let path = `M${first[0].toFixed(1)},${first[1].toFixed(1)}`;

  for (let index = 1; index < points.length - 1; index += 1) {
    const p0 = points[index - 1];
    const p1 = points[index];
    const p2 = points[index + 1];

    if (p0 === undefined || p1 === undefined || p2 === undefined) {
      continue;
    }

    const v1x = p1[0] - p0[0];
    const v1y = p1[1] - p0[1];
    const v2x = p2[0] - p1[0];
    const v2y = p2[1] - p1[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);

    if (l1 === 0 || l2 === 0) {
      continue;
    }

    const r = Math.min(radius, l1 / 2, l2 / 2);
    const ax = p1[0] - (v1x / l1) * r;
    const ay = p1[1] - (v1y / l1) * r;
    const bx = p1[0] + (v2x / l2) * r;
    const by = p1[1] + (v2y / l2) * r;

    path += ` L${ax.toFixed(1)},${ay.toFixed(1)} Q${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
  }

  path += ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;

  return path;
};

const collectRawEdges = (
  skills: readonly SkillNodeValue[],
  nodeById: ReadonlyMap<string, OrthogonalSkillNodeBox>
): readonly RawOrthogonalEdge[] => {
  const rawEdges: RawOrthogonalEdge[] = [];

  for (const skill of skills) {
    const to = nodeById.get(skill.id);

    if (to === undefined) {
      continue;
    }

    for (const reqId of skill.requires) {
      const from = nodeById.get(reqId);

      if (from !== undefined) {
        rawEdges.push({ from, to });
      }
    }
  }

  return rawEdges;
};

const buildPortMaps = (
  rawEdges: readonly RawOrthogonalEdge[],
  compareOut: (left: RawOrthogonalEdge, right: RawOrthogonalEdge) => number,
  compareIn: (left: RawOrthogonalEdge, right: RawOrthogonalEdge) => number
) => {
  const outBuckets = new Map<string, RawOrthogonalEdge[]>();
  const inBuckets = new Map<string, RawOrthogonalEdge[]>();

  for (const edge of rawEdges) {
    const outList = outBuckets.get(edge.from.skill.id);

    if (outList === undefined) {
      outBuckets.set(edge.from.skill.id, [edge]);
    } else {
      outList.push(edge);
    }

    const inList = inBuckets.get(edge.to.skill.id);

    if (inList === undefined) {
      inBuckets.set(edge.to.skill.id, [edge]);
    } else {
      inList.push(edge);
    }
  }

  const outMap = new Map<string, readonly RawOrthogonalEdge[]>();

  for (const [id, list] of outBuckets.entries()) {
    outMap.set(id, list.toSorted(compareOut));
  }

  const inMap = new Map<string, readonly RawOrthogonalEdge[]>();

  for (const [id, list] of inBuckets.entries()) {
    inMap.set(id, list.toSorted(compareIn));
  }

  return { outMap, inMap };
};

const buildVerticalLayout = (tree: SkillTreeData): OrthogonalSkillLayout => {
  const {
    rowLabelWidth,
    colHeaderHeight,
    pad,
    nodeWidth,
    nodeHeight,
    colGap,
    rowGap,
  } = VERTICAL_METRICS;

  const branchCount = tree.branches.length;
  const levelCount = tree.levels.length;

  const width =
    rowLabelWidth +
    pad * 2 +
    branchCount * nodeWidth +
    Math.max(0, branchCount - 1) * colGap;

  const height =
    colHeaderHeight +
    pad * 2 +
    levelCount * nodeHeight +
    Math.max(0, levelCount - 1) * rowGap;

  const colHeaders = tree.branches.map((branch, index) => {
    const span = headerSpan(
      index,
      branchCount,
      rowLabelWidth,
      pad,
      nodeWidth,
      colGap
    );

    return makeHeader(
      branch.id,
      branch.label,
      branchCodeOf(branch.id),
      span.start,
      0,
      span.size,
      colHeaderHeight,
      width,
      height
    );
  });

  const rowHeaders = tree.levels.map((levelInfo, index) => {
    const span = headerSpan(
      index,
      levelCount,
      colHeaderHeight,
      pad,
      nodeHeight,
      rowGap
    );

    const code = `L${levelInfo.level}`;

    return makeHeader(
      code,
      levelInfo.label,
      code,
      0,
      span.start,
      rowLabelWidth,
      span.size,
      width,
      height
    );
  });

  const colOfBranch = new Map(
    tree.branches.map((branch, index) => [branch.id, index])
  );

  const rowOfLevel = new Map(
    tree.levels.map(({ level }, index) => [level, index])
  );

  const nodes: OrthogonalSkillNodeBox[] = tree.skills.map((skill) => {
    const col = colOfBranch.get(skill.branch) ?? 0;
    const row = rowOfLevel.get(skill.level) ?? 0;
    const x = rowLabelWidth + pad + col * (nodeWidth + colGap);
    const y = colHeaderHeight + pad + row * (nodeHeight + rowGap);

    return {
      skill,
      x,
      y,
      width: nodeWidth,
      height: nodeHeight,
      col,
      row,
      leftPct: toPct(x, width),
      topPct: toPct(y, height),
      widthPct: toPct(nodeWidth, width),
      heightPct: toPct(nodeHeight, height),
    };
  });

  const nodeById = new Map(nodes.map((node) => [node.skill.id, node]));
  const rawEdges = collectRawEdges(tree.skills, nodeById);

  const { outMap, inMap } = buildPortMaps(
    rawEdges,
    (left, right) => left.to.col - right.to.col || left.to.row - right.to.row,
    (left, right) =>
      left.from.col - right.from.col || left.from.row - right.from.row
  );

  const hGutterCount = new Map<string, number>();
  const vGutterCount = new Map<string, number>();

  const sortedEdges = rawEdges.toSorted(
    (left, right) =>
      left.to.row - left.from.row - (right.to.row - right.from.row) ||
      left.from.col - right.from.col ||
      left.to.col - right.to.col
  );

  const edges: OrthogonalSkillEdge[] = sortedEdges.map((edge) => {
    const outs = outMap.get(edge.from.skill.id) ?? [];
    const ins = inMap.get(edge.to.skill.id) ?? [];
    const outIndex = outs.indexOf(edge);
    const inIndex = ins.indexOf(edge);

    const x1 =
      edge.from.x + edge.from.width * ((outIndex + 1) / (outs.length + 1));

    const y1 = edge.from.y + edge.from.height;
    const x2 = edge.to.x + edge.to.width * ((inIndex + 1) / (ins.length + 1));
    const y2 = edge.to.y;
    const span = edge.to.row - edge.from.row;

    let rawPoints: readonly OrthogonalPoint[];

    if (span === 1 && Math.abs(x1 - x2) < 1) {
      rawPoints = [
        [x1, y1],
        [x2, y2],
      ];
    } else if (span === 1) {
      const slot = nextGutterSlot(hGutterCount, `h:${edge.from.row}`);
      const gutterTop = edge.from.y + edge.from.height + 7;
      const gutterHeight = rowGap - 14;
      const midY = gutterTop + ((slot % 6) + 0.5) * (gutterHeight / 6);

      rawPoints = [
        [x1, y1],
        [x1, midY],
        [x2, midY],
        [x2, y2],
      ];
    } else {
      const vgIdx = pickSkipGutterIndex(
        edge.from.col,
        edge.to.col,
        branchCount
      );

      const vSlot = nextGutterSlot(vGutterCount, `v:${vgIdx}`);

      const gutterLeft =
        rowLabelWidth + pad + vgIdx * (nodeWidth + colGap) + nodeWidth + 4;

      const gutterWidth = colGap - 8;
      const vx = gutterLeft + ((vSlot % 5) + 0.5) * (gutterWidth / 5);

      const s1 = nextGutterSlot(hGutterCount, `h:${edge.from.row}`);

      const yOut =
        edge.from.y +
        edge.from.height +
        7 +
        ((s1 % 6) + 0.5) * ((rowGap - 14) / 6);

      const s2 = nextGutterSlot(hGutterCount, `h:${edge.to.row - 1}`);

      const yIn =
        edge.to.y - rowGap + 7 + ((s2 % 6) + 0.5) * ((rowGap - 14) / 6);

      rawPoints = [
        [x1, y1],
        [x1, yOut],
        [vx, yOut],
        [vx, yIn],
        [x2, yIn],
        [x2, y2],
      ];
    }

    const points = cleanPolylinePoints(rawPoints);

    return {
      id: `${edge.from.skill.id}->${edge.to.skill.id}`,
      from: edge.from.skill.id,
      to: edge.to.skill.id,
      d: roundedOrthogonalPath(points, ORTHOGONAL_CORNER_RADIUS),
      points,
    };
  });

  return {
    axis: "vertical",
    width,
    height,
    nodeWidth,
    nodeHeight,
    nodes,
    edges,
    colHeaders,
    rowHeaders,
  };
};

const buildHorizontalLayout = (tree: SkillTreeData): OrthogonalSkillLayout => {
  const {
    rowLabelWidth,
    colHeaderHeight,
    pad,
    nodeWidth,
    nodeHeight,
    colGap,
    rowGap,
  } = HORIZONTAL_METRICS;

  const levelCount = tree.levels.length;
  const branchCount = tree.branches.length;

  const width =
    rowLabelWidth +
    pad * 2 +
    levelCount * nodeWidth +
    Math.max(0, levelCount - 1) * colGap;

  const height =
    colHeaderHeight +
    pad * 2 +
    branchCount * nodeHeight +
    Math.max(0, branchCount - 1) * rowGap;

  const colHeaders = tree.levels.map((levelInfo, index) => {
    const span = headerSpan(
      index,
      levelCount,
      rowLabelWidth,
      pad,
      nodeWidth,
      colGap
    );

    const code = `L${levelInfo.level}`;

    return makeHeader(
      code,
      levelInfo.label,
      code,
      span.start,
      0,
      span.size,
      colHeaderHeight,
      width,
      height
    );
  });

  const rowHeaders = tree.branches.map((branch, index) => {
    const span = headerSpan(
      index,
      branchCount,
      colHeaderHeight,
      pad,
      nodeHeight,
      rowGap
    );

    return makeHeader(
      branch.id,
      branch.label,
      branchCodeOf(branch.id),
      0,
      span.start,
      rowLabelWidth,
      span.size,
      width,
      height
    );
  });

  const colOfLevel = new Map(
    tree.levels.map(({ level }, index) => [level, index])
  );

  const rowOfBranch = new Map(
    tree.branches.map((branch, index) => [branch.id, index])
  );

  const nodes: OrthogonalSkillNodeBox[] = tree.skills.map((skill) => {
    const col = colOfLevel.get(skill.level) ?? 0;
    const row = rowOfBranch.get(skill.branch) ?? 0;
    const x = rowLabelWidth + pad + col * (nodeWidth + colGap);
    const y = colHeaderHeight + pad + row * (nodeHeight + rowGap);

    return {
      skill,
      x,
      y,
      width: nodeWidth,
      height: nodeHeight,
      col,
      row,
      leftPct: toPct(x, width),
      topPct: toPct(y, height),
      widthPct: toPct(nodeWidth, width),
      heightPct: toPct(nodeHeight, height),
    };
  });

  const nodeById = new Map(nodes.map((node) => [node.skill.id, node]));
  const rawEdges = collectRawEdges(tree.skills, nodeById);

  const { outMap, inMap } = buildPortMaps(
    rawEdges,
    (left, right) => left.to.row - right.to.row || left.to.col - right.to.col,
    (left, right) =>
      left.from.row - right.from.row || left.from.col - right.from.col
  );

  const vGutterCount = new Map<string, number>();
  const hGutterCount = new Map<string, number>();

  const sortedEdges = rawEdges.toSorted(
    (left, right) =>
      left.to.col - left.from.col - (right.to.col - right.from.col) ||
      left.from.row - right.from.row ||
      left.to.row - right.to.row
  );

  const edges: OrthogonalSkillEdge[] = sortedEdges.map((edge) => {
    const outs = outMap.get(edge.from.skill.id) ?? [];
    const ins = inMap.get(edge.to.skill.id) ?? [];
    const outIndex = outs.indexOf(edge);
    const inIndex = ins.indexOf(edge);
    const x1 = edge.from.x + edge.from.width;

    const y1 =
      edge.from.y + edge.from.height * ((outIndex + 1) / (outs.length + 1));

    const x2 = edge.to.x;
    const y2 = edge.to.y + edge.to.height * ((inIndex + 1) / (ins.length + 1));
    const span = edge.to.col - edge.from.col;

    let rawPoints: readonly OrthogonalPoint[];

    if (span === 1 && Math.abs(y1 - y2) < 1) {
      rawPoints = [
        [x1, y1],
        [x2, y2],
      ];
    } else if (span === 1) {
      const slot = nextGutterSlot(vGutterCount, `v:${edge.from.col}`);

      const midX =
        edge.from.x +
        edge.from.width +
        7 +
        ((slot % 6) + 0.5) * ((colGap - 14) / 6);

      rawPoints = [
        [x1, y1],
        [midX, y1],
        [midX, y2],
        [x2, y2],
      ];
    } else {
      const hgIdx = pickSkipGutterIndex(
        edge.from.row,
        edge.to.row,
        branchCount
      );

      const hSlot = nextGutterSlot(hGutterCount, `h:${hgIdx}`);

      const gutterTop =
        colHeaderHeight + pad + hgIdx * (nodeHeight + rowGap) + nodeHeight + 4;

      const hy = gutterTop + ((hSlot % 5) + 0.5) * ((rowGap - 8) / 5);

      const s1 = nextGutterSlot(vGutterCount, `v:${edge.from.col}`);

      const xOut =
        edge.from.x +
        edge.from.width +
        7 +
        ((s1 % 6) + 0.5) * ((colGap - 14) / 6);

      const s2 = nextGutterSlot(vGutterCount, `v:${edge.to.col - 1}`);

      const xIn =
        edge.to.x - colGap + 7 + ((s2 % 6) + 0.5) * ((colGap - 14) / 6);

      rawPoints = [
        [x1, y1],
        [xOut, y1],
        [xOut, hy],
        [xIn, hy],
        [xIn, y2],
        [x2, y2],
      ];
    }

    const points = cleanPolylinePoints(rawPoints);

    return {
      id: `${edge.from.skill.id}->${edge.to.skill.id}`,
      from: edge.from.skill.id,
      to: edge.to.skill.id,
      d: roundedOrthogonalPath(points, ORTHOGONAL_CORNER_RADIUS),
      points,
    };
  });

  return {
    axis: "horizontal",
    width,
    height,
    nodeWidth,
    nodeHeight,
    nodes,
    edges,
    colHeaders,
    rowHeaders,
  };
};

export const layoutSkillTreeOrthogonal = (
  tree: SkillTreeData,
  axis: SkillTreeAxis
): OrthogonalSkillLayout =>
  axis === "vertical" ? buildVerticalLayout(tree) : buildHorizontalLayout(tree);
