import { Mount } from "@effect/ui";
import { Html } from "@effect/ui/html";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CompassIcon,
  FilterHorizontalIcon,
  Route02Icon,
  Search01Icon,
  Tick02Icon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { Effect, Match, Option, Queue, Stream } from "effect";

import { layoutSkillTreeOrthogonal } from "../../../site/src/skill-tree.js";
import type {
  OrthogonalSkillEdge,
  OrthogonalSkillLayout,
  SkillNodeValue,
} from "../../../site/src/skill-tree.js";
import { skillIcon } from "./hugeicon.js";
import {
  branchMetaOf,
  compactBadgeLabel,
  decodeDoneIds,
  DONE_STORAGE_KEY,
  edgeRelationRank,
  hasActiveFilters,
  hasSecondaryFilterDot,
  inCumulativeSpace,
  parseSkillTreeQuery,
  selectBuildNowCount,
  selectEdgeFocus,
  selectOrderedPath,
  selectProgressSummary,
  selectSkillBadge,
  selectSpaceCounts,
  selectVisibleSkillIds,
  skillGraphIndex,
  skillTree,
  SkillTreeMessages,
  spaceIcons,
  statusLabels,
} from "./skill-tree-model.js";
import type {
  EdgeFocusResult,
  EdgeRelation,
  OrderedPathDivider,
  OrderedPathStep,
  OrderedSkillPath,
  SkillBadgeState,
  SkillSpaceFilterValue,
  SkillTreeMessage,
  SkillTreeState,
} from "./skill-tree-model.js";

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

export const SkillSearchInputRef = Html.ref("SkillSearchInput", "input");

export const SkillOrderedPathRef = Html.ref("SkillOrderedPath", "div");

const verticalLayout = layoutSkillTreeOrthogonal(skillTree, "vertical");

const horizontalLayout = layoutSkillTreeOrthogonal(skillTree, "horizontal");

const spaceCounts = selectSpaceCounts(skillTree);

const startSkills: readonly SkillNodeValue[] = skillTree.skills.filter(
  (skill) => skill.requires.length === 0
);

const narrowViewportPx = 768;

const formatPct = (value: number): string => `${value.toFixed(4)}%`;

const isEditableNode = (
  ownerDoc: Document,
  target: EventTarget | null
): boolean => {
  const ElementCtor = ownerDoc.defaultView?.Element ?? globalThis.Element;

  const HtmlElementCtor =
    ownerDoc.defaultView?.HTMLElement ?? globalThis.HTMLElement;

  if (
    target === null ||
    ElementCtor === undefined ||
    !(target instanceof ElementCtor)
  ) {
    return false;
  }

  const tag = target.tagName.toUpperCase();

  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }

  if (
    HtmlElementCtor !== undefined &&
    target instanceof HtmlElementCtor &&
    target.isContentEditable
  ) {
    return true;
  }

  return (
    target.closest('[contenteditable=""], [contenteditable="true"]') !== null
  );
};

const readStoredDoneIds = (ownerDoc: Document): readonly string[] => {
  try {
    const storage =
      ownerDoc.defaultView?.localStorage ?? globalThis.localStorage;

    return decodeDoneIds(
      storage?.getItem(DONE_STORAGE_KEY) ?? null,
      skillGraphIndex
    );
  } catch {
    return [];
  }
};

const readWindowSearch = (win: Window | undefined): string => {
  try {
    return win?.location?.search ?? "";
  } catch {
    return "";
  }
};

const MountSkillTreeClient = Mount.makeStream(
  "MountSkillTreeClient",
  { args: {} },
  (section: HTMLElement) =>
    Stream.callback<SkillTreeMessage>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const ownerDoc = section.ownerDocument;
          const win = ownerDoc.defaultView ?? globalThis.window;
          const abortController = new AbortController();
          const { signal } = abortController;

          const doneIds = readStoredDoneIds(ownerDoc);

          if (doneIds.length > 0) {
            Queue.offerUnsafe(queue, HydrateDone.make({ doneIds }));
          }

          const isNarrow = (): boolean =>
            (win?.innerWidth ?? 1280) < narrowViewportPx;

          const hydrateFromUrl = (fromPopstate: boolean) => {
            const params = parseSkillTreeQuery(
              readWindowSearch(win),
              skillGraphIndex
            );

            if (fromPopstate) {
              Queue.offerUnsafe(queue, ResetFilters.make({}));

              if (params.skill === undefined) {
                Queue.offerUnsafe(queue, ClearSelection.make({}));
              }

              Queue.offerUnsafe(
                queue,
                SetAxis.make({ axis: params.axis ?? "vertical" })
              );
            }

            if (Object.keys(params).length > 0) {
              Queue.offerUnsafe(queue, HydrateUrl.make({ params }));

              if (params.path === true && isNarrow()) {
                Queue.offerUnsafe(
                  queue,
                  SetSheetDetent.make({ detent: "closed" })
                );
              }
            }
          };

          hydrateFromUrl(false);

          const syncChromeHeight = () => {
            const chrome = section.querySelector<HTMLElement>(".skill-chrome");

            if (chrome !== null) {
              const height = Math.ceil(chrome.getBoundingClientRect().height);

              if (height > 0) {
                section.style.setProperty("--skill-chrome-h", `${height}px`);
              }
            }
          };

          syncChromeHeight();

          let resizeObserver: ResizeObserver | undefined;
          const chromeEl = section.querySelector<HTMLElement>(".skill-chrome");

          const ResizeObserverCtor =
            win?.ResizeObserver ?? globalThis.ResizeObserver;

          if (chromeEl !== null && ResizeObserverCtor !== undefined) {
            resizeObserver = new ResizeObserverCtor(syncChromeHeight);
            resizeObserver.observe(chromeEl);
          }

          win?.addEventListener("resize", syncChromeHeight, { signal });
          win?.addEventListener(
            "popstate",
            () => {
              hydrateFromUrl(true);
            },
            { signal }
          );

          ownerDoc.addEventListener(
            "keydown",
            (event) => {
              if (event.isComposing) {
                return;
              }

              if (
                event.key === "/" &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey
              ) {
                if (
                  isEditableNode(ownerDoc, event.target) ||
                  isEditableNode(ownerDoc, ownerDoc.activeElement)
                ) {
                  return;
                }

                event.preventDefault();
                section
                  .querySelector<HTMLInputElement>("#skill-search-input")
                  ?.focus();

                return;
              }

              if (event.key === "Escape") {
                const detent = section.dataset.sheetDetent;
                const hasSelection = section.dataset.hasSelection === "true";

                if (isNarrow() && detent === "expanded") {
                  Queue.offerUnsafe(
                    queue,
                    SetSheetDetent.make({ detent: "peek" })
                  );
                } else if (hasSelection) {
                  Queue.offerUnsafe(queue, ClearSelection.make({}));
                }
              }
            },
            { signal }
          );

          return () => {
            abortController.abort();
            resizeObserver?.disconnect();
          };
        }),
        (cleanup) => Effect.sync(cleanup)
      )
    )
);

