import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import {
  Alert02Icon,
  EyeIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { Effect, Schema } from "effect";

import { BlueprintSimKind } from "../../../site/src/reader-node.js";
import type { BlueprintSimSpec } from "../../../site/src/reader-node.js";
import { registerBlueprintSimController } from "./blueprints/live-registry.js";
import { getBlueprintSim } from "./blueprints/registry.js";
import type {
  BlueprintControl,
  BlueprintFrame,
  BlueprintPanel,
  BlueprintSimDefinition,
} from "./blueprints/types.js";
import { createHugeIconSvg } from "./hugeicon.js";
import type { HugeIconData } from "./hugeicon.js";
import type { PlayerMessage } from "./video-player-effect-ui.js";

const svgNs = "http://www.w3.org/2000/svg";

const buttonIconSize = 14;

const maxDtSeconds = 0.05;

const setButtonContent = (
  ownerDoc: Document,
  button: HTMLButtonElement,
  icon: HugeIconData,
  iconName: string,
  label: string
) => {
  const labelEl = ownerDoc.createElement("span");
  labelEl.className = "blueprint-sim-btn-label";
  labelEl.textContent = label;
  button.replaceChildren(
    createHugeIconSvg(ownerDoc, icon, buttonIconSize, iconName),
    labelEl
  );
};

interface StageState {
  params: Readonly<Record<string, number>>;
}

interface ControlContext {
  readonly actionsRow: HTMLDivElement;
  readonly controlsEl: HTMLDivElement;
  readonly def: BlueprintSimDefinition;
  readonly ownerDoc: Document;
  readonly pauseLoop: () => void;
  readonly renderFrame: () => void;
  readonly signal: AbortSignal;
  readonly state: StageState;
  readonly syncControls: (() => void)[];
}

const parseViewBox = (
  viewBox: string
): readonly [number, number, number, number] => {
  const parts = viewBox
    .trim()
    .split(/[\s,]+/u)
    .map(Number);

  const [x, y, width, height] = parts;

  if (
    x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    Number.isNaN(x) ||
    Number.isNaN(y) ||
    Number.isNaN(width) ||
    Number.isNaN(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return [0, 0, 640, 360];
  }

  return [x, y, width, height];
};

const stepDecimals = (step: number) => {
  const text = String(step);
  const dot = text.indexOf(".");

  return dot === -1 ? 0 : text.length - dot - 1;
};

const formatRangeValue = (value: number, step: number, unit?: string) => {
  const decimals = stepDecimals(step);

  const formatted =
    decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);

  return unit === undefined ? formatted : `${formatted}${unit}`;
};

const rectSvgPoint = (
  svg: SVGSVGElement,
  viewBox: readonly [number, number, number, number],
  event: PointerEvent
) => {
  const rect = svg.getBoundingClientRect();

  if (rect.width > 0 && rect.height > 0) {
    const [vbX, vbY, vbW, vbH] = viewBox;

    return {
      x: vbX + ((event.clientX - rect.left) / rect.width) * vbW,
      y: vbY + ((event.clientY - rect.top) / rect.height) * vbH,
    };
  }

  return { x: viewBox[0], y: viewBox[1] };
};

const svgPointFromEvent = (
  svg: SVGSVGElement,
  viewBox: readonly [number, number, number, number],
  event: PointerEvent
) => {
  try {
    const ctm = svg.getScreenCTM();

    if (ctm !== null) {
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const mapped = point.matrixTransform(ctm.inverse());

      if (Number.isFinite(mapped.x) && Number.isFinite(mapped.y)) {
        return { x: mapped.x, y: mapped.y };
      }
    }
  } catch {
    return rectSvgPoint(svg, viewBox, event);
  }

  return rectSvgPoint(svg, viewBox, event);
};

const applySvgInner = (
  ownerDoc: Document,
  svg: SVGSVGElement,
  viewBox: string,
  svgInner: string
) => {
  const ParserCtor = ownerDoc.defaultView?.DOMParser ?? DOMParser;
  const parser = new ParserCtor();

  const parsed = parser.parseFromString(
    `<svg xmlns="${svgNs}" viewBox="${viewBox}">${svgInner}</svg>`,
    "image/svg+xml"
  );

  const root = parsed.documentElement;

  if (
    parsed.querySelector("parsererror") !== null ||
    root.namespaceURI !== svgNs
  ) {
    return;
  }

  const imported = [...root.childNodes].map((child) =>
    ownerDoc.importNode(child, true)
  );

  svg.replaceChildren(...imported);
};

const renderReadouts = (
  ownerDoc: Document,
  list: HTMLDListElement,
  readouts: BlueprintFrame["readouts"]
) => {
  const items = readouts.map((readout) => {
    const item = ownerDoc.createElement("div");
    item.className = "blueprint-sim-readout";
    item.dataset.readoutId = readout.id;
    item.dataset.tone = readout.tone ?? "normal";

    const term = ownerDoc.createElement("dt");
    term.textContent = readout.label;

    const definition = ownerDoc.createElement("dd");
    definition.textContent = readout.value;

    item.append(term, definition);

    return item;
  });

  list.replaceChildren(...items);
};

const renderBanner = (
  banner: HTMLDivElement,
  statusBanner: BlueprintFrame["statusBanner"]
) => {
  if (statusBanner === undefined) {
    banner.hidden = true;
    banner.textContent = "";
    delete banner.dataset.tone;

    return;
  }

  banner.hidden = false;
  banner.dataset.tone = statusBanner.tone;
  banner.textContent = statusBanner.text;
};

const attachRangeControl = (
  control: Extract<BlueprintControl, { readonly type: "range" }>,
  ctx: ControlContext
) => {
  const wrapper = ctx.ownerDoc.createElement("label");
  wrapper.className = "blueprint-sim-range";

  const head = ctx.ownerDoc.createElement("span");
  head.className = "blueprint-sim-range-head";

  const labelText = ctx.ownerDoc.createElement("span");
  labelText.className = "blueprint-sim-control-label";
  labelText.textContent = control.label;

  const output = ctx.ownerDoc.createElement("output");
  output.className = "blueprint-sim-range-value";

  const input = ctx.ownerDoc.createElement("input");
  input.type = "range";
  input.min = String(control.min);
  input.max = String(control.max);
  input.step = String(control.step);
  input.dataset.controlId = control.id;

  ctx.syncControls.push(() => {
    const current = ctx.state.params[control.id] ?? control.min;
    input.value = String(current);
    output.textContent = formatRangeValue(current, control.step, control.unit);
  });

  input.addEventListener(
    "input",
    () => {
      ctx.state.params = {
        ...ctx.state.params,
        [control.id]: Number(input.value),
      };
      ctx.renderFrame();
    },
    { signal: ctx.signal }
  );

  head.append(labelText, output);
  wrapper.append(head, input);
  ctx.controlsEl.append(wrapper);
};

const attachToggleControl = (
  control: Extract<BlueprintControl, { readonly type: "toggle" }>,
  ctx: ControlContext
) => {
  const group = ctx.ownerDoc.createElement("div");
  group.className = "blueprint-sim-toggle";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", control.label);

  const labelText = ctx.ownerDoc.createElement("span");
  labelText.className = "blueprint-sim-control-label";
  labelText.textContent = control.label;

  const pills = ctx.ownerDoc.createElement("div");
  pills.className = "blueprint-sim-pills";

  const buttons = control.options.map((option) => {
    const button = ctx.ownerDoc.createElement("button");
    button.type = "button";
    button.className = "blueprint-sim-pill";
    button.dataset.controlId = control.id;
    button.dataset.optionValue = String(option.value);
    button.textContent = option.label;

    button.addEventListener(
      "click",
      () => {
        ctx.state.params = {
          ...ctx.state.params,
          [control.id]: option.value,
        };
        ctx.renderFrame();
      },
      { signal: ctx.signal }
    );

    pills.append(button);

    return { button, value: option.value };
  });

  ctx.syncControls.push(() => {
    const current = ctx.state.params[control.id];

    for (const entry of buttons) {
      entry.button.setAttribute(
        "aria-pressed",
        String(current === entry.value)
      );
    }
  });

  group.append(labelText, pills);
  ctx.controlsEl.append(group);
};

const attachActionControl = (
  control: Extract<BlueprintControl, { readonly type: "action" }>,
  ctx: ControlContext
) => {
  const isBlink = control.id === "triggerBlink";
  const actionButton = ctx.ownerDoc.createElement("button");
  actionButton.type = "button";
  actionButton.className = isBlink
    ? "blueprint-sim-btn blueprint-sim-btn-accent"
    : "blueprint-sim-btn";
  actionButton.dataset.actionId = control.id;

  if (isBlink) {
    actionButton.dataset.accent = "true";
  }

  setButtonContent(
    ctx.ownerDoc,
    actionButton,
    isBlink ? EyeIcon : Alert02Icon,
    isBlink ? "eye" : "alert",
    control.label
  );

  actionButton.addEventListener(
    "click",
    () => {
      if (!isBlink) {
        ctx.pauseLoop();
      }

      if (ctx.def.onAction !== undefined) {
        ctx.state.params = ctx.def.onAction(control.id, ctx.state.params);
        ctx.renderFrame();
      }
    },
    { signal: ctx.signal }
  );

  ctx.actionsRow.append(actionButton);
};

const attachResetControl = (ctx: ControlContext) => {
  if (ctx.def.hideReset === true) {
    return;
  }

  const resetButton = ctx.ownerDoc.createElement("button");
  resetButton.type = "button";
  resetButton.className = "blueprint-sim-btn blueprint-sim-reset";
  resetButton.dataset.control = "reset";
  setButtonContent(ctx.ownerDoc, resetButton, RefreshIcon, "refresh", "Reset");

  resetButton.addEventListener(
    "click",
    () => {
      ctx.state.params = { ...ctx.def.defaultParams };
      ctx.renderFrame();
    },
    { signal: ctx.signal }
  );

  ctx.actionsRow.append(resetButton);
};

const attachSimControls = (ctx: ControlContext) => {
  for (const control of ctx.def.controls) {
    if (control.type === "range") {
      attachRangeControl(control, ctx);
    } else if (control.type === "toggle") {
      attachToggleControl(control, ctx);
    } else {
      attachActionControl(control, ctx);
    }
  }

  attachResetControl(ctx);
};

const mountStageLayout = (
  ownerDoc: Document,
  stage: HTMLDivElement,
  canvasWrap: HTMLDivElement,
  controlsEl: HTMLDivElement,
  actionsRow: HTMLDivElement,
  readoutsEl: HTMLDListElement | undefined,
  banner: HTMLDivElement,
  isQuad: boolean
) => {
  if (!isQuad) {
    controlsEl.append(actionsRow);
    stage.replaceChildren(
      ...(readoutsEl === undefined
        ? [canvasWrap, controlsEl, banner]
        : [canvasWrap, controlsEl, readoutsEl, banner])
    );

    return;
  }

  const quadBar = ownerDoc.createElement("div");
  quadBar.className = "blueprint-sim-quad-bar";

  if (readoutsEl === undefined) {
    quadBar.append(actionsRow);
  } else {
    quadBar.append(actionsRow, readoutsEl);
  }

  stage.replaceChildren(canvasWrap, quadBar, banner);
};

const attachPointerDrag = (
  canvas: SVGSVGElement,
  viewBox: readonly [number, number, number, number],
  onDrag: NonNullable<BlueprintSimDefinition["onPointerDrag"]>,
  state: StageState,
  renderFrame: () => void,
  signal: AbortSignal
) => {
  canvas.dataset.draggable = "true";
  let draggingPointerId: number | null = null;

  const applyPointer = (event: PointerEvent) => {
    const point = svgPointFromEvent(canvas, viewBox, event);
    state.params = onDrag(point.x, point.y, state.params);
    renderFrame();
  };

  const endDrag = (event: PointerEvent) => {
    if (draggingPointerId !== event.pointerId) {
      return;
    }

    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      delete canvas.dataset.dragging;
    }

    draggingPointerId = null;
    delete canvas.dataset.dragging;
  };

  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      draggingPointerId = event.pointerId;
      canvas.dataset.dragging = "true";

      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        canvas.dataset.dragging = "true";
      }

      applyPointer(event);
    },
    { signal }
  );

  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (draggingPointerId !== event.pointerId) {
        return;
      }

      applyPointer(event);
    },
    { signal }
  );

  canvas.addEventListener("pointerup", endDrag, { signal });
  canvas.addEventListener("pointercancel", endDrag, { signal });
};

