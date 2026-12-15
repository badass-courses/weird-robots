import { ssr } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { beforeEach, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";

import { SkillTree } from "../src/client/effect-ui/skills.js";
import {
  DONE_STORAGE_KEY,
  SkillTreeMessages,
} from "../src/features/skill-tree-model.js";

const {
  HoverSkill,
  ResetFilters,
  SelectSkill,
  SetAxis,
  SetDesktopView,
  SetLens,
  SetSearch,
  SetSpace,
  ToggleBuildNow,
  ToggleDone,
  ToggleFilterOpen,
  TogglePathMode,
} = SkillTreeMessages.cases;

beforeEach(() => {
  globalThis.localStorage?.clear();
  globalThis.history?.replaceState(null, "", "/skills");
});

it.effect(
  "renders SSR with no preselection wall, 28 nodes, 46 orthogonal SVG edges, and all 5 L0 Start skills",
  () =>
    Effect.gen(function* initialSsr() {
      const { adopted, container } = yield* ssr(SkillTree, {});

      expect(adopted).toEqual(["/SkillTree"]);

      const shell = container.querySelector<HTMLElement>(
        'section.skill-graph-shell[data-skill-graph="true"]'
      );

      expect(shell?.dataset.viewMode).toBe("graph");
      expect(shell?.dataset.hasSelection).toBe("false");

      const graphNodes = container.querySelectorAll(".skill-graph-node");

      const dagEdges = container.querySelectorAll(
        "svg.skill-graph-svg path.skill-dag-edge"
      );

      expect(graphNodes).toHaveLength(28);
      expect(dagEdges).toHaveLength(46);
      expect(dagEdges[0]?.namespaceURI).toBe("http://www.w3.org/2000/svg");
      expect(dagEdges[0]?.getAttribute("vector-effect")).toBe(
        "non-scaling-stroke"
      );

      expect(
        container.querySelector('.skill-graph-node[data-rel="dim"]')
      ).toBeNull();
      expect(
        container.querySelector('.skill-graph-node[aria-current="true"]')
      ).toBeNull();

      const startLabels = [
        ...container.querySelectorAll(
          '.skill-ladder-view .skill-card-state[data-tone="start"]'
        ),
      ].map((el) => el.textContent);

      expect(startLabels).toHaveLength(5);
      expect(startLabels.every((text) => text === "Start here")).toBe(true);

      const deskStamps = container.querySelectorAll(
        '.skill-graph-node[data-space="desk"] .skill-space-stamp'
      );

      const garStamps = container.querySelectorAll(
        '.skill-graph-node[data-space="garage"] .skill-space-stamp.gar'
      );

      const flexStamps = container.querySelectorAll(
        '.skill-graph-node[data-space="flex"] .skill-space-stamp.flex'
      );

      expect(deskStamps).toHaveLength(0);
      expect(garStamps).toHaveLength(6);
      expect(flexStamps).toHaveLength(4);

      expect(container.querySelector(".skill-insp-empty")).not.toBeNull();
      expect(
        container.querySelectorAll(".skill-insp-empty-list button")
      ).toHaveLength(5);
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "filters cumulatively by space, Build now, lens, axis, layout, branch header solo, and search",
  () =>
    Effect.gen(function* controlsAndFilters() {
      const { container, root } = yield* ssr(SkillTree, {});

      const spaceLabels = [
        ...container.querySelectorAll(".skill-space-seg button"),
      ].map((btn) => btn.textContent);

      expect(spaceLabels).toEqual([
        "All (28)",
        "Desk (18)",
        "+Garage (24)",
        "+Flex (28)",
      ]);

      const matchCount = () =>
        container.querySelector(".skill-match-count")?.textContent;

      expect(matchCount()).toBe("28 of 28");

      root.send(SetSpace.make({ space: "desk" }));
      yield* TestHost.settle;
      expect(matchCount()).toBe("18 of 28");

      root.send(SetSpace.make({ space: "garage" }));
      yield* TestHost.settle;
      expect(matchCount()).toBe("24 of 28");

      root.send(SetSpace.make({ space: "flex" }));
      yield* TestHost.settle;
      expect(matchCount()).toBe("28 of 28");

      root.send(ToggleBuildNow.make({}));
      yield* TestHost.settle;
      expect(matchCount()).toBe("5 of 28");
      expect(
        container
          .querySelector(".skill-build-now-btn")
          ?.getAttribute("aria-pressed")
      ).toBe("true");

      root.send(ToggleBuildNow.make({}));
      root.send(SetLens.make({ lens: "joel" }));
      yield* TestHost.settle;
      expect(
        container.querySelector('[data-progress-summary="true"]')?.textContent
      ).toContain("Joel’s log");
      expect(
        container.querySelector('.skill-card-state[data-tone="building"]')
          ?.textContent
      ).toBe("Building");

      root.send(SetLens.make({ lens: "mine" }));
      root.send(ToggleFilterOpen.make({}));
      yield* TestHost.settle;
      expect(container.querySelector(".skill-filter-drawer")).not.toBeNull();

      root.send(SetAxis.make({ axis: "horizontal" }));
      yield* TestHost.settle;
      expect(
        container.querySelector<HTMLElement>(".skill-graph-view")?.dataset.axis
      ).toBe("horizontal");

      root.send(SetAxis.make({ axis: "vertical" }));
      root.send(SetDesktopView.make({ desktopView: "list" }));
      yield* TestHost.settle;
      expect(
        container.querySelector<HTMLElement>("section.skill-graph-shell")
          ?.dataset.viewMode
      ).toBe("list");

      root.send(SetDesktopView.make({ desktopView: "graph" }));
      root.send(SetSearch.make({ search: "eyeball" }));
      yield* TestHost.settle;

      const eyeballTitles = [
        ...container.querySelectorAll(".skill-ladder-view .skill-card-title"),
      ].map((el) => el.textContent);

      expect(eyeballTitles.length).toBeGreaterThan(0);
      expect(eyeballTitles).toContain("Bench power, metering & E-stop");

      root.send(SetSearch.make({ search: "CNC" }));
      yield* TestHost.settle;

      const cncTitles = [
        ...container.querySelectorAll(".skill-ladder-view .skill-card-title"),
      ].map((el) => el.textContent);

      expect(cncTitles).toContain("Benchtop CNC milling & CAM");

      root.send(ResetFilters.make({}));
      yield* TestHost.settle;
      expect(matchCount()).toBe("28 of 28");

      const motionHeader = container.querySelector<HTMLButtonElement>(
        '.skill-graph-header-btn[data-solo-branch="motion"]'
      );

      motionHeader?.click();
      yield* TestHost.settle;
      expect(motionHeader?.getAttribute("aria-pressed")).toBe("true");
      expect(matchCount()).toBe("5 of 28");
    }).pipe(Effect.provide(TestHost.layer()))
);

const assertKinematicsSideQuests = (inspector: Element) => {
  const sideQuestLinks = [
    ...inspector.querySelectorAll<HTMLAnchorElement>(
      ".skill-insp-sidequests a.skill-sq-link"
    ),
  ];

  expect(sideQuestLinks.map((link) => link.getAttribute("href"))).toEqual([
    "/projects/eyeball/linkages-and-transmission",
    "/projects/parol6/steppers-vs-foc",
  ]);

  for (const link of sideQuestLinks) {
    expect(link.querySelector("svg.hugeicon")?.getAttribute("width")).toBe(
      "14"
    );
    expect(link.querySelector(".skill-opt-pill")?.textContent).toBe("Optional");
  }
};

it.effect(
  "renders all 10 inspector sections and navigates prerequisite and unlock hops",
  () =>
    Effect.gen(function* inspectorFlow() {
      const { container, root } = yield* ssr(SkillTree, {});

      root.send(SelectSkill.make({ id: "kinematics-frames", openSheet: true }));
      yield* TestHost.settle;

      const inspector = yield* Effect.fromOption(
        Option.fromNullishOr(container.querySelector(".skill-insp-content"))
      );

      expect(inspector.querySelector(".skill-insp-meta-row")).not.toBeNull();
      expect(inspector.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "FK/IK, homing & TCP frames"
      );
      expect(
        inspector.querySelector('[data-toggle-done="true"]')?.textContent
      ).toContain("Mark done");
      expect(
        inspector.querySelector('[data-toggle-path="true"]')?.textContent
      ).toContain("Show path");

      const labels = [...inspector.querySelectorAll(".skill-insp-label")].map(
        (el) => el.textContent
      );

      expect(labels).toEqual([
        "Done when",
        "Requires (2)",
        "Used by (2)",
        "You need · Desk / home studio",
        "Builds that teach it",
        "Optional side quests · skippable",
      ]);

      assertKinematicsSideQuests(inspector);

      const behind = inspector.querySelector<HTMLDetailsElement>(
        "details.skill-insp-behind"
      );

      expect(behind).not.toBeNull();
      expect(behind?.hasAttribute("open")).toBe(false);
      expect(behind?.querySelector("summary")?.textContent).toBe(
        "Behind the video & Joel’s shop log"
      );

      const firstReq =
        inspector.querySelector<HTMLButtonElement>(".skill-hop-btn.req");

      expect(firstReq?.textContent).toContain("Reducers, tendons & backlash");
      firstReq?.click();
      yield* TestHost.settle;

      expect(container.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "Reducers, tendons & backlash"
      );

      const backToKinematics = [
        ...container.querySelectorAll<HTMLButtonElement>(
          ".skill-hop-btn.unlock"
        ),
      ].find((btn) => btn.dataset.hopId === "kinematics-frames");

      expect(backToKinematics).toBeDefined();
      backToKinematics?.click();
      yield* TestHost.settle;

      expect(container.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "FK/IK, homing & TCP frames"
      );
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "persists Mark done to localStorage, unlocks Build now count, and re-hydrates on mount",
  () =>
    Effect.gen(function* markDonePersistence() {
      const { container, root } = yield* ssr(SkillTree, {});

      const buildNowCount = () =>
        container.querySelector(".skill-build-now-btn .skill-pill-count")
          ?.textContent;

      expect(buildNowCount()).toBe("5");

      root.send(ToggleDone.make({ id: "bench-power" }));
      yield* TestHost.settle;

      expect(globalThis.localStorage.getItem(DONE_STORAGE_KEY)).toBe(
        '["bench-power"]'
      );
      expect(buildNowCount()).toBe("5");

      root.send(ToggleDone.make({ id: "print-tolerances" }));
      yield* TestHost.settle;

      expect(globalThis.localStorage.getItem(DONE_STORAGE_KEY)).toBe(
        '["bench-power","print-tolerances"]'
      );
      expect(buildNowCount()).toBe("5");
      expect(
        container.querySelector('[data-progress-summary="true"]')?.textContent
      ).toContain("2/28 done");

      const rehydrated = yield* ssr(SkillTree, {});

      yield* TestHost.settle;

      expect(
        rehydrated.container.querySelector('[data-progress-summary="true"]')
          ?.textContent
      ).toContain("2/28 done");
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "switches to ordered L0->target path view with shop-tier dividers and deduplicated side quests",
  () =>
    Effect.gen(function* orderedPathFlow() {
      const { container, root } = yield* ssr(SkillTree, {});

      root.send(
        SelectSkill.make({ id: "dynamic-legged-foc", openSheet: true })
      );
      root.send(TogglePathMode.make({ closeMobileSheet: true }));
      yield* TestHost.settle;

      expect(
        container.querySelector<HTMLElement>("section.skill-graph-shell")
          ?.dataset.viewMode
      ).toBe("path");

      const banner = container.querySelector(".skill-path-banner");

      expect(banner?.textContent).toContain("Ordered Path");
      expect(banner?.textContent).toContain("Custom FOC & dynamic locomotion");
      expect(
        banner?.querySelector('[data-exit-path="true"]')?.textContent
      ).toBe("Exit path");

      const dividers = [
        ...container.querySelectorAll(".skill-space-divider"),
      ].map((el) => el.textContent);

      expect(dividers).toEqual(["Garage bay from here", "Flex shop from here"]);

      const footerLinks = [
        ...container.querySelectorAll<HTMLAnchorElement>(
          ".skill-path-sq-footer a.skill-sq-link"
        ),
      ];

      const hrefs = footerLinks.map((link) => link.getAttribute("href"));

      expect(hrefs.length).toBeGreaterThan(0);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(
        container.querySelector(".skill-path-sq-head")?.textContent
      ).toContain("Optional along this path");

      container
        .querySelector<HTMLButtonElement>('[data-exit-path="true"]')
        ?.click();
      yield* TestHost.settle;

      expect(
        container.querySelector<HTMLElement>("section.skill-graph-shell")
          ?.dataset.viewMode
      ).toBe("graph");
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "previews hovered node edges on desktop without overriding locked selected inspector",
  () =>
    Effect.gen(function* hoverEdgePreview() {
      const { container, root } = yield* ssr(SkillTree, {});

      root.send(SelectSkill.make({ id: "kinematics-frames", openSheet: true }));
      yield* TestHost.settle;

      expect(container.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "FK/IK, homing & TCP frames"
      );

      root.send(HoverSkill.make({ id: Option.some("cnc-aluminum") }));
      yield* TestHost.settle;

      expect(container.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "FK/IK, homing & TCP frames"
      );

      const hoverEdges = container.querySelectorAll(
        'svg.skill-graph-svg path.skill-dag-edge[data-rel="hover"]'
      );

      expect(hoverEdges.length).toBeGreaterThan(0);

      root.send(HoverSkill.make({ id: Option.none() }));
      yield* TestHost.settle;

      expect(
        container.querySelectorAll(
          'svg.skill-graph-svg path.skill-dag-edge[data-rel="hover"]'
        )
      ).toHaveLength(0);
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "focuses search on '/' outside inputs, ignores '/' inside inputs, and clears selection on Escape",
  () =>
    Effect.gen(function* keyboardShortcuts() {
      const { container, document: doc, root } = yield* ssr(SkillTree, {});

      const searchInput = container.querySelector<HTMLInputElement>(
        "#skill-search-input"
      );

      expect(searchInput).not.toBeNull();

      let focusCalls = 0;

      if (searchInput !== null) {
        const nativeFocus = searchInput.focus.bind(searchInput);

        searchInput.focus = (options) => {
          focusCalls += 1;
          nativeFocus(options);
        };
      }

      const slashEvent = new KeyboardEvent("keydown", {
        key: "/",
        cancelable: true,
      });

      doc.dispatchEvent(slashEvent);
      yield* TestHost.settle;

      expect(slashEvent.defaultPrevented).toBe(true);
      expect(focusCalls).toBe(1);

      const inputSlashEvent = new KeyboardEvent("keydown", {
        key: "/",
        bubbles: true,
        cancelable: true,
      });

      searchInput?.dispatchEvent(inputSlashEvent);
      yield* TestHost.settle;

      expect(inputSlashEvent.defaultPrevented).toBe(false);
      expect(focusCalls).toBe(1);

      root.send(SelectSkill.make({ id: "bench-power", openSheet: true }));
      yield* TestHost.settle;
      expect(container.querySelector("h2.skill-insp-title")?.textContent).toBe(
        "Bench power, metering & E-stop"
      );

      doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      yield* TestHost.settle;

      expect(container.querySelector(".skill-insp-empty")).not.toBeNull();
    }).pipe(Effect.provide(TestHost.layer()))
);