const statusGlyph = <Message>(
  kind: SkillBadgeState["kind"],
  h: Html.H<Message>
) =>
  Match.value(kind).pipe(
    Match.whenOr("done", "mastered", () =>
      h
        .el("svg")
        .attrs({
          class: "skill-glyph",
          viewBox: "0 0 14 14",
          "aria-hidden": "true",
        })
        .children(
          h.el("circle").attrs({
            cx: "7",
            cy: "7",
            r: "6",
            fill: "var(--skill-verified)",
          }),
          h.el("path").attrs({
            d: "M4.2 7.2 6.1 9.1 9.9 5.1",
            fill: "none",
            stroke: "var(--page)",
            "stroke-width": "1.7",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          })
        )
    ),
    Match.when("building", () =>
      h
        .el("svg")
        .attrs({
          class: "skill-glyph",
          viewBox: "0 0 14 14",
          "aria-hidden": "true",
        })
        .children(
          h.el("circle").attrs({
            cx: "7",
            cy: "7",
            r: "5.5",
            fill: "none",
            stroke: "var(--skill-building)",
            "stroke-width": "1.5",
          }),
          h.el("path").attrs({
            d: "M7 1.5 A5.5 5.5 0 0 0 7 12.5 Z",
            fill: "var(--skill-building)",
          })
        )
    ),
    Match.whenOr("ready", "open", "start", () =>
      h
        .el("svg")
        .attrs({
          class: "skill-glyph",
          viewBox: "0 0 14 14",
          "aria-hidden": "true",
        })
        .children(
          h.el("circle").attrs({
            cx: "7",
            cy: "7",
            r: "5.2",
            fill: "none",
            stroke: "var(--skill-ready)",
            "stroke-width": "1.8",
          })
        )
    ),
    Match.whenOr("locked", "planned", () =>
      h
        .el("svg")
        .attrs({
          class: "skill-glyph",
          viewBox: "0 0 14 14",
          "aria-hidden": "true",
        })
        .children(
          h.el("circle").attrs({
            cx: "7",
            cy: "7",
            r: "5.2",
            fill: "none",
            stroke: "var(--skill-planned)",
            "stroke-width": "1.4",
          }),
          h.el("circle").attrs({
            cx: "7",
            cy: "7",
            r: "1.4",
            fill: "var(--skill-planned)",
          })
        )
    ),
    Match.exhaustive
  );

const spaceEscalationStamp = <Message>(
  space: SkillNodeValue["space"],
  h: Html.H<Message>
) =>
  Match.value(space).pipe(
    Match.when("desk", () => null),
    Match.when("garage", () =>
      h.span
        .attrs({
          class: "skill-space-stamp gar",
          title: "Needs Garage bay",
        })
        .children("GAR")
    ),
    Match.when("flex", () =>
      h.span
        .attrs({
          class: "skill-space-stamp flex",
          title: "Needs Flex shop",
        })
        .children("FLEX")
    ),
    Match.exhaustive
  );

const sideQuestCountBadge = <Message>(
  count: number,
  compact: boolean,
  h: Html.H<Message>
) => {
  if (count <= 0) {
    return null;
  }

  const label =
    count === 1 ? "1 optional side quest" : `${count} optional side quests`;

  return h.span
    .attrs({
      class: "skill-node-sq",
      title: label,
      "aria-label": label,
    })
    .children(skillIcon(CompassIcon, compact ? 11 : 12, h), String(count));
};

const skillCardInner = <Message>(
  skill: SkillNodeValue,
  state: SkillTreeState,
  compactForGraph: boolean,
  h: Html.H<Message>
) => {
  const badge = selectSkillBadge(skill, state, skillGraphIndex);
  const label = compactForGraph ? compactBadgeLabel(badge.label) : badge.label;
  const branchMeta = branchMetaOf(skill.branch);
  const sideQuestCount = skill.sideQuests?.length ?? 0;

  return [
    h.div.class("skill-card-top").children(
      h.span
        .attrs({
          class: "skill-card-state",
          "data-tone": badge.tone,
        })
        .children(statusGlyph(badge.kind, h), h.span(label)),
      h.span
        .class("skill-card-right-tags")
        .children(
          compactForGraph
            ? null
            : h.span.class("skill-card-rel-tag prereq").children("Req"),
          compactForGraph
            ? null
            : h.span.class("skill-card-rel-tag unlock").children("Next"),
          sideQuestCountBadge(sideQuestCount, compactForGraph, h),
          spaceEscalationStamp(skill.space, h),
          compactForGraph
            ? null
            : h.span
                .class("skill-card-branch-code")
                .children(skillIcon(branchMeta.icon, 14, h), branchMeta.code)
        )
    ),
    h.div.class("skill-card-title").children(skill.title),
  ];
};

const edgeMarkerEnd = (relation: EdgeRelation): Option.Option<string> =>
  Match.value(relation).pipe(
    Match.whenOr("prereq", "hover", () => Option.some("url(#skill-arr-ink)")),
    Match.when("unlock", () => Option.some("url(#skill-arr-pink)")),
    Match.whenOr("default", "dim", () => Option.none()),
    Match.exhaustive
  );

const orderedPathFooter = <Message>(
  path: OrderedSkillPath,
  h: Html.H<Message>
) => {
  if (path.sideQuests.length === 0) {
    return null;
  }

  const countText =
    path.sideQuests.length === 1
      ? "1 side quest"
      : `${path.sideQuests.length} side quests`;

  return h.div.class("skill-path-sq-footer").children(
    h.div
      .class("skill-path-sq-head")
      .children(
        skillIcon(CompassIcon, 14, h),
        `Optional along this path · ${countText} (skippable)`
      ),
    h.div.class("skill-sq-chip-list").children(
      ...path.sideQuests.map((quest) =>
        h.a
          .key(`path-sq-${quest.href}`)
          .attrs({ class: "skill-sq-link", href: quest.href })
          .children(
            skillIcon(CompassIcon, 14, h),
            h.span(quest.label),
            h.span.class("skill-opt-pill").children("Optional")
          )
      )
    )
  );
};