const dragThresholdPx = 6;

interface PanelEntry {
  readonly id: string;
  readonly svg: SVGSVGElement;
  readonly viewBox: readonly [number, number, number, number];
}

const attachPanelPointer = (
  panelSvg: SVGSVGElement,
  panelId: string,
  panelViewBox: readonly [number, number, number, number],
  touchDrag: boolean,
  onPanelPointer: NonNullable<BlueprintSimDefinition["onPanelPointer"]>,
  state: StageState,
  renderFrame: () => void,
  signal: AbortSignal
) => {
  let activePointerId: number | null = null;
  let downClientX = 0;
  let downClientY = 0;
  let didDrag = false;

  const releaseCapture = (pointerId: number) => {
    try {
      panelSvg.releasePointerCapture(pointerId);
    } catch {
      delete panelSvg.dataset.dragging;
    }
  };

  panelSvg.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      activePointerId = event.pointerId;
      downClientX = event.clientX;
      downClientY = event.clientY;
      didDrag = false;

      if (touchDrag || event.pointerType === "mouse") {
        try {
          panelSvg.setPointerCapture(event.pointerId);
        } catch {
          delete panelSvg.dataset.dragging;
        }
      }
    },
    { signal }
  );

  panelSvg.addEventListener(
    "pointermove",
    (event) => {
      if (activePointerId === event.pointerId) {
        const distance = Math.hypot(
          event.clientX - downClientX,
          event.clientY - downClientY
        );

        if (!didDrag && distance > dragThresholdPx) {
          didDrag = true;
          panelSvg.dataset.dragging = "true";
        }

        if (didDrag) {
          const pt = rectSvgPoint(panelSvg, panelViewBox, event);
          state.params = onPanelPointer(
            panelId,
            pt.x,
            pt.y,
            state.params,
            "drag"
          );
          renderFrame();
        }

        return;
      }

      if (
        activePointerId === null &&
        event.pointerType === "mouse" &&
        panelId === "iso"
      ) {
        const pt = rectSvgPoint(panelSvg, panelViewBox, event);
        state.params = onPanelPointer("iso", pt.x, pt.y, state.params, "hover");
        renderFrame();
      }
    },
    { signal }
  );

  panelSvg.addEventListener(
    "pointerup",
    (event) => {
      if (activePointerId !== event.pointerId) {
        return;
      }

      releaseCapture(event.pointerId);

      const wasDrag = didDrag;

      const distance = Math.hypot(
        event.clientX - downClientX,
        event.clientY - downClientY
      );

      activePointerId = null;
      didDrag = false;
      delete panelSvg.dataset.dragging;

      if (!wasDrag && distance <= dragThresholdPx) {
        const pt = rectSvgPoint(panelSvg, panelViewBox, event);
        state.params = onPanelPointer(panelId, pt.x, pt.y, state.params, "tap");
        renderFrame();
      }
    },
    { signal }
  );

  panelSvg.addEventListener(
    "pointercancel",
    (event) => {
      if (activePointerId !== event.pointerId) {
        return;
      }

      releaseCapture(event.pointerId);
      activePointerId = null;
      didDrag = false;
      delete panelSvg.dataset.dragging;
    },
    { signal }
  );
};

