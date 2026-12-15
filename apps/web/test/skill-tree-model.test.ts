import { expect, it } from "@effect/vitest";
import { Option, Schema } from "effect";

import type { SkillNodeValue } from "../../site/src/skill-tree.js";
import {
  buildSkillGraphIndex,
  compactBadgeLabel,
  decodeDoneIds,
  DONE_STORAGE_KEY,
  edgeRelationRank,
  encodeDoneIds,
  hasActiveFilters,
  hasSecondaryFilterDot,
  inCumulativeSpace,
  initialSkillTreeState,
  isBuildNow,
  joelSkillState,
  matchesSearch,
  parseSkillTreeQuery,
  reduceSkillTree,
  selectBuildNowCount,
  selectEdgeFocus,
  selectOrderedPath,
  selectProgressSummary,
  selectSkillBadge,
  selectSpaceCounts,
  selectVisibleSkillIds,
  serializeSkillTreeQuery,
  skillGraphIndex,
  skillTree,
  SkillTreeMessages,
  SkillTreeModel,
  viewerSkillState,
} from "../src/features/skill-tree-model.js";

const {
  ClearSelection,
  HoverSkill,
  HydrateDone,
  HydrateUrl,
  ResetFilters,
  SelectSkill,
  SetAxis,
  SetBranch,
  SetDesktopView,
  SetLens,
  SetSearch,
  SetSheetDetent,
  SetSpace,
  ToggleBranch,
  ToggleBuildNow,
  ToggleDone,
  ToggleFilterOpen,
  TogglePathMode,
} = SkillTreeMessages.cases;

it("builds an O(1) graph index with topologically ordered ancestors for all 28 skills", () => {
  const index = buildSkillGraphIndex(skillTree);

  expect(index.byId.size).toBe(28);
  expect(index.branchById.size).toBe(6);
  expect(index.levelByNum.size).toBe(5);
  expect(index.spaceById.size).toBe(3);

  expect(index.childrenOf.get("bench-power")).toEqual([
    "mcu-serial-pwm",
    "servo-streaming",
    "feeders-conveyors",
    "cnc-aluminum",
  ]);

  for (const skill of skillTree.skills) {
    const ancestorSet = index.ancestorsOf.get(skill.id);
    const ordered = index.orderedAncestorsOf.get(skill.id);

    expect(ancestorSet).toBeDefined();
    expect(ordered).toBeDefined();
    expect(ordered?.length).toBe(ancestorSet?.size);
    expect(ancestorSet?.has(skill.id)).toBe(false);

    const positionOf = new Map(
      (ordered ?? []).map((id, position) => [id, position])
    );

    for (const ancestorId of ordered ?? []) {
      const ancestor = index.byId.get(ancestorId);

      expect(ancestor).toBeDefined();
      expect(ancestor?.level).toBeLessThan(skill.level);

      for (const reqId of ancestor?.requires ?? []) {
        const reqPos = positionOf.get(reqId);
        const curPos = positionOf.get(ancestorId);

        expect(reqPos).toBeDefined();
        expect(curPos).toBeDefined();
        expect(reqPos).toBeLessThan(curPos ?? -1);
      }
    }
  }
});