interface OrderedPathGroup {
  readonly key: string;
  readonly level: number;
  readonly levelLabel: string;
  readonly showLevelHead: boolean;
  readonly dividerBefore: Option.Option<OrderedPathDivider>;
  readonly steps: readonly OrderedPathStep[];
}

const groupOrderedPathSteps = (
  steps: readonly OrderedPathStep[]
): readonly OrderedPathGroup[] => {
  const groups: OrderedPathGroup[] = [];
  const seenLevels = new Set<number>();

  let current: {
    readonly key: string;
    readonly level: number;
    readonly levelLabel: string;
    readonly showLevelHead: boolean;
    readonly dividerBefore: Option.Option<OrderedPathDivider>;
    readonly steps: OrderedPathStep[];
  } | null = null;

  for (const step of steps) {
    const startsDivider = Option.isSome(step.dividerBefore);
    const levelChanged = current === null || current.level !== step.skill.level;

    if (current === null || levelChanged || startsDivider) {
      const showLevelHead = !seenLevels.has(step.skill.level);
      seenLevels.add(step.skill.level);

      const levelLabel =
        skillGraphIndex.levelByNum.get(step.skill.level)?.label ?? "";

      current = {
        key: `path-group-${step.skill.level}-${step.skill.id}`,
        level: step.skill.level,
        levelLabel,
        showLevelHead,
        dividerBefore: step.dividerBefore,
        steps: [step],
      };

      groups.push(current);
    } else {
      current.steps.push(step);
    }
  }

  return groups;
};

const renderOrderedPathView = <Message>(
  path: OrderedSkillPath,
  state: SkillTreeState,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const groups = groupOrderedPathSteps(path.steps);

  return h.div.class("skill-ordered-path").children(
    ...groups.flatMap((group) => {
      const dividerNode = Option.match(group.dividerBefore, {
        onNone: () => null,
        onSome: (divider) =>
          h.div
            .key(`divider-${divider.space}-${group.key}`)
            .attrs({
              class: "skill-space-divider",
              "data-space-divider": divider.space,
            })
            .children(
              skillIcon(spaceIcons[divider.space], 14, h),
              divider.label
            ),
      });

      const sectionNode = h.div
        .key(group.key)
        .class("skill-level-section")
        .children(
          group.showLevelHead
            ? h.div
                .class("skill-level-head")
                .children(
                  h.div
                    .class("skill-level-head-main")
                    .children(
                      h.span
                        .class("skill-level-code")
                        .children(`L${group.level}`),
                      h.span
                        .class("skill-level-title")
                        .children(group.levelLabel)
                    )
                )
            : null,
          h.div.class("skill-ladder-list").children(
            ...group.steps.map((step) => {
              const rel = step.isTarget ? "selected" : "prereq";

              return h.button
                .key(`path-step-${step.skill.id}`)
                .attrs({
                  type: "button",
                  class: "skill-card",
                  "data-skill-id": step.skill.id,
                  "data-branch": step.skill.branch,
                  "data-space": step.skill.space,
                  "data-rel": rel,
                  "data-filtered": "in",
                  "aria-current": step.isTarget ? "true" : undefined,
                  "aria-pressed": step.isTarget ? "true" : "false",
                })
                .on(
                  "click",
                  wrap(
                    SelectSkill.make({
                      id: step.skill.id,
                      openSheet: true,
                    })
                  )
                )
                .children(...skillCardInner(step.skill, state, false, h));
            })
          )
        );

      return dividerNode === null ? [sectionNode] : [dividerNode, sectionNode];
    }),
    orderedPathFooter(path, h)
  );
};

const renderLadderView = <Message>(
  state: SkillTreeState,
  visibleIds: ReadonlySet<string>,
  focus: EdgeFocusResult,
  orderedPath: Option.Option<OrderedSkillPath>,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  if (state.pathMode && Option.isSome(orderedPath)) {
    return h.div
      .class("skill-ladder-view")
      .attr("aria-label", "Ordered skill path")
      .children(renderOrderedPathView(orderedPath.value, state, wrap, h));
  }

  const visibleSkills = skillTree.skills.filter(
    (skill) =>
      visibleIds.has(skill.id) || Option.contains(state.selected, skill.id)
  );

  if (visibleSkills.length === 0) {
    return h.div
      .class("skill-ladder-view")
      .attr("aria-label", "Skill ladder")
      .children(
        h.div.class("skill-empty-state").children(
          h.p("No skills match these filters."),
          h.button
            .attrs({ type: "button", class: "skill-btn-primary" })
            .on("click", wrap(ResetFilters.make({})))
            .children("Reset filters")
        )
      );
  }

  const sections = skillTree.levels.flatMap((levelInfo) => {
    const items = visibleSkills.filter(
      (skill) => skill.level === levelInfo.level
    );

    if (items.length === 0) {
      return [];
    }

    return [
      h.div
        .key(`ladder-level-${levelInfo.level}`)
        .class("skill-level-section")
        .children(
          h.div
            .class("skill-level-head")
            .children(
              h.div
                .class("skill-level-head-main")
                .children(
                  h.span
                    .class("skill-level-code")
                    .children(
                      `L${levelInfo.level} · ${levelInfo.label.toUpperCase()}`
                    ),
                  h.span.class("skill-level-title").children(levelInfo.hint)
                ),
              h.span.class("skill-level-count").children(String(items.length))
            ),
          h.div.class("skill-ladder-list").children(
            ...items.map((skill) => {
              const rel = focus.nodeRelation(skill.id);
              const isSelected = Option.contains(state.selected, skill.id);
              const filteredOut = !visibleIds.has(skill.id);

              return h.button
                .key(`ladder-card-${skill.id}`)
                .attrs({
                  type: "button",
                  class: "skill-card",
                  "data-skill-id": skill.id,
                  "data-branch": skill.branch,
                  "data-space": skill.space,
                  "data-rel": rel,
                  "data-filtered": filteredOut ? "out" : "in",
                  "aria-current": isSelected ? "true" : undefined,
                  "aria-pressed": isSelected ? "true" : "false",
                })
                .on(
                  "click",
                  wrap(SelectSkill.make({ id: skill.id, openSheet: true }))
                )
                .children(...skillCardInner(skill, state, false, h));
            })
          )
        ),
    ];
  });

  return h.div
    .class("skill-ladder-view")
    .attr("aria-label", "Skill ladder")
    .children(...sections);
};