const buildQuadShell = (
  ownerDoc: Document,
  def: BlueprintSimDefinition,
  initialPanels: readonly BlueprintPanel[]
) => {
  const shell = ownerDoc.createElement("div");
  shell.className = "blueprint-sim-quad-shell";

  if (def.header !== undefined) {
    const headerEl = ownerDoc.createElement("div");
    headerEl.className = "blueprint-sim-quad-header";

    const figEl = ownerDoc.createElement("span");
    figEl.className = "blueprint-sim-quad-fig";
    figEl.textContent = def.header.figCode;

    const titleEl = ownerDoc.createElement("span");
    titleEl.className = "blueprint-sim-quad-title";
    titleEl.textContent = def.header.title;

    const tagEl = ownerDoc.createElement("span");
    tagEl.className = "blueprint-sim-quad-tag";
    tagEl.textContent = def.header.rightTag;

    headerEl.append(figEl, titleEl, tagEl);
    shell.append(headerEl);
  }

  const grid = ownerDoc.createElement("div");
  grid.className = "blueprint-sim-quad-grid";

  const panelEntries: PanelEntry[] = [];

  for (const panel of initialPanels) {
    const panelSvg = ownerDoc.createElementNS(svgNs, "svg");
    panelSvg.setAttribute("class", "blueprint-sim-panel");
    panelSvg.setAttribute("viewBox", panel.viewBox);
    panelSvg.setAttribute("role", "img");
    panelSvg.setAttribute("aria-label", panel.label);
    panelSvg.dataset.panelId = panel.id;
    panelSvg.dataset.touchDrag = panel.touchDrag === true ? "true" : "false";

    panelEntries.push({
      id: panel.id,
      svg: panelSvg,
      viewBox: parseViewBox(panel.viewBox),
    });

    grid.append(panelSvg);
  }

  shell.append(grid);

  return { shell, panelEntries };
};