it("starts with no preselected skill, round-trips the Effect Schema model, and shows all 4 L0 Start skills", () => {
  expect(Option.isNone(initialSkillTreeState.selected)).toBe(true);
  expect(Option.isNone(initialSkillTreeState.hovered)).toBe(true);
  expect(initialSkillTreeState.space).toBe("all");
  expect(initialSkillTreeState.branch).toBe("all");
  expect(initialSkillTreeState.buildNow).toBe(false);
  expect(initialSkillTreeState.pathMode).toBe(false);
  expect(initialSkillTreeState.search).toBe("");
  expect(initialSkillTreeState.lens).toBe("mine");
  expect(initialSkillTreeState.axis).toBe("vertical");
  expect(initialSkillTreeState.desktopView).toBe("graph");
  expect(initialSkillTreeState.sheetDetent).toBe("closed");
  expect(initialSkillTreeState.filterOpen).toBe(false);
  expect(initialSkillTreeState.doneIds).toEqual([]);

  const encoded = Schema.encodeSync(SkillTreeModel)(initialSkillTreeState);
  const decoded = Schema.decodeSync(SkillTreeModel)(encoded);

  expect(decoded).toEqual(initialSkillTreeState);

  const visible = selectVisibleSkillIds(
    initialSkillTreeState,
    skillTree,
    skillGraphIndex
  );

  expect(visible.size).toBe(28);

  const startSkills = skillTree.skills.filter(
    (skill) => skill.requires.length === 0
  );

  expect(startSkills.map((skill) => skill.id)).toEqual([
    "bench-power",
    "print-tolerances",
    "sim-agent-loops",
    "always-ready-rig",
    "cardboard-kinematics",
  ]);

  for (const skill of startSkills) {
    expect(visible.has(skill.id)).toBe(true);
    expect(viewerSkillState(skill, new Set(), skillGraphIndex).kind).toBe(
      "start"
    );
  }
});

it("computes cumulative space ladder counts and filters correctly", () => {
  expect(selectSpaceCounts(skillTree)).toEqual({
    all: 28,
    desk: 18,
    garage: 24,
    flex: 28,
  });

  expect(inCumulativeSpace("desk", "desk")).toBe(true);
  expect(inCumulativeSpace("garage", "desk")).toBe(false);
  expect(inCumulativeSpace("desk", "garage")).toBe(true);
  expect(inCumulativeSpace("garage", "garage")).toBe(true);
  expect(inCumulativeSpace("flex", "garage")).toBe(false);
  expect(inCumulativeSpace("flex", "flex")).toBe(true);
  expect(inCumulativeSpace("flex", "all")).toBe(true);

  const deskState = reduceSkillTree(
    initialSkillTreeState,
    SetSpace.make({ space: "desk" }),
    skillGraphIndex
  );

  const garageState = reduceSkillTree(
    deskState,
    SetSpace.make({ space: "garage" }),
    skillGraphIndex
  );

  const flexState = reduceSkillTree(
    garageState,
    SetSpace.make({ space: "flex" }),
    skillGraphIndex
  );

  expect(
    selectVisibleSkillIds(deskState, skillTree, skillGraphIndex).size
  ).toBe(18);
  expect(
    selectVisibleSkillIds(garageState, skillTree, skillGraphIndex).size
  ).toBe(24);
  expect(
    selectVisibleSkillIds(flexState, skillTree, skillGraphIndex).size
  ).toBe(28);
});