const renderGraphHeaders = <Message>(
  layout: OrthogonalSkillLayout,
  state: SkillTreeState,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  if (layout.axis === "vertical") {
    const colButtons = layout.colHeaders.map((header) => {
      const meta = branchMetaOf(header.id);
      const branch = skillGraphIndex.branchById.get(header.id);
      const pressed = state.branch === header.id;

      return h.button
        .key(`col-branch-${header.id}`)
        .attrs({
          type: "button",
          class: "skill-graph-header-btn",
          "data-solo-branch": header.id,
          "aria-pressed": pressed ? "true" : "false",
          title: `Click to solo ${branch?.label ?? header.label}`,
        })
        .style({
          left: formatPct(header.leftPct),
          top: "0",
          width: formatPct(header.widthPct),
          height: formatPct(header.heightPct),
        })
        .on("click", wrap(ToggleBranch.make({ branch: header.id })))
        .children(
          skillIcon(meta.icon, 16, h),
          h.div
            .class("skill-graph-header-text")
            .children(
              h.span.class("skill-graph-header-code").children(meta.code),
              h.span.class("skill-graph-header-sub").children(meta.short)
            )
        );
    });

    const rowLabels = layout.rowHeaders.map((header) =>
      h.div
        .key(`row-level-${header.id}`)
        .class("skill-graph-row-label")
        .style({
          left: "0",
          top: formatPct(header.topPct),
          width: formatPct(header.widthPct),
          height: formatPct(header.heightPct),
        })
        .children(
          h.span(header.code),
          h.span.class("skill-graph-row-sub").children(header.label)
        )
    );

    return [...colButtons, ...rowLabels];
  }

  const colLevels = layout.colHeaders.map((header) =>
    h.div
      .key(`col-level-${header.id}`)
      .class("skill-graph-header-cell skill-graph-col-level")
      .style({
        left: formatPct(header.leftPct),
        top: "0",
        width: formatPct(header.widthPct),
        height: formatPct(header.heightPct),
      })
      .children(h.span(`${header.code} · ${header.label.toUpperCase()}`))
  );

  const rowButtons = layout.rowHeaders.map((header) => {
    const meta = branchMetaOf(header.id);
    const branch = skillGraphIndex.branchById.get(header.id);
    const pressed = state.branch === header.id;

    return h.button
      .key(`row-branch-${header.id}`)
      .attrs({
        type: "button",
        class: "skill-graph-row-btn",
        "data-solo-branch": header.id,
        "aria-pressed": pressed ? "true" : "false",
        title: `Click to solo ${branch?.label ?? header.label}`,
      })
      .style({
        left: "0",
        top: formatPct(header.topPct),
        width: formatPct(header.widthPct),
        height: formatPct(header.heightPct),
      })
      .on("click", wrap(ToggleBranch.make({ branch: header.id })))
      .children(
        skillIcon(meta.icon, 16, h),
        h.div
          .class("skill-graph-header-text")
          .children(
            h.span.class("skill-graph-header-code").children(meta.code),
            h.span.class("skill-graph-header-sub").children(meta.short)
          )
      );
  });

  return [...colLevels, ...rowButtons];
};

const renderGraphEdges = <Message>(
  layout: OrthogonalSkillLayout,
  focus: EdgeFocusResult,
  h: Html.H<Message>
) => {
  const rankedEdges: readonly {
    readonly edge: OrthogonalSkillEdge;
    readonly rel: EdgeRelation;
    readonly rank: number;
  }[] = layout.edges
    .map((edge) => {
      const rel = focus.edgeRelation(edge.from, edge.to);

      return { edge, rel, rank: edgeRelationRank(rel) };
    })
    .toSorted((left, right) => left.rank - right.rank);

  return h
    .el("svg")
    .attrs({
      class: "skill-graph-svg",
      width: "100%",
      height: "100%",
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    })
    .children(
      h.el("defs").children(
        h
          .el("marker")
          .attrs({
            id: "skill-arr-ink",
            viewBox: "0 0 8 8",
            refX: "7",
            refY: "4",
            markerWidth: "6",
            markerHeight: "6",
            orient: "auto",
          })
          .children(
            h.el("path").attrs({ d: "M0,1 L7,4 L0,7 Z", fill: "var(--ink)" })
          ),
        h
          .el("marker")
          .attrs({
            id: "skill-arr-pink",
            viewBox: "0 0 8 8",
            refX: "7",
            refY: "4",
            markerWidth: "6",
            markerHeight: "6",
            orient: "auto",
          })
          .children(
            h
              .el("path")
              .attrs({ d: "M0,1 L7,4 L0,7 Z", fill: "var(--accent-text)" })
          )
      ),
      ...rankedEdges.map(({ edge, rel }) =>
        h
          .el("path")
          .key(edge.id)
          .attrs({
            class: "skill-dag-edge",
            "data-from": edge.from,
            "data-to": edge.to,
            "data-rel": rel,
            d: edge.d,
            "vector-effect": "non-scaling-stroke",
            "marker-end": Option.getOrUndefined(edgeMarkerEnd(rel)),
          })
      )
    );
};