const attachStageViewport = (
  ownerDoc: Document,
  def: BlueprintSimDefinition,
  canvas: SVGSVGElement,
  viewBox: readonly [number, number, number, number],
  quad: ReturnType<typeof buildQuadShell> | undefined,
  state: StageState,
  renderFrame: () => void,
  signal: AbortSignal
) => {
  const canvasWrap = ownerDoc.createElement("div");
  canvasWrap.className = "blueprint-sim-canvas-wrap";

  if (quad === undefined) {
    if (def.onPointerDrag !== undefined) {
      attachPointerDrag(
        canvas,
        viewBox,
        def.onPointerDrag,
        state,
        renderFrame,
        signal
      );
    }

    canvasWrap.append(canvas);

    return canvasWrap;
  }

  if (def.onPanelPointer !== undefined) {
    const panelHandler = def.onPanelPointer;

    for (const entry of quad.panelEntries) {
      attachPanelPointer(
        entry.svg,
        entry.id,
        entry.viewBox,
        entry.svg.dataset.touchDrag === "true",
        panelHandler,
        state,
        renderFrame,
        signal
      );
    }
  }

  canvasWrap.append(quad.shell);

  return canvasWrap;
};

const renderQuadPanels = (
  ownerDoc: Document,
  panelById: ReadonlyMap<string, PanelEntry>,
  panels: readonly BlueprintPanel[]
) => {
  for (const panel of panels) {
    const entry = panelById.get(panel.id);

    if (entry !== undefined) {
      applySvgInner(ownerDoc, entry.svg, panel.viewBox, panel.svgInner);
    }
  }
};