it("updates Build now and viewerSkillState dynamically as doneIds toggle", () => {
  expect(selectBuildNowCount(initialSkillTreeState, skillTree)).toBe(5);

  const buildNowInitial = reduceSkillTree(
    initialSkillTreeState,
    ToggleBuildNow.make({}),
    skillGraphIndex
  );

  expect([
    ...selectVisibleSkillIds(buildNowInitial, skillTree, skillGraphIndex),
  ]).toEqual([
    "bench-power",
    "print-tolerances",
    "sim-agent-loops",
    "always-ready-rig",
    "cardboard-kinematics",
  ]);

  const afterBench = reduceSkillTree(
    buildNowInitial,
    ToggleDone.make({ id: "bench-power" }),
    skillGraphIndex
  );

  const doneAfterBench = new Set(afterBench.doneIds);
  const benchSkill = skillGraphIndex.byId.get("bench-power");
  const mcuSkill = skillGraphIndex.byId.get("mcu-serial-pwm");
  const servoSkill = skillGraphIndex.byId.get("servo-streaming");

  expect(benchSkill).toBeDefined();
  expect(mcuSkill).toBeDefined();
  expect(servoSkill).toBeDefined();

  if (benchSkill !== undefined) {
    expect(
      viewerSkillState(benchSkill, doneAfterBench, skillGraphIndex)
    ).toEqual({
      kind: "done",
      tone: "verified",
      label: "Done",
      missingCount: 0,
    });
  }

  if (mcuSkill !== undefined) {
    expect(viewerSkillState(mcuSkill, doneAfterBench, skillGraphIndex)).toEqual(
      {
        kind: "open",
        tone: "ready",
        label: "Open now",
        missingCount: 0,
      }
    );
    expect(isBuildNow(mcuSkill, doneAfterBench, "all")).toBe(true);
  }

  if (servoSkill !== undefined) {
    expect(
      viewerSkillState(servoSkill, doneAfterBench, skillGraphIndex)
    ).toEqual({
      kind: "locked",
      tone: "planned",
      label: "Needs 2",
      missingCount: 2,
    });
    expect(isBuildNow(servoSkill, doneAfterBench, "all")).toBe(false);
  }

  expect(selectVisibleSkillIds(afterBench, skillTree, skillGraphIndex)).toEqual(
    new Set([
      "print-tolerances",
      "sim-agent-loops",
      "always-ready-rig",
      "cardboard-kinematics",
      "mcu-serial-pwm",
    ])
  );

  const afterPrint = reduceSkillTree(
    afterBench,
    ToggleDone.make({ id: "print-tolerances" }),
    skillGraphIndex
  );

  expect(selectBuildNowCount(afterPrint, skillTree)).toBe(5);
  expect(selectVisibleSkillIds(afterPrint, skillTree, skillGraphIndex)).toEqual(
    new Set([
      "sim-agent-loops",
      "always-ready-rig",
      "cardboard-kinematics",
      "mcu-serial-pwm",
      "feeders-conveyors",
    ])
  );

  const afterGearbox = reduceSkillTree(
    afterPrint,
    ToggleDone.make({ id: "gearboxes-mechanisms" }),
    skillGraphIndex
  );

  const cncSkill = skillGraphIndex.byId.get("cnc-aluminum");

  expect(cncSkill).toBeDefined();

  if (cncSkill !== undefined) {
    const doneSet = new Set(afterGearbox.doneIds);

    expect(isBuildNow(cncSkill, doneSet, "desk")).toBe(false);
    expect(isBuildNow(cncSkill, doneSet, "garage")).toBe(true);
    expect(isBuildNow(cncSkill, doneSet, "all")).toBe(true);
  }

  const untoggled = reduceSkillTree(
    afterGearbox,
    ToggleDone.make({ id: "bench-power" }),
    skillGraphIndex
  );

  expect(untoggled.doneIds.includes("bench-power")).toBe(false);

  const invalidToggle = reduceSkillTree(
    untoggled,
    ToggleDone.make({ id: "does-not-exist" }),
    skillGraphIndex
  );

  expect(invalidToggle).toBe(untoggled);
});