const renderDesktopGraph = <Message>(
  state: SkillTreeState,
  visibleIds: ReadonlySet<string>,
  focus: EdgeFocusResult,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const layout = state.axis === "vertical" ? verticalLayout : horizontalLayout;
  const cornerWidthPct = layout.rowHeaders[0]?.widthPct ?? 0;
  const cornerHeightPct = layout.colHeaders[0]?.heightPct ?? 0;

  const bands = layout.rowHeaders.map((header, index) =>
    h.div
      .key(`band-${header.id}`)
      .class("skill-graph-band", index % 2 === 1 && "alt")
      .style({
        top: formatPct(header.topPct),
        height: formatPct(header.heightPct),
      })
  );

  const cornerCell = h.div
    .class("skill-graph-header-cell skill-graph-corner")
    .style({
      left: "0",
      top: "0",
      width: formatPct(cornerWidthPct),
      height: formatPct(cornerHeightPct),
    })
    .children(layout.axis === "vertical" ? "L \\ BR" : "BRANCH \\ LVL");

  const nodes = layout.nodes.map((box) => {
    const { skill } = box;
    const rel = focus.nodeRelation(skill.id);
    const isSelected = Option.contains(state.selected, skill.id);
    const filteredOut = !visibleIds.has(skill.id) && !isSelected;

    return h.button
      .key(`graph-node-${skill.id}`)
      .attrs({
        type: "button",
        class: "skill-card skill-graph-node",
        "data-skill-id": skill.id,
        "data-branch": skill.branch,
        "data-space": skill.space,
        "data-rel": rel,
        "data-filtered": filteredOut ? "out" : "in",
        "aria-current": isSelected ? "true" : undefined,
        "aria-pressed": isSelected ? "true" : "false",
      })
      .style({
        left: formatPct(box.leftPct),
        top: formatPct(box.topPct),
        width: formatPct(box.widthPct),
        height: formatPct(box.heightPct),
      })
      .on("click", wrap(SelectSkill.make({ id: skill.id, openSheet: true })))
      .on("mouseenter", wrap(HoverSkill.make({ id: Option.some(skill.id) })))
      .on("mouseleave", wrap(HoverSkill.make({ id: Option.none() })))
      .children(...skillCardInner(skill, state, true, h));
  });

  return h.div
    .class("skill-graph-view")
    .attrs({
      "data-axis": layout.axis,
      role: "region",
      "aria-label": "Orthogonal skill blueprint graph",
    })
    .children(
      h.div.class("skill-graph-frame").children(
        h.div
          .class("skill-graph-board")
          .style({
            width: "100%",
            minWidth: "860px",
            aspectRatio: `${layout.width} / ${layout.height}`,
          })
          .children(
            ...bands,
            cornerCell,
            ...renderGraphHeaders(layout, state, wrap, h),
            renderGraphEdges(layout, focus, h),
            ...nodes
          ),
        h.div
          .class("skill-graph-footer")
          .children(
            h.span(
              "Click any branch header to solo · Hover previews edges · Click locks inspector"
            ),
            h.span(
              `${layout.edges.length} gutter-routed edges · 0 box crossings · GAR / FLEX = shop tier`
            )
          )
      )
    );
};

const renderInspectorEmpty = <Message>(
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) =>
  h.div.class("skill-insp-empty").children(
    h.h3("Inspector · No skill selected"),
    h.p(
      "Pick any skill on the map to see its ",
      h.strong("Done when"),
      " proof, prerequisites, what it unlocks, builds that teach it, and optional side quests — or try ",
      h.strong("Build now"),
      " or search ",
      h.code("eyeball"),
      ", ",
      h.code("arm"),
      ", or ",
      h.code("CNC"),
      "."
    ),
    h.p
      .class("skill-insp-empty-sub")
      .children(
        "New here? Start with one of the 4 zero-prerequisite L0 skills:"
      ),
    h.ul.class("skill-insp-empty-list").children(
      ...startSkills.map((skill) =>
        h.li.key(`start-${skill.id}`).children(
          h.button
            .attrs({
              type: "button",
              "data-hop-id": skill.id,
            })
            .on(
              "click",
              wrap(SelectSkill.make({ id: skill.id, openSheet: true }))
            )
            .children(h.span(skill.title), skillIcon(ArrowRight01Icon, 14, h))
        )
      )
    )
  );

const renderInspectorHops = <Message>(
  skill: SkillNodeValue,
  state: SkillTreeState,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const reqs = skill.requires.flatMap((id) => {
    const dep = skillGraphIndex.byId.get(id);

    return dep === undefined ? [] : [dep];
  });

  const unlocks = (skillGraphIndex.childrenOf.get(skill.id) ?? []).flatMap(
    (id) => {
      const next = skillGraphIndex.byId.get(id);

      return next === undefined ? [] : [next];
    }
  );

  return [
    h.div.class("skill-insp-block").children(
      h.div
        .class("skill-insp-label")
        .children(skillIcon(ArrowUp01Icon, 14, h), `Requires (${reqs.length})`),
      reqs.length === 0
        ? h.p
            .class("skill-hop-empty")
            .children("No prerequisites — you can start right here.")
        : h.div.class("skill-hop-list").children(
            ...reqs.map((req) => {
              const reqBadge = selectSkillBadge(req, state, skillGraphIndex);
              const reqSpace = skillGraphIndex.spaceById.get(req.space);
              const reqOutside = !inCumulativeSpace(req.space, state.space);

              return h.button
                .key(`req-${req.id}`)
                .attrs({
                  type: "button",
                  class: "skill-hop-btn req",
                  "data-hop-id": req.id,
                })
                .on(
                  "click",
                  wrap(SelectSkill.make({ id: req.id, openSheet: true }))
                )
                .children(
                  h.span
                    .class("skill-hop-btn-main")
                    .children(statusGlyph(reqBadge.kind, h), h.span(req.title)),
                  h.span
                    .class("skill-hop-btn-meta")
                    .children(
                      `L${req.level}${reqOutside ? ` · ${reqSpace?.shortLabel ?? req.space}` : ""}`
                    )
                );
            })
          )
    ),
    h.div.class("skill-insp-block").children(
      h.div
        .class("skill-insp-label")
        .children(
          skillIcon(ArrowDown01Icon, 14, h),
          `Used by (${unlocks.length})`
        ),
      unlocks.length === 0
        ? h.p
            .class("skill-hop-empty")
            .children("Capstone skill — no listed dependents.")
        : h.div.class("skill-hop-list").children(
            ...unlocks.map((next) => {
              const nextBadge = selectSkillBadge(next, state, skillGraphIndex);
              const nextSpace = skillGraphIndex.spaceById.get(next.space);

              const spaceSuffix =
                next.space === "desk"
                  ? ""
                  : ` · ${nextSpace?.shortLabel ?? next.space}`;

              return h.button
                .key(`unlock-${next.id}`)
                .attrs({
                  type: "button",
                  class: "skill-hop-btn unlock",
                  "data-hop-id": next.id,
                })
                .on(
                  "click",
                  wrap(SelectSkill.make({ id: next.id, openSheet: true }))
                )
                .children(
                  h.span
                    .class("skill-hop-btn-main")
                    .children(
                      statusGlyph(nextBadge.kind, h),
                      h.span(next.title)
                    ),
                  h.span
                    .class("skill-hop-btn-meta")
                    .children(`L${next.level}${spaceSuffix}`)
                );
            })
          )
    ),
  ];
};

