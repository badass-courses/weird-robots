import { ssr } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { expect, it } from "@effect/vitest";
import type { WebMcpTool } from "@rat-stack/capability/to-web-mcp";
import { Deferred, Effect, Schema } from "effect";

import { ReaderNode } from "../../site/src/reader-node.js";
import { blueprintSimWebMcpTools } from "../src/client/blueprint-sim-web-mcp.js";
import { BlueprintsPage } from "../src/client/effect-ui/blueprints-page.js";
import { startWikiWebMcp } from "../src/client/web-mcp.js";
import { readerVariant } from "../src/effect-ui-routes.js";
import { eyeballQuadSim } from "../src/features/blueprints/eyeball-quad.js";
import {
  getMountedBlueprintSim,
  listMountedBlueprintSims,
} from "../src/features/blueprints/live-registry.js";
import { blueprintSimRegistry } from "../src/features/blueprints/registry.js";

const fourBarFixturePage = {
  path: "/projects/eyeball/fixture",
  title: "Eyeball fixture",
  found: "",
  related: [],
  nodes: [
    ReaderNode.BlueprintSim({
      sim: {
        kind: "four-bar",
        fallback: "/eyeball/cardboard-four-bar.svg",
        title: "Four-bar linkage",
        caption: "Static fallback caption",
      },
    }),
  ],
};

const allFourFixturePage = {
  path: "/projects/eyeball/all-four",
  title: "All four blueprints",
  found: "",
  related: [],
  nodes: [
    ReaderNode.BlueprintSim({
      sim: {
        kind: "four-bar",
        fallback: "/eyeball/cardboard-four-bar.svg",
        title: "Four-bar linkage",
      },
    }),
    ReaderNode.BlueprintSim({
      sim: {
        kind: "hand-eye",
        fallback: "/eyeball/cardboard-hand-eye.svg",
        title: "Hand-driven eye",
      },
    }),
    ReaderNode.BlueprintSim({
      sim: {
        kind: "blink-lid",
        fallback: "/eyeball/cardboard-blink-lid.svg",
        title: "Blinking lid",
      },
    }),
    ReaderNode.BlueprintSim({
      sim: {
        kind: "concentric-section",
        fallback: "/eyeball/concentric-section.svg",
        title: "Concentric section",
      },
    }),
  ],
};

const ListOutput = Schema.Struct({
  sims: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      title: Schema.String,
      scenarios: Schema.Array(Schema.String),
      readouts: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          value: Schema.String,
          tone: Schema.String,
        })
      ),
    })
  ),
});

const SetParamsOutput = Schema.Struct({
  kind: Schema.String,
  params: Schema.Record(Schema.String, Schema.Finite),
  readouts: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      value: Schema.String,
      tone: Schema.String,
    })
  ),
  statusBanner: Schema.NullOr(
    Schema.Struct({
      tone: Schema.String,
      text: Schema.String,
    })
  ),
});

const ClearanceOutput = Schema.Struct({
  kind: Schema.String,
  hasFault: Schema.Boolean,
  hasWarning: Schema.Boolean,
  readouts: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      value: Schema.String,
      tone: Schema.String,
    })
  ),
  statusBanner: Schema.NullOr(
    Schema.Struct({
      tone: Schema.String,
      text: Schema.String,
    })
  ),
});

const BreakOutput = Schema.Struct({
  kind: Schema.String,
  scenario: Schema.String,
  params: Schema.Record(Schema.String, Schema.Finite),
  readouts: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      value: Schema.String,
      tone: Schema.String,
    })
  ),
  statusBanner: Schema.NullOr(
    Schema.Struct({
      tone: Schema.String,
      text: Schema.String,
    })
  ),
});

const findTool = (tools: readonly WebMcpTool[], name: string): WebMcpTool => {
  const tool = tools.find((entry) => entry.name === name);

  if (tool === undefined) {
    throw new Error(`Missing WebMCP tool: ${name}`);
  }

  return tool;
};