const setupBlueprintStage = (
  stage: HTMLDivElement,
  def: BlueprintSimDefinition,
  title: string
) => {
  const ownerDoc = stage.ownerDocument;
  const view = ownerDoc.defaultView;
  const figure = stage.closest<HTMLElement>("figure.blueprint-sim");
  const abortController = new AbortController();
  const { signal } = abortController;
  const viewBox = parseViewBox(def.viewBox);

  const state: StageState = { params: { ...def.defaultParams } };
  let stopped = false;
  let rafId: number | null = null;
  let lastTimestamp: number | null = null;

  const scheduleFrame = (onFrame: FrameRequestCallback) =>
    view?.requestAnimationFrame === undefined
      ? requestAnimationFrame(onFrame)
      : view.requestAnimationFrame(onFrame);

  const cancelFrame = (id: number) => {
    if (view?.cancelAnimationFrame === undefined) {
      cancelAnimationFrame(id);
    } else {
      view.cancelAnimationFrame(id);
    }
  };

  const canvas = ownerDoc.createElementNS(svgNs, "svg");
  canvas.setAttribute("class", "blueprint-sim-canvas");
  canvas.setAttribute("viewBox", def.viewBox);
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", title);

  const banner = ownerDoc.createElement("div");
  banner.className = "blueprint-sim-banner";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  banner.hidden = true;

  const readoutsEl =
    def.hideReadouts === true ? undefined : ownerDoc.createElement("dl");

  if (readoutsEl !== undefined) {
    readoutsEl.className = "blueprint-sim-readouts";
  }

  const controlsEl = ownerDoc.createElement("div");
  controlsEl.className = "blueprint-sim-controls";

  const actionsRow = ownerDoc.createElement("div");
  actionsRow.className = "blueprint-sim-actions";

  const syncControls: (() => void)[] = [];
  let lastFrame: BlueprintFrame = def.render(state.params);

  const initialPanels =
    def.layout === "quad" &&
    lastFrame.panels !== undefined &&
    lastFrame.panels.length > 0
      ? lastFrame.panels
      : undefined;

  const quad =
    initialPanels === undefined
      ? undefined
      : buildQuadShell(ownerDoc, def, initialPanels);

  const panelById = new Map<string, PanelEntry>(
    (quad?.panelEntries ?? []).map((entry) => [entry.id, entry])
  );

  const renderFrame = () => {
    const frame = def.render(state.params);
    lastFrame = frame;

    if (quad === undefined || frame.panels === undefined) {
      applySvgInner(ownerDoc, canvas, def.viewBox, frame.svgInner);
    } else {
      renderQuadPanels(ownerDoc, panelById, frame.panels);
    }

    if (readoutsEl !== undefined) {
      renderReadouts(ownerDoc, readoutsEl, frame.readouts);
    }

    renderBanner(banner, frame.statusBanner);

    for (const sync of syncControls) {
      sync();
    }
  };

  const canPlay = def.hasPlayLoop === true && def.step !== undefined;

  const prefersReducedMotion =
    view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  let playing = canPlay && (def.autoPlay ?? true) && !prefersReducedMotion;
  let updatePlayButton: (() => void) | null = null;

  const tick: FrameRequestCallback = (now) => {
    if (stopped || !playing || def.step === undefined) {
      rafId = null;

      return;
    }

    const rawDt = lastTimestamp === null ? 0 : (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0), maxDtSeconds);

    if (dt > 0) {
      state.params = def.step(state.params, dt);
      renderFrame();
    }

    rafId = scheduleFrame(tick);
  };

  const startLoop = () => {
    if (stopped || !canPlay || rafId !== null) {
      return;
    }

    lastTimestamp = null;
    rafId = scheduleFrame(tick);
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelFrame(rafId);
      rafId = null;
    }

    lastTimestamp = null;
  };

  const pauseLoop = () => {
    if (!playing) {
      return;
    }

    playing = false;
    stopLoop();
    updatePlayButton?.();
  };

  if (canPlay) {
    const playButton = ownerDoc.createElement("button");
    playButton.type = "button";
    playButton.className = "blueprint-sim-btn";
    playButton.dataset.control = "play-toggle";

    updatePlayButton = () => {
      setButtonContent(
        ownerDoc,
        playButton,
        playing ? PauseIcon : PlayIcon,
        playing ? "pause" : "play",
        playing ? "Pause" : "Play"
      );
      playButton.setAttribute("aria-pressed", String(playing));
    };

    updatePlayButton();

    playButton.addEventListener(
      "click",
      () => {
        playing = !playing;
        updatePlayButton?.();

        if (playing) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { signal }
    );

    actionsRow.append(playButton);
  }

  const controlCtx: ControlContext = {
    actionsRow,
    controlsEl,
    def,
    ownerDoc,
    pauseLoop,
    renderFrame,
    signal,
    state,
    syncControls,
  };

  attachSimControls(controlCtx);

  const canvasWrap = attachStageViewport(
    ownerDoc,
    def,
    canvas,
    viewBox,
    quad,
    state,
    renderFrame,
    signal
  );

  mountStageLayout(
    ownerDoc,
    stage,
    canvasWrap,
    controlsEl,
    actionsRow,
    readoutsEl,
    banner,
    quad !== undefined
  );

  if (figure !== null) {
    figure.dataset.interactive = "true";

    if (def.layout !== undefined) {
      figure.dataset.layout = def.layout;
    }
  }

  renderFrame();

  const unregisterController = registerBlueprintSimController({
    kind: def.kind,
    title,
    controls: def.controls,
    getParams: () => ({ ...state.params }),
    setParams: (patch) => {
      pauseLoop();
      state.params = { ...state.params, ...patch };
      renderFrame();

      return lastFrame;
    },
    runAction: (actionId) => {
      if (actionId !== "triggerBlink") {
        pauseLoop();
      }

      if (def.onAction !== undefined) {
        state.params = def.onAction(actionId, state.params);
      }

      renderFrame();

      return lastFrame;
    },
    getFrame: () => lastFrame,
  });

  if (playing) {
    startLoop();
  }

  return () => {
    unregisterController();
    stopped = true;
    playing = false;
    stopLoop();
    abortController.abort();
    stage.replaceChildren();

    if (figure !== null) {
      delete figure.dataset.interactive;
      delete figure.dataset.layout;
    }
  };
};

const MountBlueprintSim = Mount.make(
  "MountBlueprintSim",
  {
    args: {
      kind: BlueprintSimKind,
      title: Schema.String,
    },
  },
  (stage: HTMLDivElement, { kind, title }) =>
    Effect.gen(function* mountBlueprintSim() {
      const cleanup = setupBlueprintStage(stage, getBlueprintSim(kind), title);

      yield* Effect.addFinalizer(() => Effect.sync(cleanup));

      return yield* Effect.never;
    }).pipe(Effect.scoped)
);

export const blueprintSimEffectUi = (
  h: Html.H<PlayerMessage>,
  id: string,
  sim: BlueprintSimSpec
) =>
  h.figure
    .key(`blueprint-sim-${id}`)
    .class("blueprint-sim")
    .attr("data-kind", sim.kind)
    .children(
      h.img.class("blueprint-sim-fallback").attrs({
        src: sim.fallback,
        alt: sim.title,
        loading: "lazy",
      }),
      h.div
        .class("blueprint-sim-stage")
        .attr("data-sim-kind", sim.kind)
        .onMount(MountBlueprintSim({ kind: sim.kind, title: sim.title })),
      sim.caption === undefined || sim.caption.length === 0
        ? null
        : h.figcaption(sim.caption)
    );