const renderInspectorLinksAndLog = <Message>(
  skill: SkillNodeValue,
  h: Html.H<Message>
) => {
  const sideQuests = skill.sideQuests ?? [];

  return [
    skill.projects.length > 0
      ? h.div
          .class("skill-insp-block")
          .children(
            h.div
              .class("skill-insp-label")
              .children(skillIcon(Wrench01Icon, 14, h), "Builds that teach it"),
            h.div
              .class("skill-build-list")
              .children(
                ...skill.projects.map((project) =>
                  h.a
                    .key(`build-${project.href}-${project.label}`)
                    .attrs({ class: "skill-build-link", href: project.href })
                    .children(`${project.label} ↗`)
                )
              )
          )
      : null,
    sideQuests.length > 0
      ? h.div.class("skill-insp-block skill-insp-sidequests-wrap").children(
          h.div.class("skill-insp-sidequests").children(
            h.div
              .class("skill-insp-label")
              .children(
                skillIcon(CompassIcon, 14, h),
                "Optional side quests · skippable"
              ),
            h.div.class("skill-sq-chip-list").children(
              ...sideQuests.map((quest) =>
                h.a
                  .key(`sq-${quest.href}`)
                  .attrs({ class: "skill-sq-link", href: quest.href })
                  .children(
                    skillIcon(CompassIcon, 14, h),
                    h.span(quest.label),
                    h.span.class("skill-opt-pill").children("Optional")
                  )
              )
            )
          )
        )
      : null,
    h.details.class("skill-insp-behind").children(
      h.summary("Behind the video & Joel’s shop log"),
      h.p
        .class("skill-insp-prose skill-insp-behind-line")
        .children(h.strong("Joel’s log: "), statusLabels[skill.status]),
      h.p
        .class("skill-insp-prose skill-insp-behind-line")
        .children(skill.story),
      skill.patterns.length > 0
        ? h.div.class("skill-insp-patterns").children(
            h.span.class("skill-insp-subnote").children("Patterns: "),
            ...skill.patterns.map((pattern) =>
              h.a
                .key(`pat-${pattern.slug}`)
                .attrs({
                  class: "skill-pattern-inline-link",
                  href: pattern.href,
                })
                .children(pattern.label)
            )
          )
        : null
    ),
  ];
};

const renderInspectorBody = <Message>(
  state: SkillTreeState,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const selectedId = Option.getOrNull(state.selected);

  const skill =
    selectedId === null ? undefined : skillGraphIndex.byId.get(selectedId);

  if (skill === undefined) {
    return renderInspectorEmpty(wrap, h);
  }

  const branchMeta = branchMetaOf(skill.branch);
  const branch = skillGraphIndex.branchById.get(skill.branch);
  const space = skillGraphIndex.spaceById.get(skill.space);
  const badge = selectSkillBadge(skill, state, skillGraphIndex);
  const isDone = state.doneIds.includes(skill.id);
  const ancestorCount = skillGraphIndex.ancestorsOf.get(skill.id)?.size ?? 0;
  const outsideSpace = !inCumulativeSpace(skill.space, state.space);
  const totalPathSteps = ancestorCount + 1;

  return h.div
    .class("skill-insp-content")
    .attr("data-inspected-skill", skill.id)
    .children(
      h.div.class("skill-insp-meta-row").children(
        h.div.class("skill-insp-badges").children(
          h.span
            .attrs({
              class: "skill-card-state",
              "data-tone": badge.tone,
            })
            .children(statusGlyph(badge.kind, h), badge.label),
          h.span("·"),
          h.span(`L${skill.level} ${branchMeta.code}`),
          h.span("·"),
          h.span
            .class("skill-insp-space-inline")
            .children(
              skillIcon(spaceIcons[skill.space], 14, h),
              `${space?.shortLabel ?? skill.space}${outsideSpace ? " (outside filter)" : ""}`
            )
        ),
        h.button
          .attrs({
            type: "button",
            class: "skill-icon-btn skill-insp-clear-btn",
            "aria-label": "Clear selection",
          })
          .on("click", wrap(ClearSelection.make({})))
          .children("Clear")
      ),
      h.h2
        .attrs({
          class: "skill-insp-title",
          tabindex: "-1",
        })
        .children(skill.title),
      h.div.class("skill-insp-actions").children(
        h.button
          .attrs({
            type: "button",
            class: "skill-btn-done",
            "data-toggle-done": "true",
            "aria-pressed": isDone ? "true" : "false",
          })
          .on("click", wrap(ToggleDone.make({ id: skill.id })))
          .children(
            skillIcon(isDone ? CheckmarkCircle02Icon : Tick02Icon, 14, h),
            isDone ? "Marked done" : "Mark done"
          ),
        ancestorCount > 0
          ? h.button
              .attrs({
                type: "button",
                class: "skill-btn-primary",
                "data-toggle-path": "true",
                "aria-pressed": state.pathMode ? "true" : "false",
              })
              .on(
                "click",
                wrap(TogglePathMode.make({ closeMobileSheet: true }))
              )
              .children(
                skillIcon(Route02Icon, 14, h),
                state.pathMode
                  ? `Showing path (${totalPathSteps})`
                  : `Show path (${totalPathSteps} steps)`
              )
          : null
      ),
      h.div
        .class("skill-insp-block")
        .children(
          h.div
            .class("skill-insp-label")
            .children(skillIcon(CheckmarkCircle02Icon, 14, h), "Done when"),
          h.p.class("skill-insp-prose").children(skill.proof)
        ),
      ...renderInspectorHops(skill, state, wrap, h),
      h.div
        .class("skill-insp-block")
        .children(
          h.div
            .class("skill-insp-label")
            .children(
              skillIcon(spaceIcons[skill.space], 14, h),
              `You need · ${space?.label ?? skill.space}`
            ),
          h.p.class("skill-insp-prose").children(skill.equipment),
          h.p
            .class("skill-insp-subnote")
            .children(
              `${space?.footprint ?? ""} · ${branch?.label ?? skill.branch}`
            )
        ),
      ...renderInspectorLinksAndLog(skill, h)
    );
};

const spaceOptions: readonly {
  readonly id: SkillSpaceFilterValue;
  readonly label: string;
}[] = [
  { id: "all", label: `All (${spaceCounts.all})` },
  { id: "desk", label: `Desk (${spaceCounts.desk})` },
  { id: "garage", label: `+Garage (${spaceCounts.garage})` },
  { id: "flex", label: `+Flex (${spaceCounts.flex})` },
];