it("traces ordered L0-to-target paths with shop-tier dividers, deduped sideQuests, and mobile sheet close", () => {
  expect(
    Option.isNone(
      selectOrderedPath(initialSkillTreeState, skillTree, skillGraphIndex)
    )
  ).toBe(true);

  const selected = reduceSkillTree(
    initialSkillTreeState,
    SelectSkill.make({ id: "dynamic-legged-foc", openSheet: true }),
    skillGraphIndex
  );

  expect(selected.selected).toEqual(Option.some("dynamic-legged-foc"));
  expect(selected.sheetDetent).toBe("peek");

  const expanded = reduceSkillTree(
    selected,
    SelectSkill.make({ id: "dynamic-legged-foc", openSheet: true }),
    skillGraphIndex
  );

  expect(expanded.sheetDetent).toBe("expanded");

  const collapsedBack = reduceSkillTree(
    expanded,
    SelectSkill.make({ id: "dynamic-legged-foc", openSheet: true }),
    skillGraphIndex
  );

  expect(collapsedBack.sheetDetent).toBe("peek");

  const pathOn = reduceSkillTree(
    collapsedBack,
    TogglePathMode.make({ closeMobileSheet: true }),
    skillGraphIndex
  );

  expect(pathOn.pathMode).toBe(true);
  expect(pathOn.sheetDetent).toBe("closed");

  const ordered = selectOrderedPath(pathOn, skillTree, skillGraphIndex);

  expect(Option.isSome(ordered)).toBe(true);

  if (Option.isSome(ordered)) {
    const { sideQuests, steps, target, totalSteps, unmetPrereqCount } =
      ordered.value;

    expect(target.id).toBe("dynamic-legged-foc");
    expect(totalSteps).toBe(steps.length);
    expect(unmetPrereqCount).toBe(steps.length - 1);
    expect(steps[0]?.skill.level).toBe(0);
    expect(steps.at(-1)?.skill.id).toBe("dynamic-legged-foc");
    expect(steps.at(-1)?.isTarget).toBe(true);

    const dividers = steps.flatMap((step) =>
      Option.isSome(step.dividerBefore)
        ? [{ skillId: step.skill.id, label: step.dividerBefore.value.label }]
        : []
    );

    expect(dividers).toEqual([
      { skillId: "cnc-aluminum", label: "Garage bay from here" },
      { skillId: "dynamic-legged-foc", label: "Flex shop from here" },
    ]);

    const hrefs = sideQuests.map((quest) => quest.href);

    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
  }

  const pathVisible = selectVisibleSkillIds(pathOn, skillTree, skillGraphIndex);

  expect(pathVisible.has("dynamic-legged-foc")).toBe(true);
  expect(pathVisible.has("bench-power")).toBe(true);
  expect(pathVisible.has("always-ready-rig")).toBe(false);

  const wireEdmState = reduceSkillTree(
    pathOn,
    SelectSkill.make({ id: "wire-edm" }),
    skillGraphIndex
  );

  const wireEdmWithOneDone = reduceSkillTree(
    wireEdmState,
    ToggleDone.make({ id: "bench-power" }),
    skillGraphIndex
  );

  const wireEdmPath = selectOrderedPath(
    wireEdmWithOneDone,
    skillTree,
    skillGraphIndex
  );

  expect(Option.isSome(wireEdmPath)).toBe(true);

  if (Option.isSome(wireEdmPath)) {
    const dividers = wireEdmPath.value.steps.flatMap((step) =>
      Option.isSome(step.dividerBefore) ? [step.dividerBefore.value.label] : []
    );

    expect(dividers).toEqual(["Garage bay from here"]);
    expect(wireEdmPath.value.unmetPrereqCount).toBe(
      wireEdmPath.value.totalSteps - 2
    );
  }

  const kinematicsState = reduceSkillTree(
    initialSkillTreeState,
    SelectSkill.make({ id: "kinematics-frames" }),
    skillGraphIndex
  );

  const kinematicsPath = selectOrderedPath(
    kinematicsState,
    skillTree,
    skillGraphIndex
  );

  expect(Option.isSome(kinematicsPath)).toBe(true);

  if (Option.isSome(kinematicsPath)) {
    const dividers = kinematicsPath.value.steps.flatMap((step) =>
      Option.isSome(step.dividerBefore) ? [step.dividerBefore.value.label] : []
    );

    expect(dividers).toEqual([]);
    expect(kinematicsPath.value.sideQuests.map((quest) => quest.href)).toEqual([
      "/projects/eyeball/materials-and-manufacturing",
      "/projects/eyeball/electronics-and-pcb",
      "/projects/eyeball/servo-types",
      "/projects/eyeball/linkages-and-transmission",
      "/projects/parol6/steppers-vs-foc",
    ]);
  }

  const l0SelectedFromPath = reduceSkillTree(
    pathOn,
    SelectSkill.make({ id: "bench-power" }),
    skillGraphIndex
  );

  expect(l0SelectedFromPath.pathMode).toBe(false);

  const l0PathToggle = reduceSkillTree(
    l0SelectedFromPath,
    TogglePathMode.make({}),
    skillGraphIndex
  );

  expect(l0PathToggle.pathMode).toBe(false);

  const cleared = reduceSkillTree(
    pathOn,
    ClearSelection.make({}),
    skillGraphIndex
  );

  expect(Option.isNone(cleared.selected)).toBe(true);
  expect(cleared.pathMode).toBe(false);
  expect(cleared.sheetDetent).toBe("closed");
});

