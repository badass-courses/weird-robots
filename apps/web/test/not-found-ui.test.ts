import { expect, it } from "@effect/vitest";

import { renderNotFoundHtml } from "../src/server/not-found.js";

const mountNotFound = (path: string) => {
  const html = renderNotFoundHtml(path, { stylesheets: [] });
  document.documentElement.innerHTML = html
    .replace(/^<!doctype html>\s*<html[^>]*>/iu, "")
    .replace(/<\/html>\s*$/iu, "");
  delete document.documentElement.dataset.mode;
  window.localStorage.clear();

  for (const script of document.querySelectorAll("script")) {
    const code = script.textContent ?? "";

    if (code.trim() !== "") {
      const executable = document.createElement("script");
      executable.textContent = code;
      script.replaceWith(executable);
    }
  }
};

it("unhides controls and transitions Z-offset regimes, probe verdicts, yank, and theme toggle", () => {
  mountNotFound("/final-FINAL-v3");

  const controls = document.querySelector("#nf-controls");
  const zInput = document.querySelector("#nf-z-offset");
  const diag = document.querySelector("#nf-diag");
  const gouge = document.querySelector("#nf-gouge");
  const sparks = document.querySelector("#nf-sparks");
  const probeBtn = document.querySelector("#nf-probe-btn");
  const yankBtn = document.querySelector("#nf-yank-btn");
  const themeBtn = document.querySelector(".theme-toggle");

  if (!(controls instanceof HTMLElement)) {
    throw new TypeError("Expected #nf-controls element");
  }

  expect(controls.hidden).toBe(false);
  expect(diag?.textContent).toContain("Extruding straight into thin air");
  expect(document.querySelector("#nf-z-value")?.textContent).toBe("+0.80 mm");

  if (!(zInput instanceof HTMLInputElement)) {
    throw new TypeError("Expected #nf-z-offset range input");
  }

  zInput.value = "-0.30";
  zInput.dispatchEvent(new Event("input", { bubbles: true }));
  expect(diag?.textContent).toContain("scraping the PEI sheet");
  expect(gouge?.getAttribute("visibility")).toBe("visible");
  expect(sparks?.getAttribute("visibility")).toBe("visible");

  zInput.value = "0.00";
  zInput.dispatchEvent(new Event("input", { bubbles: true }));
  expect(diag?.textContent).toContain("First layer sticking");

  if (!(yankBtn instanceof HTMLButtonElement)) {
    throw new TypeError("Expected #nf-yank-btn");
  }

  yankBtn.click();
  expect(diag?.textContent).toContain("Yanked the bird's nest");
  expect(gouge?.getAttribute("visibility")).toBe("hidden");

  if (!(probeBtn instanceof HTMLButtonElement)) {
    throw new TypeError("Expected #nf-probe-btn");
  }

  probeBtn.click();
  expect(diag?.textContent).toContain("bed probe");

  if (!(themeBtn instanceof HTMLButtonElement)) {
    throw new TypeError("Expected .theme-toggle button");
  }

  themeBtn.click();
  expect(document.documentElement.dataset.mode).toBe("dark");
  themeBtn.click();
  expect(document.documentElement.dataset.mode).toBe("light");
});

it("handles malformed percent-encoding and truncates very long SVG part labels safely", () => {
  const longPath = "/%E0%A4%A/this-is-an-absurdly-long-missing-url-part-name";
  const html = renderNotFoundHtml(longPath, { stylesheets: [] });

  expect(html).toContain(`<code>${longPath}</code>`);
  expect(html).toContain("…");
});