const renderFilterDrawer = <Message>(
  state: SkillTreeState,
  activeFilters: boolean,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  if (!state.filterOpen) {
    return null;
  }

  return h.div.class("skill-filter-drawer").children(
    h.div
      .attrs({
        class: "skill-filter-group",
        role: "group",
        "aria-label": "Filter by branch",
      })
      .children(
        h.span.class("skill-filter-group-label").children("Branch"),
        h.button
          .attrs({
            type: "button",
            class: "skill-chip",
            "data-branch": "all",
            "aria-pressed": state.branch === "all" ? "true" : "false",
          })
          .on("click", wrap(SetBranch.make({ branch: "all" })))
          .children("All"),
        ...skillTree.branches.map((branch) => {
          const meta = branchMetaOf(branch.id);

          return h.button
            .key(`drawer-branch-${branch.id}`)
            .attrs({
              type: "button",
              class: "skill-chip",
              "data-branch": branch.id,
              "aria-pressed": state.branch === branch.id ? "true" : "false",
            })
            .on("click", wrap(SetBranch.make({ branch: branch.id })))
            .children(
              skillIcon(meta.icon, 14, h),
              `${meta.code} · ${meta.short}`
            );
        })
      ),
    h.div.class("skill-filter-group skill-drawer-desktop-only").children(
      h.span.class("skill-filter-group-label").children("Axis"),
      h.div
        .attrs({
          class: "skill-seg",
          role: "group",
          "aria-label": "Desktop graph axis",
        })
        .children(
          h.button
            .attrs({
              type: "button",
              "data-axis": "vertical",
              "aria-pressed": state.axis === "vertical" ? "true" : "false",
            })
            .on("click", wrap(SetAxis.make({ axis: "vertical" })))
            .children("L0↓L4"),
          h.button
            .attrs({
              type: "button",
              "data-axis": "horizontal",
              "aria-pressed": state.axis === "horizontal" ? "true" : "false",
            })
            .on("click", wrap(SetAxis.make({ axis: "horizontal" })))
            .children("L0→L4")
        )
    ),
    h.div.class("skill-filter-group skill-drawer-desktop-only").children(
      h.span.class("skill-filter-group-label").children("Layout"),
      h.div
        .attrs({
          class: "skill-seg",
          role: "group",
          "aria-label": "Desktop layout mode",
        })
        .children(
          h.button
            .attrs({
              type: "button",
              "data-desktop-view": "graph",
              "aria-pressed": state.desktopView === "graph" ? "true" : "false",
            })
            .on("click", wrap(SetDesktopView.make({ desktopView: "graph" })))
            .children("Blueprint"),
          h.button
            .attrs({
              type: "button",
              "data-desktop-view": "list",
              "aria-pressed": state.desktopView === "list" ? "true" : "false",
            })
            .on("click", wrap(SetDesktopView.make({ desktopView: "list" })))
            .children("List")
        )
    ),
    activeFilters
      ? h.button
          .attrs({
            type: "button",
            class: "skill-reset-link skill-drawer-reset",
          })
          .on("click", wrap(ResetFilters.make({})))
          .children("Reset filters")
      : null
  );
};

const renderChrome = <Message>(
  state: SkillTreeState,
  matchCountText: string,
  activeFilters: boolean,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const buildNowCount = selectBuildNowCount(state, skillTree);
  const progressSummary = selectProgressSummary(state, skillTree);

  const showFilterDot =
    hasSecondaryFilterDot(state) || state.axis !== "vertical";

  return h.div.class("skill-chrome").children(
    h.div.class("skill-masthead").children(
      h.div.class("skill-masthead-left").children(
        h.span
          .class("skill-masthead-title")
          .children(`Skills · ${skillTree.skills.length}`),
        h.span
          .attrs({
            class: "skill-masthead-sub",
            "data-progress-summary": "true",
          })
          .children(progressSummary)
      ),
      h.div.class("skill-masthead-right").children(
        h.div
          .attrs({
            class: "skill-seg",
            role: "group",
            "aria-label": "Status lens",
          })
          .children(
            h.button
              .attrs({
                type: "button",
                "data-lens": "mine",
                "aria-pressed": state.lens === "mine" ? "true" : "false",
              })
              .on("click", wrap(SetLens.make({ lens: "mine" })))
              .children("My Path"),
            h.button
              .attrs({
                type: "button",
                "data-lens": "joel",
                "aria-pressed": state.lens === "joel" ? "true" : "false",
              })
              .on("click", wrap(SetLens.make({ lens: "joel" })))
              .children("Joel’s Log")
          )
      )
    ),
    h.div.class("skill-controls").children(
      h.div
        .attrs({
          class: "skill-seg skill-space-seg",
          role: "group",
          "aria-label": "Space filter (cumulative ladder)",
        })
        .children(
          ...spaceOptions.map(({ id, label }) =>
            h.button
              .key(`space-${id}`)
              .attrs({
                type: "button",
                "data-space": id,
                "aria-pressed": state.space === id ? "true" : "false",
              })
              .on("click", wrap(SetSpace.make({ space: id })))
              .children(label)
          )
        ),
      h.button
        .attrs({
          type: "button",
          class: "skill-build-now-btn",
          "data-build-now": "true",
          "aria-pressed": state.buildNow ? "true" : "false",
        })
        .on("click", wrap(ToggleBuildNow.make({})))
        .children(
          h.span("Build now"),
          h.span
            .class("skill-pill-count skill-mono")
            .children(String(buildNowCount))
        ),
      h.div.class("skill-search-wrap").children(
        skillIcon(Search01Icon, 14, h),
        h.input
          .ref(SkillSearchInputRef)
          .id("skill-search-input")
          .class("skill-search-input")
          .attrs({
            type: "search",
            placeholder: "Search skills, builds, gear...",
            "aria-label": "Search skills, builds, or gear",
          })
          .value(state.search)
          .on("input", ({ value }) => wrap(SetSearch.make({ search: value }))),
        state.search.length > 0
          ? h.button
              .attrs({
                type: "button",
                class: "skill-search-clear",
                "aria-label": "Clear search",
              })
              .on("click", wrap(SetSearch.make({ search: "" })))
              .children(skillIcon(Cancel01Icon, 13, h))
          : h.kbd
              .attrs({
                class: "skill-search-kbd",
                "aria-hidden": "true",
              })
              .children("/")
      ),
      h.button
        .attrs({
          type: "button",
          class: "skill-icon-btn skill-filter-more-btn",
          "data-filter-toggle": "true",
          "aria-expanded": state.filterOpen ? "true" : "false",
          title: "Filter by branch, axis, or layout",
        })
        .on("click", wrap(ToggleFilterOpen.make({})))
        .children(
          skillIcon(FilterHorizontalIcon, 14, h),
          h.span.class("skill-btn-label").children("Filters"),
          showFilterDot
            ? h.span
                .attrs({
                  class: "skill-filter-dot",
                  "aria-hidden": "true",
                })
                .children()
            : null
        ),
      h.div.class("skill-controls-meta").children(
        h.span
          .attrs({
            class: "skill-match-count",
            "aria-live": "polite",
          })
          .children(matchCountText),
        activeFilters
          ? h.button
              .attrs({
                type: "button",
                class: "skill-reset-link",
                "data-reset-filters": "true",
              })
              .on("click", wrap(ResetFilters.make({})))
              .children("Reset")
          : null
      )
    ),
    renderFilterDrawer(state, activeFilters, wrap, h)
  );
};

