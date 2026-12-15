import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Effect } from "effect";

import type { PlayerMessage } from "./video-player-effect-ui.js";

export type ThemeMode = "light" | "dark";

export interface ThemeMediaQuery {
  readonly addEventListener?: (
    type: "change",
    listener: () => void,
    options?: AddEventListenerOptions
  ) => void;
  readonly matches: boolean;
}

export type ThemeMediaMatcher = (query: string) => ThemeMediaQuery | undefined;

export const themeStorageKey = "joel-build:mode";

export const lightThemeColor = "#ffffff";

export const darkThemeColor = "#181825";

export const themeInitScript = `try{const m=localStorage.getItem("${themeStorageKey}");const t=document.querySelector('meta[name="theme-color"]');if(m==="light"||m==="dark"){document.documentElement.dataset.mode=m;if(t)t.content=m==="dark"?"${darkThemeColor}":"${lightThemeColor}";}else if(t&&matchMedia("(prefers-color-scheme: dark)").matches){t.content="${darkThemeColor}";}}catch{}`;

const darkMediaQuery = "(prefers-color-scheme: dark)";

const isThemeMode = (value: string | null | undefined): value is ThemeMode =>
  value === "light" || value === "dark";

const readExplicitMode = (ownerDoc: Document): ThemeMode | null => {
  const { mode } = ownerDoc.documentElement.dataset;

  return isThemeMode(mode) ? mode : null;
};

const storageOf = (ownerDoc: Document): Storage | undefined => {
  try {
    return ownerDoc.defaultView?.localStorage ?? globalThis.localStorage;
  } catch {
    return undefined;
  }
};

const readStoredMode = (ownerDoc: Document): ThemeMode | null => {
  try {
    const stored = storageOf(ownerDoc)?.getItem(themeStorageKey);

    return isThemeMode(stored) ? stored : null;
  } catch {
    return null;
  }
};

const persistMode = (ownerDoc: Document, mode: ThemeMode): boolean => {
  try {
    storageOf(ownerDoc)?.setItem(themeStorageKey, mode);

    return true;
  } catch {
    return false;
  }
};

const defaultMatchMedia = (
  ownerDoc: Document,
  query: string
): ThemeMediaQuery | undefined =>
  ownerDoc.defaultView?.matchMedia?.(query) ?? globalThis.matchMedia?.(query);

const updateThemeColorMeta = (ownerDoc: Document, mode: ThemeMode) => {
  const meta = ownerDoc.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );

  if (meta !== null) {
    meta.content = mode === "dark" ? darkThemeColor : lightThemeColor;
  }
};

const syncButtonUi = (button: HTMLButtonElement, mode: ThemeMode) => {
  const isDark = mode === "dark";
  button.setAttribute("aria-pressed", String(isDark));
  button.setAttribute(
    "aria-label",
    isDark ? "Switch to light theme" : "Switch to dark theme"
  );

  const label = button.querySelector<HTMLElement>(".theme-toggle-label");

  if (label !== null) {
    label.textContent = isDark ? "Dark" : "Light";
  }
};

const applyThemeMode = (
  ownerDoc: Document,
  button: HTMLButtonElement,
  mode: ThemeMode
) => {
  ownerDoc.documentElement.dataset.mode = mode;
  persistMode(ownerDoc, mode);
  updateThemeColorMeta(ownerDoc, mode);
  syncButtonUi(button, mode);
};

export const setupThemeToggle = (
  button: HTMLButtonElement,
  matchMedia?: ThemeMediaMatcher
) => {
  const ownerDoc = button.ownerDocument;
  const abortController = new AbortController();
  const { signal } = abortController;

  const ink = Array.from(
    ownerDoc.querySelectorAll<HTMLSourceElement>(
      'picture.ink > source[media*="prefers-color-scheme"]'
    ),
    (source) => ({
      source,
      screen: source.media.replace(` and ${darkMediaQuery}`, ""),
    })
  );

  const syncInk = (mode: ThemeMode) => {
    for (const { source, screen } of ink) {
      source.media = mode === "dark" ? screen : "not all";
    }
  };

  const queryDark = () =>
    matchMedia === undefined
      ? defaultMatchMedia(ownerDoc, darkMediaQuery)
      : matchMedia(darkMediaQuery);

  const prefersDark = () => queryDark()?.matches === true;

  const resolveEffectiveMode = (): ThemeMode =>
    readExplicitMode(ownerDoc) ?? (prefersDark() ? "dark" : "light");

  const initialExplicit =
    readExplicitMode(ownerDoc) ?? readStoredMode(ownerDoc);

  if (initialExplicit === null) {
    const effective: ThemeMode = prefersDark() ? "dark" : "light";
    updateThemeColorMeta(ownerDoc, effective);
    syncButtonUi(button, effective);
  } else {
    ownerDoc.documentElement.dataset.mode = initialExplicit;
    syncInk(initialExplicit);
    updateThemeColorMeta(ownerDoc, initialExplicit);
    syncButtonUi(button, initialExplicit);
  }

  button.addEventListener(
    "click",
    () => {
      const current = resolveEffectiveMode();
      const next: ThemeMode = current === "dark" ? "light" : "dark";
      syncInk(next);
      applyThemeMode(ownerDoc, button, next);
    },
    { signal }
  );

  const mediaQuery = queryDark();

  mediaQuery?.addEventListener?.(
    "change",
    () => {
      if (readExplicitMode(ownerDoc) === null) {
        const effective: ThemeMode = mediaQuery.matches ? "dark" : "light";
        updateThemeColorMeta(ownerDoc, effective);
        syncButtonUi(button, effective);
      }
    },
    { signal }
  );

  return () => {
    abortController.abort();
  };
};

const MountThemeToggle = Mount.make(
  "MountThemeToggle",
  { args: {} },
  (button: HTMLButtonElement) =>
    Effect.gen(function* mountThemeToggle() {
      const cleanup = setupThemeToggle(button);

      yield* Effect.addFinalizer(() => Effect.sync(cleanup));

      return yield* Effect.never;
    }).pipe(Effect.scoped)
);

export const themeToggleEffectUi = (h: Html.H<PlayerMessage>) =>
  h.button
    .class("theme-toggle")
    .attrs({
      type: "button",
      "aria-label": "Switch color theme",
      "aria-pressed": "false",
    })
    .onMount(MountThemeToggle())
    .children(
      h.span
        .class("theme-toggle-icon")
        .attr("aria-hidden", "true")
        .children("◐"),
      h.span.class("theme-toggle-label").children("Theme")
    );
