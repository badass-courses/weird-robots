import {
  AiBrain01Icon,
  CameraVideoIcon,
  ComputerDesk01Icon,
  CpuIcon,
  Factory01Icon,
  GarageIcon,
  Layers01Icon,
  RoboticIcon,
  WarehouseIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import skillTreeJson from "@rat-stack/site/skill-tree" with { type: "json" };
import { Match, Option, Schema } from "effect";

import { SkillTreeSchema } from "../../../site/src/skill-tree.js";
import type {
  SkillBranchValue,
  SkillLevelValue,
  SkillNodeValue,
  SkillProjectLinkValue,
  SkillSpaceIdValue,
  SkillSpaceValue,
  SkillStatusValue,
  SkillTreeData,
} from "../../../site/src/skill-tree.js";
import type { HugeIconData } from "./hugeicon.js";

export const DONE_STORAGE_KEY = "joel_build_skills_done_v1";

export const SPACE_RANK: Readonly<Record<SkillSpaceIdValue, number>> = {
  desk: 0,
  garage: 1,
  flex: 2,
};

export const SkillSpaceFilter = Schema.Literals([
  "all",
  "desk",
  "garage",
  "flex",
]);

export type SkillSpaceFilterValue = typeof SkillSpaceFilter.Type;

export const SkillLens = Schema.Literals(["mine", "joel"]);

export type SkillLensValue = typeof SkillLens.Type;

export const SkillAxis = Schema.Literals(["vertical", "horizontal"]);

export type SkillAxisValue = typeof SkillAxis.Type;

export const SkillDesktopView = Schema.Literals(["graph", "list"]);

export type SkillDesktopViewValue = typeof SkillDesktopView.Type;

export const SkillSheetDetent = Schema.Literals(["closed", "peek", "expanded"]);

export type SkillSheetDetentValue = typeof SkillSheetDetent.Type;

export const SkillTreeModel = Schema.Struct({
  selected: Schema.Option(Schema.String),
  hovered: Schema.Option(Schema.String),
  space: SkillSpaceFilter,
  branch: Schema.String,
  buildNow: Schema.Boolean,
  pathMode: Schema.Boolean,
  search: Schema.String,
  lens: SkillLens,
  axis: SkillAxis,
  desktopView: SkillDesktopView,
  sheetDetent: SkillSheetDetent,
  filterOpen: Schema.Boolean,
  doneIds: Schema.Array(Schema.String),
});

export type SkillTreeState = typeof SkillTreeModel.Type;

export const SkillTreeUrlParams = Schema.Struct({
  skill: Schema.optionalKey(Schema.String),
  space: Schema.optionalKey(SkillSpaceFilter),
  branch: Schema.optionalKey(Schema.String),
  path: Schema.optionalKey(Schema.Boolean),
  now: Schema.optionalKey(Schema.Boolean),
  axis: Schema.optionalKey(SkillAxis),
});

export type SkillTreeUrlParamsValue = typeof SkillTreeUrlParams.Type;

export const SkillTreeMessages = Schema.TaggedUnion({
  SelectSkill: {
    id: Schema.String,
    openSheet: Schema.optionalKey(Schema.Boolean),
  },
  ClearSelection: {},
  HoverSkill: { id: Schema.Option(Schema.String) },
  SetSpace: { space: SkillSpaceFilter },
  ToggleBranch: { branch: Schema.String },
  SetBranch: { branch: Schema.String },
  ToggleBuildNow: {},
  TogglePathMode: { closeMobileSheet: Schema.optionalKey(Schema.Boolean) },
  SetSearch: { search: Schema.String },
  SetLens: { lens: SkillLens },
  SetAxis: { axis: SkillAxis },
  SetDesktopView: { desktopView: SkillDesktopView },
  SetSheetDetent: { detent: SkillSheetDetent },
  ToggleFilterOpen: {},
  ToggleDone: { id: Schema.String },
  HydrateDone: { doneIds: Schema.Array(Schema.String) },
  HydrateUrl: { params: SkillTreeUrlParams },
  ResetFilters: {},
});

export type SkillTreeMessage = typeof SkillTreeMessages.Type;

export interface SkillGraphIndex {
  readonly byId: ReadonlyMap<string, SkillNodeValue>;
  readonly branchById: ReadonlyMap<string, SkillBranchValue>;
  readonly levelByNum: ReadonlyMap<number, SkillLevelValue>;
  readonly spaceById: ReadonlyMap<SkillSpaceIdValue, SkillSpaceValue>;
  readonly childrenOf: ReadonlyMap<string, readonly string[]>;
  readonly ancestorsOf: ReadonlyMap<string, ReadonlySet<string>>;
  readonly orderedAncestorsOf: ReadonlyMap<string, readonly string[]>;
}

export interface SkillBranchMeta {
  readonly code: string;
  readonly short: string;
  readonly icon: HugeIconData;
}

export type ViewerSkillState =
  | {
      readonly kind: "done";
      readonly tone: "verified";
      readonly label: "Done";
      readonly missingCount: 0;
    }
  | {
      readonly kind: "start";
      readonly tone: "start";
      readonly label: "Start here";
      readonly missingCount: 0;
    }
  | {
      readonly kind: "open";
      readonly tone: "ready";
      readonly label: "Open now";
      readonly missingCount: 0;
    }
  | {
      readonly kind: "locked";
      readonly tone: "planned";
      readonly label: string;
      readonly missingCount: number;
    };

export type JoelSkillState =
  | {
      readonly kind: "mastered";
      readonly tone: "verified";
      readonly label: "Mastered";
    }
  | {
      readonly kind: "building";
      readonly tone: "building";
      readonly label: "Building";
    }
  | {
      readonly kind: "ready";
      readonly tone: "ready";
      readonly label: "Ready";
    }
  | {
      readonly kind: "planned";
      readonly tone: "planned";
      readonly label: "Planned";
    };

export type SkillBadgeState = ViewerSkillState | JoelSkillState;

export interface OrderedPathDivider {
  readonly space: Exclude<SkillSpaceIdValue, "desk">;
  readonly label: "Garage bay from here" | "Flex shop from here";
}

export interface OrderedPathStep {
  readonly skill: SkillNodeValue;
  readonly isTarget: boolean;
  readonly dividerBefore: Option.Option<OrderedPathDivider>;
}

export interface OrderedSkillPath {
  readonly target: SkillNodeValue;
  readonly steps: readonly OrderedPathStep[];
  readonly totalSteps: number;
  readonly unmetPrereqCount: number;
  readonly sideQuests: readonly SkillProjectLinkValue[];
}

export interface SpaceCounts {
  readonly all: number;
  readonly desk: number;
  readonly garage: number;
  readonly flex: number;
}

export type NodeRelation = "default" | "selected" | "prereq" | "unlock" | "dim";

export type EdgeRelation = "default" | "prereq" | "unlock" | "hover" | "dim";

export interface EdgeFocusResult {
  readonly focusId: Option.Option<string>;
  readonly selectedId: Option.Option<string>;
  readonly hoveredId: Option.Option<string>;
  readonly upstreamIds: ReadonlySet<string>;
  readonly downstreamIds: ReadonlySet<string>;
  readonly nodeRelation: (id: string) => NodeRelation;
  readonly edgeRelation: (fromId: string, toId: string) => EdgeRelation;
}

const compareSkillsForPath = (a: SkillNodeValue, b: SkillNodeValue): number =>
  a.level - b.level ||
  SPACE_RANK[a.space] - SPACE_RANK[b.space] ||
  a.title.localeCompare(b.title, "en");

export const buildSkillGraphIndex = (tree: SkillTreeData): SkillGraphIndex => {
  const byId = new Map<string, SkillNodeValue>(
    tree.skills.map((skill) => [skill.id, skill])
  );

  const branchById = new Map<string, SkillBranchValue>(
    tree.branches.map((branch) => [branch.id, branch])
  );

  const levelByNum = new Map<number, SkillLevelValue>(
    tree.levels.map((level) => [level.level, level])
  );

  const spaceById = new Map<SkillSpaceIdValue, SkillSpaceValue>(
    tree.spaces.map((space) => [space.id, space])
  );

  const childrenMutable = new Map<string, string[]>(
    tree.skills.map((skill) => [skill.id, []])
  );

  for (const skill of tree.skills) {
    for (const reqId of skill.requires) {
      const list = childrenMutable.get(reqId);

      if (list !== undefined) {
        list.push(skill.id);
      }
    }
  }

  const ancestorsOf = new Map<string, ReadonlySet<string>>();
  const orderedAncestorsOf = new Map<string, readonly string[]>();

  for (const skill of tree.skills) {
    const visited = new Set<string>();
    const stack = [...skill.requires];

    while (stack.length > 0) {
      const current = stack.pop();

      if (current !== undefined && !visited.has(current)) {
        visited.add(current);
        const node = byId.get(current);

        if (node !== undefined) {
          for (const reqId of node.requires) {
            stack.push(reqId);
          }
        }
      }
    }

    ancestorsOf.set(skill.id, visited);

    const ancestorNodes: SkillNodeValue[] = [];

    for (const ancestorId of visited) {
      const node = byId.get(ancestorId);

      if (node !== undefined) {
        ancestorNodes.push(node);
      }
    }

    ancestorNodes.sort(compareSkillsForPath);
    orderedAncestorsOf.set(
      skill.id,
      ancestorNodes.map((node) => node.id)
    );
  }

  return {
    byId,
    branchById,
    levelByNum,
    spaceById,
    childrenOf: childrenMutable,
    ancestorsOf,
    orderedAncestorsOf,
  };
};

export const inCumulativeSpace = (
  skillSpace: SkillSpaceIdValue,
  activeSpace: SkillSpaceFilterValue
): boolean =>
  activeSpace === "all" || SPACE_RANK[skillSpace] <= SPACE_RANK[activeSpace];

export const skillTree =
  Schema.decodeUnknownSync(SkillTreeSchema)(skillTreeJson);

export const skillGraphIndex = buildSkillGraphIndex(skillTree);

export const statusLabels: Readonly<Record<SkillStatusValue, string>> = {
  mastered: "Mastered",
  "in-progress": "Building",
  ready: "Ready",
  planned: "Planned",
};

const branchMetaMap = new Map<string, SkillBranchMeta>([
  ["bench", { code: "ELC", short: "Electronics", icon: CpuIcon }],
  ["fab", { code: "FAB", short: "CAD & Fab", icon: Wrench01Icon }],
  ["motion", { code: "KIN", short: "Kinematics", icon: RoboticIcon }],
  ["ai", { code: "AI", short: "Sim & AI", icon: AiBrain01Icon }],
  ["factory", { code: "FAC", short: "Factory", icon: Factory01Icon }],
  ["video", { code: "VID", short: "Video", icon: CameraVideoIcon }],
]);

const defaultBranchMeta: SkillBranchMeta = {
  code: "ALL",
  short: "All",
  icon: Layers01Icon,
};

export const branchMetaOf = (id: string): SkillBranchMeta =>
  branchMetaMap.get(id) ?? defaultBranchMeta;

export const branchIconOf = (id: string): HugeIconData => branchMetaOf(id).icon;

export const spaceIcons: Readonly<Record<SkillSpaceIdValue, HugeIconData>> = {
  desk: ComputerDesk01Icon,
  garage: GarageIcon,
  flex: WarehouseIcon,
};

export const countOf = (
  status: SkillStatusValue,
  tree: SkillTreeData = skillTree
): number => tree.skills.filter((skill) => skill.status === status).length;

export const initialSkillTreeState: SkillTreeState = {
  selected: Option.none(),
  hovered: Option.none(),
  space: "all",
  branch: "all",
  buildNow: false,
  pathMode: false,
  search: "",
  lens: "mine",
  axis: "vertical",
  desktopView: "graph",
  sheetDetent: "closed",
  filterOpen: false,
  doneIds: [],
};

const sanitizeDoneIds = (
  doneIds: readonly string[],
  index: SkillGraphIndex
): readonly string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const id of doneIds) {
    if (index.byId.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  return result;
};

const hasAncestors = (id: string, index: SkillGraphIndex): boolean =>
  (index.ancestorsOf.get(id)?.size ?? 0) > 0;

export const reduceSkillTree = (
  state: SkillTreeState,
  message: SkillTreeMessage,
  index: SkillGraphIndex = skillGraphIndex
): SkillTreeState =>
  Match.value(message).pipe(
    Match.tagsExhaustive({
      SelectSkill: ({ id, openSheet }) => {
        if (!index.byId.has(id)) {
          return state;
        }

        const alreadySelected = Option.contains(state.selected, id);
        const nextPathMode = state.pathMode && hasAncestors(id, index);
        let nextDetent = state.sheetDetent;

        if (openSheet === true) {
          if (alreadySelected) {
            nextDetent = state.sheetDetent === "peek" ? "expanded" : "peek";
          } else if (state.sheetDetent === "closed") {
            nextDetent = "peek";
          }
        }

        return {
          ...state,
          selected: Option.some(id),
          pathMode: nextPathMode,
          sheetDetent: nextDetent,
        };
      },
      ClearSelection: (): SkillTreeState => ({
        ...state,
        selected: Option.none(),
        pathMode: false,
        sheetDetent: "closed",
      }),
      HoverSkill: ({ id }) => ({
        ...state,
        hovered: id.pipe(Option.filter((skillId) => index.byId.has(skillId))),
      }),
      SetSpace: ({ space }) => ({
        ...state,
        space,
      }),
      ToggleBranch: ({ branch }) => {
        if (branch !== "all" && !index.branchById.has(branch)) {
          return state;
        }

        return {
          ...state,
          branch: state.branch === branch ? "all" : branch,
        };
      },
      SetBranch: ({ branch }) => {
        if (branch !== "all" && !index.branchById.has(branch)) {
          return state;
        }

        return {
          ...state,
          branch,
        };
      },
      ToggleBuildNow: () => ({
        ...state,
        buildNow: !state.buildNow,
      }),
      TogglePathMode: ({ closeMobileSheet }): SkillTreeState => {
        if (state.pathMode) {
          return {
            ...state,
            pathMode: false,
          };
        }

        if (
          Option.isNone(state.selected) ||
          !hasAncestors(state.selected.value, index)
        ) {
          return state;
        }

        return {
          ...state,
          pathMode: true,
          sheetDetent: closeMobileSheet === true ? "closed" : state.sheetDetent,
        };
      },
      SetSearch: ({ search }) => ({
        ...state,
        search,
      }),
      SetLens: ({ lens }) => ({
        ...state,
        lens,
      }),
      SetAxis: ({ axis }) => ({
        ...state,
        axis,
      }),
      SetDesktopView: ({ desktopView }) => ({
        ...state,
        desktopView,
      }),
      SetSheetDetent: ({ detent }) => ({
        ...state,
        sheetDetent: detent,
      }),
      ToggleFilterOpen: () => ({
        ...state,
        filterOpen: !state.filterOpen,
      }),
      ToggleDone: ({ id }) => {
        if (!index.byId.has(id)) {
          return state;
        }

        const nextDoneIds = state.doneIds.includes(id)
          ? state.doneIds.filter((doneId) => doneId !== id)
          : [...state.doneIds, id];

        return {
          ...state,
          doneIds: nextDoneIds,
        };
      },
      HydrateDone: ({ doneIds }) => ({
        ...state,
        doneIds: sanitizeDoneIds(doneIds, index),
      }),
      HydrateUrl: ({ params }) => {
        let nextSelected = state.selected;
        let nextDetent = state.sheetDetent;

        if (params.skill !== undefined && index.byId.has(params.skill)) {
          nextSelected = Option.some(params.skill);
          nextDetent = "peek";
        }

        const nextSpace = params.space ?? state.space;

        let nextBranch = state.branch;

        if (
          params.branch !== undefined &&
          (params.branch === "all" || index.branchById.has(params.branch))
        ) {
          nextBranch = params.branch;
        }

        let nextPathMode = state.pathMode;

        if (params.path === true) {
          nextPathMode =
            Option.isSome(nextSelected) &&
            hasAncestors(nextSelected.value, index);
        } else if (params.path === false) {
          nextPathMode = false;
        }

        const nextBuildNow = params.now ?? state.buildNow;
        const nextAxis = params.axis ?? state.axis;

        return {
          ...state,
          selected: nextSelected,
          sheetDetent: nextDetent,
          space: nextSpace,
          branch: nextBranch,
          pathMode: nextPathMode,
          buildNow: nextBuildNow,
          axis: nextAxis,
        };
      },
      ResetFilters: (): SkillTreeState => ({
        ...state,
        space: "all",
        branch: "all",
        buildNow: false,
        search: "",
        pathMode: false,
        filterOpen: false,
      }),
    })
  );

const DoneIdsJson = Schema.fromJsonString(Schema.Array(Schema.Json));

const decodeDoneIdsJson = Schema.decodeUnknownOption(DoneIdsJson);

const isString = Schema.is(Schema.String);

const DoneIdsStringListJson = Schema.fromJsonString(
  Schema.Array(Schema.String)
);

const encodeDoneIdsJson = Schema.encodeSync(DoneIdsStringListJson);

const decodeSpaceFilter = Schema.decodeUnknownOption(SkillSpaceFilter);

const decodeAxis = Schema.decodeUnknownOption(SkillAxis);

interface MutableSkillTreeUrlParams {
  skill?: string;
  space?: SkillSpaceFilterValue;
  branch?: string;
  path?: boolean;
  now?: boolean;
  axis?: SkillAxisValue;
}

export const decodeDoneIds = (
  raw: string | null,
  index: SkillGraphIndex = skillGraphIndex
): readonly string[] => {
  if (raw === null || raw.trim() === "") {
    return [];
  }

  const parsed = decodeDoneIdsJson(raw);

  if (Option.isNone(parsed)) {
    return [];
  }

  const candidateIds: string[] = [];

  for (const item of parsed.value) {
    if (isString(item)) {
      candidateIds.push(item);
    }
  }

  return sanitizeDoneIds(candidateIds, index);
};

export const encodeDoneIds = (doneIds: readonly string[]): string =>
  encodeDoneIdsJson([...new Set(doneIds)]);

export const parseSkillTreeQuery = (
  search: string,
  index: SkillGraphIndex = skillGraphIndex
): SkillTreeUrlParamsValue => {
  const params = new URLSearchParams(search);

  const result: MutableSkillTreeUrlParams = {};

  const rawSkill = params.get("skill");

  if (rawSkill !== null && index.byId.has(rawSkill)) {
    result.skill = rawSkill;
  }

  const rawSpace = params.get("space");

  if (rawSpace !== null) {
    const parsedSpace = decodeSpaceFilter(rawSpace);

    if (Option.isSome(parsedSpace)) {
      result.space = parsedSpace.value;
    }
  }

  const rawBranch = params.get("branch");

  if (
    rawBranch !== null &&
    (rawBranch === "all" || index.branchById.has(rawBranch))
  ) {
    result.branch = rawBranch;
  }

  if (
    params.get("path") === "1" &&
    result.skill !== undefined &&
    hasAncestors(result.skill, index)
  ) {
    result.path = true;
  }

  if (params.get("now") === "1") {
    result.now = true;
  }

  const rawAxis = params.get("axis");

  if (rawAxis !== null) {
    const parsedAxis = decodeAxis(rawAxis);

    if (Option.isSome(parsedAxis)) {
      result.axis = parsedAxis.value;
    }
  }

  return result;
};

export const serializeSkillTreeQuery = (state: SkillTreeState): string => {
  const params = new URLSearchParams();

  if (Option.isSome(state.selected)) {
    params.set("skill", state.selected.value);
  }

  if (state.space !== "all") {
    params.set("space", state.space);
  }

  if (state.branch !== "all") {
    params.set("branch", state.branch);
  }

  if (state.pathMode && Option.isSome(state.selected)) {
    params.set("path", "1");
  }

  if (state.buildNow) {
    params.set("now", "1");
  }

  if (state.axis !== "vertical") {
    params.set("axis", state.axis);
  }

  const query = params.toString();

  return query.length > 0 ? `?${query}` : "";
};

export const isBuildNow = (
  skill: SkillNodeValue,
  doneSet: ReadonlySet<string>,
  activeSpace: SkillSpaceFilterValue
): boolean =>
  !doneSet.has(skill.id) &&
  inCumulativeSpace(skill.space, activeSpace) &&
  skill.requires.every((reqId) => doneSet.has(reqId));

export const viewerSkillState = (
  skill: SkillNodeValue,
  doneSet: ReadonlySet<string>,
  index: SkillGraphIndex = skillGraphIndex
): ViewerSkillState => {
  if (doneSet.has(skill.id)) {
    return { kind: "done", tone: "verified", label: "Done", missingCount: 0 };
  }

  if (skill.requires.length === 0) {
    return {
      kind: "start",
      tone: "start",
      label: "Start here",
      missingCount: 0,
    };
  }

  const directUnmet = skill.requires.filter(
    (reqId) => !doneSet.has(reqId)
  ).length;

  if (directUnmet === 0) {
    return {
      kind: "open",
      tone: "ready",
      label: "Open now",
      missingCount: 0,
    };
  }

  const ancestors = index.ancestorsOf.get(skill.id);
  let missingCount = 0;

  if (ancestors === undefined) {
    missingCount = directUnmet;
  } else {
    for (const ancestorId of ancestors) {
      if (!doneSet.has(ancestorId)) {
        missingCount += 1;
      }
    }
  }

  return {
    kind: "locked",
    tone: "planned",
    label: `Needs ${missingCount}`,
    missingCount,
  };
};

export const joelSkillState = (skill: SkillNodeValue): JoelSkillState =>
  Match.value(skill.status).pipe(
    Match.when("mastered", () => ({
      kind: "mastered" as const,
      tone: "verified" as const,
      label: "Mastered" as const,
    })),
    Match.when("in-progress", () => ({
      kind: "building" as const,
      tone: "building" as const,
      label: "Building" as const,
    })),
    Match.when("ready", () => ({
      kind: "ready" as const,
      tone: "ready" as const,
      label: "Ready" as const,
    })),
    Match.when("planned", () => ({
      kind: "planned" as const,
      tone: "planned" as const,
      label: "Planned" as const,
    })),
    Match.exhaustive
  );

export const selectSkillBadge = (
  skill: SkillNodeValue,
  state: SkillTreeState,
  index: SkillGraphIndex = skillGraphIndex
): SkillBadgeState =>
  Match.value(state.lens).pipe(
    Match.when("mine", () =>
      viewerSkillState(skill, new Set(state.doneIds), index)
    ),
    Match.when("joel", () => joelSkillState(skill)),
    Match.exhaustive
  );

export const compactBadgeLabel = (label: string): string =>
  Match.value(label).pipe(
    Match.when("Start here", () => "Start"),
    Match.when("Open now", () => "Open"),
    Match.orElse((text) => text.replace(/^Needs /u, "Req "))
  );

export const matchesSearch = (
  skill: SkillNodeValue,
  query: string,
  index: SkillGraphIndex = skillGraphIndex
): boolean => {
  const normalized = query.trim().toLowerCase();

  if (normalized === "") {
    return true;
  }

  const branchLabel = index.branchById.get(skill.branch)?.label ?? "";

  const parts: string[] = [
    skill.title,
    skill.id,
    skill.proof,
    skill.equipment,
    branchLabel,
  ];

  for (const project of skill.projects) {
    parts.push(project.label, project.href);
  }

  for (const sideQuest of skill.sideQuests ?? []) {
    parts.push(sideQuest.label, sideQuest.href);
  }

  return parts.join(" ").toLowerCase().includes(normalized);
};

export const matchesSkillFilters = (
  skill: SkillNodeValue,
  state: SkillTreeState,
  doneSet: ReadonlySet<string>,
  index: SkillGraphIndex = skillGraphIndex
): boolean => {
  if (!inCumulativeSpace(skill.space, state.space)) {
    return false;
  }

  if (state.branch !== "all" && skill.branch !== state.branch) {
    return false;
  }

  if (state.buildNow && !isBuildNow(skill, doneSet, state.space)) {
    return false;
  }

  return matchesSearch(skill, state.search, index);
};

export const selectVisibleSkillIds = (
  state: SkillTreeState,
  tree: SkillTreeData = skillTree,
  index: SkillGraphIndex = skillGraphIndex
): ReadonlySet<string> => {
  if (state.pathMode && Option.isSome(state.selected)) {
    const selectedId = state.selected.value;

    if (index.byId.has(selectedId)) {
      const ancestors = index.ancestorsOf.get(selectedId);

      return new Set<string>([...(ancestors ?? []), selectedId]);
    }
  }

  const doneSet = new Set(state.doneIds);
  const visible = new Set<string>();

  for (const skill of tree.skills) {
    if (matchesSkillFilters(skill, state, doneSet, index)) {
      visible.add(skill.id);
    }
  }

  return visible;
};

const dividerForSpace = (
  space: SkillSpaceIdValue
): Option.Option<OrderedPathDivider> =>
  Match.value(space).pipe(
    Match.when("desk", () => Option.none()),
    Match.when("garage", () =>
      Option.some({
        space: "garage" as const,
        label: "Garage bay from here" as const,
      })
    ),
    Match.when("flex", () =>
      Option.some({
        space: "flex" as const,
        label: "Flex shop from here" as const,
      })
    ),
    Match.exhaustive
  );

export const selectOrderedPath = (
  state: SkillTreeState,
  _tree: SkillTreeData = skillTree,
  index: SkillGraphIndex = skillGraphIndex
): Option.Option<OrderedSkillPath> => {
  if (Option.isNone(state.selected)) {
    return Option.none();
  }

  const target = index.byId.get(state.selected.value);

  if (target === undefined) {
    return Option.none();
  }

  const orderedAncestorIds = index.orderedAncestorsOf.get(target.id) ?? [];
  const chain: SkillNodeValue[] = [];

  for (const ancestorId of orderedAncestorIds) {
    const node = index.byId.get(ancestorId);

    if (node !== undefined) {
      chain.push(node);
    }
  }

  chain.push(target);

  const doneSet = new Set(state.doneIds);
  let unmetPrereqCount = 0;

  for (const ancestorId of orderedAncestorIds) {
    if (!doneSet.has(ancestorId)) {
      unmetPrereqCount += 1;
    }
  }

  const steps: OrderedPathStep[] = [];
  const sideQuestMap = new Map<string, SkillProjectLinkValue>();
  let prevSpaceRank = 0;

  for (const skill of chain) {
    const rank = SPACE_RANK[skill.space];
    let dividerBefore: Option.Option<OrderedPathDivider> = Option.none();

    if (rank > prevSpaceRank) {
      dividerBefore = dividerForSpace(skill.space);
      prevSpaceRank = rank;
    }

    steps.push({
      skill,
      isTarget: skill.id === target.id,
      dividerBefore,
    });

    for (const sideQuest of skill.sideQuests ?? []) {
      if (!sideQuestMap.has(sideQuest.href)) {
        sideQuestMap.set(sideQuest.href, sideQuest);
      }
    }
  }

  return Option.some({
    target,
    steps,
    totalSteps: steps.length,
    unmetPrereqCount,
    sideQuests: [...sideQuestMap.values()],
  });
};

export const selectSpaceCounts = (
  tree: SkillTreeData = skillTree
): SpaceCounts => {
  let desk = 0;
  let garage = 0;
  let flex = 0;

  for (const skill of tree.skills) {
    if (inCumulativeSpace(skill.space, "desk")) {
      desk += 1;
    }

    if (inCumulativeSpace(skill.space, "garage")) {
      garage += 1;
    }

    if (inCumulativeSpace(skill.space, "flex")) {
      flex += 1;
    }
  }

  return {
    all: tree.skills.length,
    desk,
    garage,
    flex,
  };
};

export const selectBuildNowCount = (
  state: SkillTreeState,
  tree: SkillTreeData = skillTree
): number => {
  const doneSet = new Set(state.doneIds);
  let count = 0;

  for (const skill of tree.skills) {
    if (isBuildNow(skill, doneSet, state.space)) {
      count += 1;
    }
  }

  return count;
};

export const selectProgressSummary = (
  state: SkillTreeState,
  tree: SkillTreeData = skillTree
): string =>
  Match.value(state.lens).pipe(
    Match.when("mine", () => {
      const openCount = selectBuildNowCount(state, tree);
      const doneCount = state.doneIds.length;

      return doneCount > 0
        ? `${doneCount}/${tree.skills.length} done · ${openCount} open now`
        : `Start at L0 · ${openCount} open now`;
    }),
    Match.when("joel", () => {
      const mastered = countOf("mastered", tree);
      const building = countOf("in-progress", tree);
      const ready = countOf("ready", tree);
      const planned = countOf("planned", tree);
      const segments: string[] = ["Joel’s log"];

      if (mastered > 0) {
        segments.push(`${mastered} Mastered`);
      }

      segments.push(
        `${building} Building`,
        `${ready} Ready`,
        `${planned} Planned`
      );

      return segments.join(" · ");
    }),
    Match.exhaustive
  );

export const hasActiveFilters = (state: SkillTreeState): boolean =>
  state.space !== "all" ||
  state.branch !== "all" ||
  state.buildNow ||
  state.search.trim() !== "" ||
  state.pathMode;

export const hasSecondaryFilterDot = (state: SkillTreeState): boolean =>
  state.branch !== "all" || state.desktopView !== "graph";

const emptyStringSet: ReadonlySet<string> = new Set();

export const edgeRelationRank = (relation: EdgeRelation): number =>
  Match.value(relation).pipe(
    Match.when("dim", () => 0),
    Match.when("default", () => 1),
    Match.when("hover", () => 2),
    Match.when("prereq", () => 3),
    Match.when("unlock", () => 4),
    Match.exhaustive
  );

export const selectEdgeFocus = (
  state: SkillTreeState,
  index: SkillGraphIndex = skillGraphIndex
): EdgeFocusResult => {
  const focusId = Option.orElse(state.hovered, () => state.selected);

  const upstreamIds: ReadonlySet<string> = Option.isSome(focusId)
    ? (index.ancestorsOf.get(focusId.value) ?? emptyStringSet)
    : emptyStringSet;

  const downstreamIds: ReadonlySet<string> = Option.isSome(focusId)
    ? new Set(index.childrenOf.get(focusId.value))
    : emptyStringSet;

  const selectedId = Option.getOrNull(state.selected);
  const hoveredId = Option.getOrNull(state.hovered);

  const selectedAncestors =
    selectedId === null
      ? emptyStringSet
      : (index.ancestorsOf.get(selectedId) ?? emptyStringSet);

  const selectedUnlocks: ReadonlySet<string> =
    selectedId === null
      ? emptyStringSet
      : new Set(index.childrenOf.get(selectedId));

  const activePathIds: ReadonlySet<string> | null =
    state.pathMode && selectedId !== null
      ? new Set([...selectedAncestors, selectedId])
      : null;

  const nodeRelation = (id: string): NodeRelation => {
    if (selectedId === null) {
      return "default";
    }

    if (activePathIds !== null) {
      if (id === selectedId) {
        return "selected";
      }

      return activePathIds.has(id) ? "prereq" : "dim";
    }

    if (id === selectedId) {
      return "selected";
    }

    if (selectedAncestors.has(id)) {
      return "prereq";
    }

    if (selectedUnlocks.has(id)) {
      return "unlock";
    }

    return "dim";
  };

  const edgeRelation = (fromId: string, toId: string): EdgeRelation => {
    if (activePathIds !== null) {
      return activePathIds.has(fromId) && activePathIds.has(toId)
        ? "prereq"
        : "dim";
    }

    if (selectedId !== null) {
      if (
        (toId === selectedId && selectedAncestors.has(fromId)) ||
        (selectedAncestors.has(toId) && selectedAncestors.has(fromId))
      ) {
        return "prereq";
      }

      if (fromId === selectedId) {
        return "unlock";
      }

      if (hoveredId !== null && (fromId === hoveredId || toId === hoveredId)) {
        return "hover";
      }

      return "dim";
    }

    if (hoveredId !== null) {
      return fromId === hoveredId || toId === hoveredId ? "hover" : "dim";
    }

    return "default";
  };

  return {
    focusId,
    selectedId: state.selected,
    hoveredId: state.hovered,
    upstreamIds,
    downstreamIds,
    nodeRelation,
    edgeRelation,
  };
};