const renderInspectorShell = <Message>(
  state: SkillTreeState,
  isSheetOpen: boolean,
  isSheetPeek: boolean,
  isSheetExpanded: boolean,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => [
  h.div
    .class("skill-inspector-backdrop", isSheetExpanded && "show")
    .on("click", wrap(SetSheetDetent.make({ detent: "peek" }))),
  h.aside
    .class(
      "skill-inspector-shell",
      isSheetOpen && "open",
      isSheetPeek && "peek",
      isSheetExpanded && "expanded"
    )
    .attr("aria-label", "Skill inspector")
    .children(
      h.div.class("skill-sheet-grab-bar").children(
        h.button
          .attrs({
            type: "button",
            class: "skill-sheet-handle-btn",
            "aria-label": "Expand or collapse skill details",
          })
          .on(
            "click",
            wrap(
              SetSheetDetent.make({
                detent: state.sheetDetent === "peek" ? "expanded" : "peek",
              })
            )
          )
          .children(
            h.span.class("skill-sheet-pill"),
            h.span
              .class("skill-sheet-detent-hint")
              .children(
                state.sheetDetent === "peek"
                  ? "Tap for equipment, builds & side quests"
                  : "Tap to collapse to peek"
              )
          ),
        h.button
          .attrs({
            type: "button",
            class: "skill-icon-btn",
            "aria-label": "Close skill details",
          })
          .on("click", wrap(ClearSelection.make({})))
          .children(skillIcon(Cancel01Icon, 15, h))
      ),
      h.div
        .class("skill-inspector-body")
        .children(renderInspectorBody(state, wrap, h))
    ),
];

export const skillTreeEffectUi = <Message>(
  state: SkillTreeState,
  wrap: (message: SkillTreeMessage) => Message,
  h: Html.H<Message>
) => {
  const visibleIds = selectVisibleSkillIds(state, skillTree, skillGraphIndex);
  const focus = selectEdgeFocus(state, skillGraphIndex);
  const orderedPath = selectOrderedPath(state, skillTree, skillGraphIndex);
  const activeFilters = hasActiveFilters(state);
  const hasSelection = Option.isSome(state.selected);
  const isSheetOpen = hasSelection && state.sheetDetent !== "closed";
  const isSheetExpanded = isSheetOpen && state.sheetDetent === "expanded";
  const isSheetPeek = isSheetOpen && state.sheetDetent === "peek";

  const viewMode =
    state.pathMode && Option.isSome(orderedPath) ? "path" : state.desktopView;

  const matchCountText = `${visibleIds.size} of ${skillTree.skills.length}`;

  return h.section
    .attrs({
      class: "skill-graph-shell",
      "data-skill-graph": "true",
      "data-view-mode": viewMode,
      "data-sheet-detent": state.sheetDetent,
      "data-has-selection": hasSelection ? "true" : "false",
      "aria-label": "Interactive skill tree",
    })
    .onMount(MountSkillTreeClient().pipe(Mount.map(wrap)))
    .children(
      renderChrome(state, matchCountText, activeFilters, wrap, h),
      h.div.class("skill-workspace").children(
        h.div.class("skill-stage", isSheetPeek && "sheet-peek-open").children(
          h.div.class("skill-framing-bar").children(
            h.p
              .class("skill-framing-copy")
              .children(
                h.strong("26 robotics skills from desk to micro-factory."),
                " Start at L0, mark what you know, or tap any goal to trace its full path."
              ),
            h.div.class("skill-mobile-count-bar").children(
              h.span(matchCountText),
              activeFilters
                ? h.button
                    .attrs({
                      type: "button",
                      class: "skill-reset-link",
                    })
                    .on("click", wrap(ResetFilters.make({})))
                    .children("Reset")
                : null
            ),
            h.div
              .attrs({
                class: "skill-legend-inline",
                "aria-hidden": "true",
              })
              .children(
                h.span
                  .class("skill-legend-item")
                  .children(h.span.class("skill-legend-line req"), "Requires"),
                h.span
                  .class("skill-legend-item")
                  .children(
                    h.span.class("skill-legend-line unlock"),
                    "Used by"
                  ),
                h.span
                  .class("skill-legend-item")
                  .children(
                    h.span.class("skill-legend-line sq"),
                    "Optional side quest"
                  )
              )
          ),
          state.pathMode && Option.isSome(orderedPath)
            ? h.div
                .ref(SkillOrderedPathRef)
                .class("skill-path-banner")
                .children(
                  h.div
                    .class("skill-path-banner-text")
                    .children(
                      h.span
                        .class("skill-mono")
                        .children(
                          `Ordered Path · ${orderedPath.value.totalSteps} steps from L0 (${orderedPath.value.unmetPrereqCount} prereqs left)`
                        ),
                      h.strong(orderedPath.value.target.title)
                    ),
                  h.button
                    .attrs({
                      type: "button",
                      class: "skill-icon-btn",
                      "data-exit-path": "true",
                    })
                    .on("click", wrap(TogglePathMode.make({})))
                    .children("Exit path")
                )
            : null,
          renderLadderView(state, visibleIds, focus, orderedPath, wrap, h),
          renderDesktopGraph(state, visibleIds, focus, wrap, h)
        ),
        ...renderInspectorShell(
          state,
          isSheetOpen,
          isSheetPeek,
          isSheetExpanded,
          wrap,
          h
        )
      )
    );
};