it("produces well-formed SVG XML for every registered simulator kind", () => {
  const parser = new DOMParser();

  for (const def of Object.values(blueprintSimRegistry)) {
    const frame = def.render(def.defaultParams);

    const parsed = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${def.viewBox}">${frame.svgInner}</svg>`,
      "image/svg+xml"
    );

    expect(parsed.querySelector("parsererror"), def.kind).toBeNull();
    expect(parsed.documentElement.namespaceURI, def.kind).toBe(
      "http://www.w3.org/2000/svg"
    );
    expect(frame.readouts.length, def.kind).toBeGreaterThan(0);
  }
});

it.effect("adopts BlueprintSim without hydration mismatch", () =>
  Effect.gen(function* adoptSim() {
    expect(readerVariant(fourBarFixturePage)).toBe("blueprints");

    const rendered = yield* ssr(BlueprintsPage, fourBarFixturePage);
    yield* TestHost.settle;

    expect(rendered.adopted).toEqual(["/ReaderPage"]);

    const figure = rendered.container.querySelector<HTMLElement>(
      "figure.blueprint-sim"
    );

    const fallback = figure?.querySelector<HTMLImageElement>(
      "img.blueprint-sim-fallback"
    );

    const caption = figure?.querySelector("figcaption");
    const svg = figure?.querySelector("svg.blueprint-sim-canvas");
    const stage = figure?.querySelector<HTMLDivElement>(".blueprint-sim-stage");

    const stageChildClasses = [...(stage?.children ?? [])].map(
      (child) => child.className
    );

    expect(figure?.dataset.kind).toBe("four-bar");
    expect(figure?.dataset.interactive).toBe("true");
    expect(fallback?.getAttribute("src")).toBe(
      "/eyeball/cardboard-four-bar.svg"
    );
    expect(fallback?.getAttribute("alt")).toBe("Four-bar linkage");
    expect(caption?.textContent).toBe("Static fallback caption");
    expect(svg?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(svg?.childElementCount).toBeGreaterThan(0);
    expect(stageChildClasses).toEqual([
      "blueprint-sim-canvas-wrap",
      "blueprint-sim-controls",
      "blueprint-sim-readouts",
      "blueprint-sim-banner",
    ]);
    expect(listMountedBlueprintSims().map((s) => s.kind)).toEqual(["four-bar"]);
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "keeps four-bar paused and spoiler-free on mount when autoPlay is false",
  () =>
    Effect.gen(function* pausedOnMount() {
      const { container } = yield* ssr(BlueprintsPage, fourBarFixturePage);
      yield* TestHost.settle;

      const playToggle = container.querySelector<HTMLButtonElement>(
        'button[data-control="play-toggle"]'
      );

      const resetButton = container.querySelector<HTMLButtonElement>(
        'button[data-control="reset"]'
      );

      const svg = container.querySelector("svg.blueprint-sim-canvas");

      expect(playToggle?.textContent).toBe("Play");
      expect(playToggle?.getAttribute("aria-pressed")).toBe("false");

      const playIcon = playToggle?.querySelector<SVGSVGElement>("svg.hugeicon");

      expect(playIcon?.getAttribute("aria-hidden")).toBe("true");
      expect(playIcon?.getAttribute("width")).toBe("14");
      expect(playIcon?.dataset.icon).toBe("play");
      expect(playIcon?.querySelectorAll("path").length).toBeGreaterThan(0);

      const resetIcon =
        resetButton?.querySelector<SVGSVGElement>("svg.hugeicon");

      expect(resetButton?.textContent).toBe("Reset");
      expect(resetIcon?.getAttribute("aria-hidden")).toBe("true");
      expect(resetIcon?.getAttribute("width")).toBe("14");
      expect(resetIcon?.dataset.icon).toBe("refresh");

      expect(svg?.textContent ?? "").toMatch(/\?° SWEEP/u);
      expect(svg?.textContent ?? "").not.toMatch(/51\.77/u);
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect("updates range, toggle, and reset controls on mounted stage", () =>
  Effect.gen(function* interactSim() {
    const { container } = yield* ssr(BlueprintsPage, fourBarFixturePage);
    yield* TestHost.settle;

    const range = container.querySelector<HTMLInputElement>(
      'input[type="range"][data-control-id="crankDeg"]'
    );

    expect(range).not.toBeNull();

    if (range !== null) {
      range.value = "120";
      range.dispatchEvent(new Event("input", { bubbles: true }));
    }

    expect(
      container.querySelector('[data-readout-id="crankDeg"] dd')?.textContent
    ).toBe("120.0°");

    const crankLenRange = container.querySelector<HTMLInputElement>(
      'input[type="range"][data-control-id="crankMm"]'
    );

    expect(crankLenRange).not.toBeNull();

    if (crankLenRange !== null) {
      crankLenRange.value = "65";
      crankLenRange.dispatchEvent(new Event("input", { bubbles: true }));
    }

    const banner = container.querySelector<HTMLElement>(
      ".blueprint-sim-banner"
    );

    expect(banner?.dataset.tone).toBe("warn");

    const lockupAction = container.querySelector<HTMLButtonElement>(
      'button[data-action-id="trigger_deliberate_break"]'
    );

    lockupAction?.click();
    expect(banner?.dataset.tone).toBe("fault");

    const resetButton = container.querySelector<HTMLButtonElement>(
      'button[data-control="reset"]'
    );

    resetButton?.click();

    expect(
      container.querySelector('[data-readout-id="crankDeg"] dd')?.textContent
    ).toBe("45.0°");
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "exposes list_blueprint_sims, set_sim_params, inspect_clearance, and trigger_deliberate_break over live mounted controllers",
  () =>
    Effect.gen(function* webMcpTools() {
      const { container } = yield* ssr(BlueprintsPage, allFourFixturePage);
      yield* TestHost.settle;

      const tools = blueprintSimWebMcpTools();

      expect(tools.map((tool) => tool.name)).toEqual([
        "list_blueprint_sims",
        "set_sim_params",
        "inspect_clearance",
        "trigger_deliberate_break",
      ]);

      const listTool = findTool(tools, "list_blueprint_sims");
      const setParamsTool = findTool(tools, "set_sim_params");
      const inspectTool = findTool(tools, "inspect_clearance");
      const breakTool = findTool(tools, "trigger_deliberate_break");

      const listedRaw = yield* Effect.promise(() => listTool.execute({}));
      const listed = yield* Schema.decodeUnknownEffect(ListOutput)(listedRaw);

      expect(listed.sims.map((sim) => sim.kind)).toEqual([
        "four-bar",
        "hand-eye",
        "blink-lid",
        "concentric-section",
      ]);

      const setRaw = yield* Effect.promise(() =>
        setParamsTool.execute({
          kind: "blink-lid",
          params: { blinkDeg: 45, pivotOffsetMm: 0 },
        })
      );

      const setResult =
        yield* Schema.decodeUnknownEffect(SetParamsOutput)(setRaw);

      expect(setResult.params.blinkDeg).toBe(45);
      expect(setResult.statusBanner?.tone).toBe("ok");

      const clearRaw = yield* Effect.promise(() =>
        inspectTool.execute({ kind: "blink-lid" })
      );

      const clearResult =
        yield* Schema.decodeUnknownEffect(ClearanceOutput)(clearRaw);

      expect(clearResult.hasFault).toBe(false);
      expect(clearResult.hasWarning).toBe(false);

      const fbBreakRaw = yield* Effect.promise(() =>
        breakTool.execute({
          kind: "four-bar",
          scenario: "crank_65mm_lockup",
        })
      );

      const fbBreak =
        yield* Schema.decodeUnknownEffect(BreakOutput)(fbBreakRaw);

      expect(fbBreak.params.crankMm).toBe(65);
      expect(fbBreak.statusBanner?.tone).toBe("fault");

      const heBreakRaw = yield* Effect.promise(() =>
        breakTool.execute({
          kind: "hand-eye",
          scenario: "short_tiller_bind",
        })
      );

      const heBreak =
        yield* Schema.decodeUnknownEffect(BreakOutput)(heBreakRaw);

      expect(heBreak.params.tillerMm).toBe(22);
      expect(heBreak.statusBanner?.tone).toBe("fault");

      const blBreakRaw = yield* Effect.promise(() =>
        breakTool.execute({
          kind: "blink-lid",
          scenario: "pivot_offset_5mm",
        })
      );

      const blBreak =
        yield* Schema.decodeUnknownEffect(BreakOutput)(blBreakRaw);

      expect(blBreak.params.pivotOffsetMm).toBe(-5);
      expect(blBreak.params.blinkDeg).toBe(65);
      expect(blBreak.readouts.find((r) => r.id === "minGap")?.value).toBe(
        "-2.00 mm"
      );

      const inspectFaultRaw = yield* Effect.promise(() =>
        inspectTool.execute({ kind: "blink-lid" })
      );

      const inspectFault =
        yield* Schema.decodeUnknownEffect(ClearanceOutput)(inspectFaultRaw);

      expect(inspectFault.hasFault).toBe(true);

      const stareRaw = yield* Effect.promise(() =>
        breakTool.execute({
          kind: "concentric-section",
          scenario: "mannequin_stare",
        })
      );

      const stare = yield* Schema.decodeUnknownEffect(BreakOutput)(stareRaw);

      expect(stare.params.coupling).toBe(0);
      expect(stare.statusBanner?.tone).toBe("warn");

      const scaleRaw = yield* Effect.promise(() =>
        breakTool.execute({
          kind: "concentric-section",
          scenario: "scale_24mm_collapse",
        })
      );

      const scale = yield* Schema.decodeUnknownEffect(BreakOutput)(scaleRaw);

      expect(scale.params.eyeOdMm).toBe(24);
      expect(scale.readouts.find((r) => r.id === "scleraWall")?.value).toMatch(
        /0\.9 mm/u
      );

      const invalidScenario = yield* Effect.result(
        Effect.tryPromise(() =>
          breakTool.execute({
            kind: "four-bar",
            scenario: "pivot_offset_5mm",
          })
        )
      );

      expect(invalidScenario._tag).toBe("Failure");
      expect(container.querySelectorAll("figure.blueprint-sim")).toHaveLength(
        4
      );
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "registers blueprint WebMCP tools through startWikiWebMcp and unregisters them on pagehide",
  () =>
    Effect.gen(function* webMcpLifecycle() {
      const { container } = yield* ssr(BlueprintsPage, fourBarFixturePage);
      yield* TestHost.settle;
      document.body.append(container);

      const registered = new Map<string, WebMcpTool>();
      const unregistered: string[] = [];
      const registrationDone = yield* Deferred.make<boolean>();

      const originalModelContext = Object.getOwnPropertyDescriptor(
        document,
        "modelContext"
      );

      Object.defineProperty(document, "modelContext", {
        configurable: true,
        value: {
          registerTool: (tool: WebMcpTool) => {
            registered.set(tool.name, tool);

            if (tool.name === "trigger_deliberate_break") {
              queueMicrotask(() => {
                Deferred.doneUnsafe(registrationDone, Effect.succeed(true));
              });
            }
          },
          unregisterTool: (name: string) => {
            unregistered.push(name);
            registered.delete(name);
          },
        },
      });

      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          container.remove();

          if (originalModelContext === undefined) {
            Reflect.deleteProperty(document, "modelContext");
          } else {
            Object.defineProperty(
              document,
              "modelContext",
              originalModelContext
            );
          }
        })
      );

      startWikiWebMcp();
      yield* Deferred.await(registrationDone);

      expect(registered.has("list_blueprint_sims")).toBe(true);
      expect(registered.has("set_sim_params")).toBe(true);
      expect(registered.has("inspect_clearance")).toBe(true);
      expect(registered.has("trigger_deliberate_break")).toBe(true);

      window.dispatchEvent(new Event("pagehide"));

      expect(unregistered).toContain("list_blueprint_sims");
      expect(unregistered).toContain("set_sim_params");
      expect(unregistered).toContain("inspect_clearance");
      expect(unregistered).toContain("trigger_deliberate_break");
    }).pipe(Effect.provide(TestHost.layer()))
);

const eyeballQuadFixturePage = {
  path: "/projects/eyeball",
  title: "Animatronic eyeball",
  found: "",
  related: [],
  nodes: [
    ReaderNode.BlueprintSim({
      sim: {
        kind: "eyeball-quad",
        fallback: "/eyeball/eyeball-quad.svg",
        title: "Four-panel engineering view",
        caption: "Four-view kinematic rig",
      },
    }),
  ],
};

const makePointerEvent = (
  type: string,
  init: {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly clientX: number;
    readonly clientY: number;
    readonly button?: number;
  }
): Event => {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: init.clientX,
    clientY: init.clientY,
    button: init.button ?? 0,
  });

  Object.defineProperty(event, "pointerId", { value: init.pointerId });
  Object.defineProperty(event, "pointerType", { value: init.pointerType });

  return event;
};

it.effect(
  "mounts eyeball-quad with 4 panels, FIG 00 header, and compact quad bar with HugeIcons + accent Blink",
  () =>
    Effect.gen(function* mountQuadBar() {
      const { container } = yield* ssr(BlueprintsPage, eyeballQuadFixturePage);
      yield* TestHost.settle;

      const figure = container.querySelector<HTMLElement>(
        "figure.blueprint-sim"
      );

      const shell = container.querySelector(".blueprint-sim-quad-shell");
      const header = container.querySelector(".blueprint-sim-quad-header");
      const quadBar = container.querySelector(".blueprint-sim-quad-bar");

      const panels = [
        ...container.querySelectorAll<SVGSVGElement>("svg.blueprint-sim-panel"),
      ];

      expect(figure?.dataset.layout).toBe("quad");
      expect(shell).not.toBeNull();
      expect(quadBar).not.toBeNull();
      expect(header?.textContent).toContain("FIG 00");
      expect(header?.textContent).toContain(
        "ANIMATRONIC EYE · 4-SERVO KINEMATIC RIG"
      );
      expect(panels).toHaveLength(4);
      expect(panels.map((p) => p.dataset.panelId)).toEqual([
        "top",
        "rear",
        "right",
        "iso",
      ]);
      expect(panels.map((p) => p.dataset.touchDrag)).toEqual([
        "false",
        "false",
        "false",
        "true",
      ]);
      expect(
        container.querySelector('button[data-control="reset"]')
      ).toBeNull();

      expect(eyeballQuadSim.hideReadouts).toBe(true);
      expect(quadBar?.querySelector(".blueprint-sim-readouts")).toBeNull();
      expect(container.querySelectorAll(".blueprint-sim-readout")).toHaveLength(
        0
      );

      const quadButtons = [
        ...(quadBar?.querySelectorAll<HTMLButtonElement>("button") ?? []),
      ].map((el) => el.textContent);

      expect(quadButtons).toEqual(["Pause", "Blink"]);

      const renderedFrame = eyeballQuadSim.render(eyeballQuadSim.defaultParams);

      expect(renderedFrame.readouts.map((r) => r.label)).toEqual([
        "Yaw",
        "Pitch",
        "Up Lid",
        "Blink",
      ]);

      const mountedReadouts =
        getMountedBlueprintSim("eyeball-quad")?.getFrame().readouts ?? [];

      expect(mountedReadouts.map((r) => r.label)).toEqual([
        "Yaw",
        "Pitch",
        "Up Lid",
        "Blink",
      ]);
    }).pipe(Effect.provide(TestHost.layer()))
);

const expectButtonIcon = (
  button: HTMLButtonElement | null | undefined,
  iconName: string
): string | null => {
  expect(button).not.toBeNull();
  const icon = button?.querySelector<SVGSVGElement>("svg.hugeicon");

  expect(icon).not.toBeNull();
  expect(icon?.getAttribute("aria-hidden")).toBe("true");
  expect(icon?.getAttribute("width")).toBe("14");
  expect(icon?.dataset.icon).toBe(iconName);
  expect(icon?.querySelectorAll("path").length).toBeGreaterThan(0);

  return icon?.querySelector("path")?.getAttribute("d") ?? null;
};

it.effect(
  "renders 14px HugeIcons in eyeball-quad actions, swaps Pause/Play icon on toggle, and marks Blink accent",
  () =>
    Effect.gen(function* mountQuadIcons() {
      const { container } = yield* ssr(BlueprintsPage, eyeballQuadFixturePage);
      yield* TestHost.settle;

      const quadBar = container.querySelector(".blueprint-sim-quad-bar");

      const playToggle = quadBar?.querySelector<HTMLButtonElement>(
        'button[data-control="play-toggle"]'
      );

      const blinkButton = quadBar?.querySelector<HTMLButtonElement>(
        'button[data-action-id="triggerBlink"]'
      );

      expect(playToggle?.textContent).toBe("Pause");
      expect(blinkButton?.textContent).toBe("Blink");
      expect(blinkButton?.classList.contains("blueprint-sim-btn-accent")).toBe(
        true
      );
      expect(blinkButton?.dataset.accent).toBe("true");

      const pausePathD = expectButtonIcon(playToggle, "pause");
      expectButtonIcon(blinkButton, "eye");

      playToggle?.click();

      expect(playToggle?.textContent).toBe("Play");
      expect(expectButtonIcon(playToggle, "play")).not.toBe(pausePathD);

      playToggle?.click();

      expect(playToggle?.textContent).toBe("Pause");
      expectButtonIcon(playToggle, "pause");
    }).pipe(Effect.provide(TestHost.layer()))
);

it.effect(
  "steers eyeball-quad over ISO pointer hover, touch drag, and tap-to-blink",
  () =>
    Effect.gen(function* mountQuadPointer() {
      const { container } = yield* ssr(BlueprintsPage, eyeballQuadFixturePage);
      yield* TestHost.settle;

      const panels = [
        ...container.querySelectorAll<SVGSVGElement>("svg.blueprint-sim-panel"),
      ];

      const playToggle = container.querySelector<HTMLButtonElement>(
        'button[data-control="play-toggle"]'
      );

      const isoPanel = panels.at(3);

      expect(isoPanel).toBeDefined();

      if (isoPanel !== undefined) {
        Object.defineProperty(isoPanel, "getBoundingClientRect", {
          configurable: true,
          value: () => ({
            left: 0,
            top: 0,
            width: 432,
            height: 304,
            right: 432,
            bottom: 304,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          }),
        });

        isoPanel.dispatchEvent(
          makePointerEvent("pointermove", {
            pointerId: 1,
            pointerType: "mouse",
            clientX: 360,
            clientY: 60,
          })
        );

        const afterHover = getMountedBlueprintSim("eyeball-quad")?.getParams();

        expect(afterHover?.yawDeg ?? 0).toBeGreaterThan(20);
        expect(afterHover?.pitchDeg ?? 0).toBeGreaterThan(10);

        isoPanel.dispatchEvent(
          makePointerEvent("pointerdown", {
            pointerId: 2,
            pointerType: "touch",
            clientX: 216,
            clientY: 152,
          })
        );
        isoPanel.dispatchEvent(
          makePointerEvent("pointermove", {
            pointerId: 2,
            pointerType: "touch",
            clientX: 80,
            clientY: 240,
          })
        );
        isoPanel.dispatchEvent(
          makePointerEvent("pointerup", {
            pointerId: 2,
            pointerType: "touch",
            clientX: 80,
            clientY: 240,
          })
        );

        const afterDrag = getMountedBlueprintSim("eyeball-quad")?.getParams();

        expect(afterDrag?.yawDeg ?? 0).toBeLessThan(-20);
        expect(afterDrag?.pitchDeg ?? 0).toBeLessThan(-10);
        expect(playToggle?.textContent).toBe("Pause");

        isoPanel.dispatchEvent(
          makePointerEvent("pointerdown", {
            pointerId: 3,
            pointerType: "touch",
            clientX: 216,
            clientY: 152,
          })
        );
        isoPanel.dispatchEvent(
          makePointerEvent("pointerup", {
            pointerId: 3,
            pointerType: "touch",
            clientX: 218,
            clientY: 153,
          })
        );

        const afterTap = getMountedBlueprintSim("eyeball-quad")?.getParams();

        expect(afterTap?.blinkActive).toBe(1);
      }
    }).pipe(Effect.provide(TestHost.layer()))
);