const searchVisibleIds = (query: string) => {
  const state = reduceSkillTree(
    initialSkillTreeState,
    SetSearch.make({ search: query }),
    skillGraphIndex
  );

  return selectVisibleSkillIds(state, skillTree, skillGraphIndex);
};

it("searches case-insensitively across title, id, proof, equipment, branch, projects, and sideQuests", () => {
  expect(searchVisibleIds("   ").size).toBe(28);
  expect(searchVisibleIds("eyeball").has("bench-power")).toBe(true);
  expect(searchVisibleIds("eyeball").has("kinematics-frames")).toBe(true);
  expect(searchVisibleIds("eyeball").has("cnc-aluminum")).toBe(true);

  expect(searchVisibleIds("arm").has("kinematics-frames")).toBe(true);
  expect(searchVisibleIds("arm").has("industrial-cell-arms")).toBe(true);
  expect(searchVisibleIds("arm").has("can-qdd-foc")).toBe(true);

  expect(searchVisibleIds("CNC").has("cnc-aluminum")).toBe(true);
  expect(searchVisibleIds("cnc").has("dynamic-legged-foc")).toBe(true);

  expect(searchVisibleIds("servo").has("mcu-serial-pwm")).toBe(true);
  expect(searchVisibleIds("servo").has("servo-streaming")).toBe(true);
  expect(searchVisibleIds("servo").has("smt-pick-and-place")).toBe(true);

  expect(searchVisibleIds("piezo").size).toBe(0);

  const piezoSample: SkillNodeValue = {
    id: "piezo-stage",
    title: "Nanometer flexure stage",
    branch: "fab",
    level: 2,
    status: "planned",
    space: "desk",
    requires: [],
    equipment: "Piezo actuator stack and flexure block",
    story: "Precision stage test",
    proof: "Hold sub-micron repeatability",
    patterns: [],
    projects: [],
    sideQuests: [
      {
        label: "Side quest: Piezo drivers",
        href: "/projects/eyeball/piezo-drivers",
      },
    ],
  };

  expect(matchesSearch(piezoSample, "piezo", skillGraphIndex)).toBe(true);
  expect(matchesSearch(piezoSample, "PIEZO-DRIVERS", skillGraphIndex)).toBe(
    true
  );
  expect(matchesSearch(piezoSample, "metal", skillGraphIndex)).toBe(true);
});

it("switches between My Path and Joel's Log lenses cleanly", () => {
  const benchSkill = skillGraphIndex.byId.get("bench-power");
  const simSkill = skillGraphIndex.byId.get("sim-agent-loops");
  const wireSkill = skillGraphIndex.byId.get("wire-edm");

  expect(benchSkill).toBeDefined();
  expect(simSkill).toBeDefined();
  expect(wireSkill).toBeDefined();

  expect(selectProgressSummary(initialSkillTreeState, skillTree)).toBe(
    "Start at L0 · 5 open now"
  );

  const withDone = reduceSkillTree(
    initialSkillTreeState,
    ToggleDone.make({ id: "bench-power" }),
    skillGraphIndex
  );

  expect(selectProgressSummary(withDone, skillTree)).toBe(
    "1/28 done · 5 open now"
  );

  const joelState = reduceSkillTree(
    withDone,
    SetLens.make({ lens: "joel" }),
    skillGraphIndex
  );

  expect(joelState.lens).toBe("joel");
  expect(selectProgressSummary(joelState, skillTree)).toBe(
    "Joel’s log · 7 Building · 8 Ready · 13 Planned"
  );

  if (benchSkill !== undefined) {
    expect(selectSkillBadge(benchSkill, withDone, skillGraphIndex)).toEqual({
      kind: "done",
      tone: "verified",
      label: "Done",
      missingCount: 0,
    });
    expect(selectSkillBadge(benchSkill, joelState, skillGraphIndex)).toEqual({
      kind: "building",
      tone: "building",
      label: "Building",
    });
  }

  if (simSkill !== undefined) {
    expect(joelSkillState(simSkill)).toEqual({
      kind: "ready",
      tone: "ready",
      label: "Ready",
    });
  }

  if (wireSkill !== undefined) {
    expect(joelSkillState(wireSkill)).toEqual({
      kind: "planned",
      tone: "planned",
      label: "Planned",
    });
  }

  expect(compactBadgeLabel("Start here")).toBe("Start");
  expect(compactBadgeLabel("Open now")).toBe("Open");
  expect(compactBadgeLabel("Needs 5")).toBe("Req 5");
  expect(compactBadgeLabel("Building")).toBe("Building");
});

