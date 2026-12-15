import { Command, Component, Renderer } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Match, Option, Schema } from "effect";

import {
  SkillOrderedPathRef,
  skillTreeEffectUi,
} from "../../features/skill-tree-effect-ui.js";
import {
  DONE_STORAGE_KEY,
  encodeDoneIds,
  initialSkillTreeState,
  reduceSkillTree,
  serializeSkillTreeQuery,
  skillGraphIndex,
  SkillTreeMessages,
  SkillTreeModel,
} from "../../features/skill-tree-model.js";
import type {
  SkillTreeMessage,
  SkillTreeState,
} from "../../features/skill-tree-model.js";

const PersistDoneCommand = Command.make(
  "SkillTree.PersistDone",
  { args: { doneIds: Schema.Array(Schema.String) } },
  ({ doneIds }) =>
    Effect.try(() => {
      globalThis.localStorage?.setItem(
        DONE_STORAGE_KEY,
        encodeDoneIds(doneIds)
      );
    }).pipe(Effect.ignore, Effect.as(Component.noop))
);

const SyncUrlCommand = Command.make(
  "SkillTree.SyncUrl",
  { args: { query: Schema.String } },
  ({ query }) =>
    Effect.try(() => {
      const win = globalThis.window;

      if (win === undefined) {
        return;
      }

      const { hash, pathname, search } = win.location;

      const nextUrl =
        query.length > 0 ? `${pathname}${query}${hash}` : `${pathname}${hash}`;

      const currentUrl = `${pathname}${search}${hash}`;

      if (nextUrl !== currentUrl) {
        win.history.replaceState(null, "", nextUrl);
      }
    }).pipe(Effect.ignore, Effect.as(Component.noop))
);

const ScrollOrderedPathCommand = Command.make(
  "SkillTree.ScrollOrderedPath",
  { args: {} },
  () =>
    Renderer.Refs.use((refs) => refs.lookup(SkillOrderedPathRef)).pipe(
      Effect.tap((found) =>
        Effect.try(() => {
          if (Option.isNone(found)) {
            return;
          }

          const element = found.value;
          const win = element.ownerDocument.defaultView ?? globalThis.window;

          if ((win?.innerWidth ?? 1280) >= 768) {
            return;
          }

          element.scrollIntoView?.({
            behavior: "smooth",
            block: "start",
          });
        }).pipe(Effect.ignore)
      ),
      Effect.as(Component.noop)
    )
);

const isToggleDone = (message: SkillTreeMessage): boolean =>
  Match.value(message).pipe(
    Match.tag("ToggleDone", () => true),
    Match.orElse(() => false)
  );

const shouldSyncUrl = (message: SkillTreeMessage): boolean =>
  Match.value(message).pipe(
    Match.tags({
      HydrateDone: () => false,
      HydrateUrl: () => false,
      HoverSkill: () => false,
    }),
    Match.orElse(() => true)
  );

const shouldScrollOrderedPath = (
  prev: SkillTreeState,
  next: SkillTreeState,
  message: SkillTreeMessage
): boolean =>
  !prev.pathMode &&
  next.pathMode &&
  Match.value(message).pipe(
    Match.tag(
      "TogglePathMode",
      ({ closeMobileSheet }) => closeMobileSheet === true
    ),
    Match.orElse(() => false)
  );

export const SkillTree = Html.component({
  name: "SkillTree",
  model: SkillTreeModel,
  message: SkillTreeMessages,
}).make({
  init: () => initialSkillTreeState,
  update: ($, message) => {
    const prev = $.model;
    const next = reduceSkillTree(prev, message, skillGraphIndex);
    const commands: Command.Command<SkillTreeMessage | Component.Noop>[] = [];

    if (isToggleDone(message) && next.doneIds !== prev.doneIds) {
      commands.push(PersistDoneCommand.make({ doneIds: next.doneIds }));
    }

    if (shouldSyncUrl(message)) {
      const prevQuery = serializeSkillTreeQuery(prev);
      const nextQuery = serializeSkillTreeQuery(next);

      if (nextQuery !== prevQuery) {
        commands.push(SyncUrlCommand.make({ query: nextQuery }));
      }
    }

    if (shouldScrollOrderedPath(prev, next, message)) {
      commands.push(ScrollOrderedPathCommand.make({}));
    }

    return commands.length === 0 ? next : $.set(next).run(...commands);
  },
  view: (h, state) => skillTreeEffectUi(state, (message) => message, h),
});