it("handles branch, layout, sheet, filter drawer, and ResetFilters transitions", () => {
  const toggledOn = reduceSkillTree(
    initialSkillTreeState,
    ToggleBranch.make({ branch: "motion" }),
    skillGraphIndex
  );

  expect(toggledOn.branch).toBe("motion");
  expect(hasActiveFilters(toggledOn)).toBe(true);
  expect(hasSecondaryFilterDot(toggledOn)).toBe(true);

  const toggledOff = reduceSkillTree(
    toggledOn,
    ToggleBranch.make({ branch: "motion" }),
    skillGraphIndex
  );

  expect(toggledOff.branch).toBe("all");

  const setBranch = reduceSkillTree(
    toggledOff,
    SetBranch.make({ branch: "fab" }),
    skillGraphIndex
  );

  expect(setBranch.branch).toBe("fab");

  const invalidBranch = reduceSkillTree(
    setBranch,
    SetBranch.make({ branch: "unknown-branch" }),
    skillGraphIndex
  );

  expect(invalidBranch).toBe(setBranch);

  let dirty = setBranch;

  dirty = reduceSkillTree(
    dirty,
    SetSpace.make({ space: "garage" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(dirty, ToggleBuildNow.make({}), skillGraphIndex);
  dirty = reduceSkillTree(
    dirty,
    SetSearch.make({ search: "cnc" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(dirty, ToggleFilterOpen.make({}), skillGraphIndex);
  dirty = reduceSkillTree(
    dirty,
    SetLens.make({ lens: "joel" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(
    dirty,
    SetAxis.make({ axis: "horizontal" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(
    dirty,
    SetDesktopView.make({ desktopView: "list" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(
    dirty,
    ToggleDone.make({ id: "bench-power" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(
    dirty,
    SelectSkill.make({ id: "kinematics-frames" }),
    skillGraphIndex
  );
  dirty = reduceSkillTree(dirty, TogglePathMode.make({}), skillGraphIndex);
  dirty = reduceSkillTree(
    dirty,
    SetSheetDetent.make({ detent: "expanded" }),
    skillGraphIndex
  );

  expect(dirty.filterOpen).toBe(true);
  expect(dirty.desktopView).toBe("list");
  expect(dirty.sheetDetent).toBe("expanded");
  expect(hasSecondaryFilterDot(dirty)).toBe(true);

  const reset = reduceSkillTree(dirty, ResetFilters.make({}), skillGraphIndex);

  expect(reset.space).toBe("all");
  expect(reset.branch).toBe("all");
  expect(reset.buildNow).toBe(false);
  expect(reset.search).toBe("");
  expect(reset.pathMode).toBe(false);
  expect(reset.filterOpen).toBe(false);
  expect(reset.doneIds).toEqual(["bench-power"]);
  expect(reset.lens).toBe("joel");
  expect(reset.axis).toBe("horizontal");
  expect(reset.selected).toEqual(Option.some("kinematics-frames"));
  expect(hasActiveFilters(reset)).toBe(false);
  expect(hasSecondaryFilterDot(reset)).toBe(true);
});

it("classifies node and edge focus relations for hover preview, selection, and pathMode", () => {
  const idleFocus = selectEdgeFocus(initialSkillTreeState, skillGraphIndex);

  expect(Option.isNone(idleFocus.focusId)).toBe(true);
  expect(idleFocus.nodeRelation("kinematics-frames")).toBe("default");
  expect(idleFocus.edgeRelation("bench-power", "mcu-serial-pwm")).toBe(
    "default"
  );

  const hoveredOnly = reduceSkillTree(
    initialSkillTreeState,
    HoverSkill.make({ id: Option.some("kinematics-frames") }),
    skillGraphIndex
  );

  const hoverFocus = selectEdgeFocus(hoveredOnly, skillGraphIndex);

  expect(hoverFocus.focusId).toEqual(Option.some("kinematics-frames"));
  expect(hoverFocus.upstreamIds).toEqual(
    new Set([
      "bench-power",
      "print-tolerances",
      "cardboard-kinematics",
      "mcu-serial-pwm",
      "gearboxes-mechanisms",
    ])
  );
  expect(hoverFocus.downstreamIds).toEqual(
    new Set(["can-qdd-foc", "industrial-cell-arms"])
  );
  expect(hoverFocus.nodeRelation("kinematics-frames")).toBe("default");
  expect(
    hoverFocus.edgeRelation("gearboxes-mechanisms", "kinematics-frames")
  ).toBe("hover");
  expect(hoverFocus.edgeRelation("kinematics-frames", "can-qdd-foc")).toBe(
    "hover"
  );
  expect(hoverFocus.edgeRelation("always-ready-rig", "milestone-beats")).toBe(
    "dim"
  );

  const selectedAndHovered = reduceSkillTree(
    reduceSkillTree(
      initialSkillTreeState,
      SelectSkill.make({ id: "kinematics-frames" }),
      skillGraphIndex
    ),
    HoverSkill.make({ id: Option.some("always-ready-rig") }),
    skillGraphIndex
  );

  const combinedFocus = selectEdgeFocus(selectedAndHovered, skillGraphIndex);

  expect(combinedFocus.focusId).toEqual(Option.some("always-ready-rig"));
  expect(combinedFocus.selectedId).toEqual(Option.some("kinematics-frames"));
  expect(combinedFocus.nodeRelation("kinematics-frames")).toBe("selected");
  expect(combinedFocus.nodeRelation("bench-power")).toBe("prereq");
  expect(combinedFocus.nodeRelation("can-qdd-foc")).toBe("unlock");
  expect(combinedFocus.nodeRelation("always-ready-rig")).toBe("dim");
  expect(combinedFocus.edgeRelation("bench-power", "mcu-serial-pwm")).toBe(
    "prereq"
  );
  expect(
    combinedFocus.edgeRelation("mcu-serial-pwm", "kinematics-frames")
  ).toBe("prereq");
  expect(combinedFocus.edgeRelation("kinematics-frames", "can-qdd-foc")).toBe(
    "unlock"
  );
  expect(
    combinedFocus.edgeRelation("always-ready-rig", "milestone-beats")
  ).toBe("hover");
  expect(combinedFocus.edgeRelation("sim-agent-loops", "camera-vision")).toBe(
    "dim"
  );

  const pathModeState = reduceSkillTree(
    selectedAndHovered,
    TogglePathMode.make({}),
    skillGraphIndex
  );

  const pathFocus = selectEdgeFocus(pathModeState, skillGraphIndex);

  expect(pathFocus.nodeRelation("kinematics-frames")).toBe("selected");
  expect(pathFocus.nodeRelation("bench-power")).toBe("prereq");
  expect(pathFocus.nodeRelation("can-qdd-foc")).toBe("dim");
  expect(pathFocus.edgeRelation("bench-power", "mcu-serial-pwm")).toBe(
    "prereq"
  );
  expect(pathFocus.edgeRelation("kinematics-frames", "can-qdd-foc")).toBe(
    "dim"
  );

  expect(edgeRelationRank("dim")).toBeLessThan(edgeRelationRank("default"));
  expect(edgeRelationRank("default")).toBeLessThan(edgeRelationRank("hover"));
  expect(edgeRelationRank("hover")).toBeLessThan(edgeRelationRank("prereq"));
  expect(edgeRelationRank("prereq")).toBeLessThan(edgeRelationRank("unlock"));
});

it("decodes localStorage done IDs safely and round-trips URL query codecs cleanly", () => {
  expect(DONE_STORAGE_KEY).toBe("joel_build_skills_done_v1");

  expect(decodeDoneIds(null, skillGraphIndex)).toEqual([]);
  expect(decodeDoneIds("", skillGraphIndex)).toEqual([]);
  expect(decodeDoneIds("{broken json", skillGraphIndex)).toEqual([]);
  expect(decodeDoneIds('{"not":"an array"}', skillGraphIndex)).toEqual([]);
  expect(
    decodeDoneIds(
      '["bench-power","unknown-id",42,null,"bench-power","print-tolerances"]',
      skillGraphIndex
    )
  ).toEqual(["bench-power", "print-tolerances"]);

  const encoded = encodeDoneIds([
    "bench-power",
    "print-tolerances",
    "bench-power",
  ]);

  expect(decodeDoneIds(encoded, skillGraphIndex)).toEqual([
    "bench-power",
    "print-tolerances",
  ]);

  const hydratedDone = reduceSkillTree(
    initialSkillTreeState,
    HydrateDone.make({
      doneIds: ["bench-power", "bogus", "bench-power", "sim-agent-loops"],
    }),
    skillGraphIndex
  );

  expect(hydratedDone.doneIds).toEqual(["bench-power", "sim-agent-loops"]);

  expect(serializeSkillTreeQuery(initialSkillTreeState)).toBe("");
  expect(parseSkillTreeQuery("", skillGraphIndex)).toEqual({});

  const customState = {
    ...initialSkillTreeState,
    selected: Option.some("kinematics-frames"),
    space: "garage" as const,
    branch: "motion",
    pathMode: true,
    buildNow: true,
    axis: "horizontal" as const,
  };

  const query = serializeSkillTreeQuery(customState);

  expect(query).toBe(
    "?skill=kinematics-frames&space=garage&branch=motion&path=1&now=1&axis=horizontal"
  );

  const parsed = parseSkillTreeQuery(query, skillGraphIndex);

  expect(parsed).toEqual({
    skill: "kinematics-frames",
    space: "garage",
    branch: "motion",
    path: true,
    now: true,
    axis: "horizontal",
  });

  const hydratedFromUrl = reduceSkillTree(
    initialSkillTreeState,
    HydrateUrl.make({ params: parsed }),
    skillGraphIndex
  );

  expect(hydratedFromUrl.selected).toEqual(Option.some("kinematics-frames"));
  expect(hydratedFromUrl.sheetDetent).toBe("peek");
  expect(hydratedFromUrl.space).toBe("garage");
  expect(hydratedFromUrl.branch).toBe("motion");
  expect(hydratedFromUrl.pathMode).toBe(true);
  expect(hydratedFromUrl.buildNow).toBe(true);
  expect(hydratedFromUrl.axis).toBe("horizontal");
  expect(serializeSkillTreeQuery(hydratedFromUrl)).toBe(query);

  expect(
    parseSkillTreeQuery(
      "?skill=unknown&space=mars&branch=invalid&path=1&now=0&axis=diagonal",
      skillGraphIndex
    )
  ).toEqual({});

  expect(
    parseSkillTreeQuery("?skill=bench-power&path=1", skillGraphIndex)
  ).toEqual({
    skill: "bench-power",
  });
});
