import { Effect } from "effect";

import { siteName } from "../../../site/src/social.js";
import {
  homePath,
  navigation,
  readerCredit,
  researchPath,
} from "../features/reader-layout.js";
import {
  darkThemeColor,
  lightThemeColor,
  themeInitScript,
  themeStorageKey,
} from "../features/theme-toggle-effect-ui.js";
import { escapeAttribute } from "../reader-metadata.js";

export interface NotFoundDocumentAssets {
  readonly stylesheets: readonly string[];
}

const escapeHtml = (value: string) =>
  escapeAttribute(value).replaceAll("'", "&#39;");

const decodeDisplayPath = (rawPath: string) => {
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
};

const truncatePartLabel = (path: string, maxChars = 22) =>
  path.length <= maxChars ? path : `${path.slice(0, maxChars - 1)}…`;

const escapeLinks = [
  [homePath, "Home"],
  ["/projects/ideas", "Ideas"],
  ["/projects", "Projects"],
  ["/skills", "Skills"],
  ["/playbook", "Playbook"],
] as const;

const probeVerdicts = [
  "Probed 3 points. Bed is dead flat. Page still isn't fucking here.",
  "Checked the SD card. Someone saved it as final_FINAL_v3_real.stl.",
  "Z-probe repeated within 0.004 mm. Still measuring zero pages.",
  "Nozzle at 215°C. Extruding pure confidence into empty air.",
  "Bed adhesion 0%. Try a brim. Or a URL that exists.",
] as const;

const buildInteractiveScript = () => `(() => {
  const storageKey = ${JSON.stringify(themeStorageKey)};
  const lightColor = ${JSON.stringify(lightThemeColor)};
  const darkColor = ${JSON.stringify(darkThemeColor)};
  const verdicts = ${JSON.stringify(probeVerdicts)};
  const svgNs = "http://www.w3.org/2000/svg";

  const themeButton = document.querySelector(".theme-toggle");
  if (themeButton instanceof HTMLButtonElement) {
    const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    const readExplicit = () => {
      const m = document.documentElement.dataset.mode;
      return m === "light" || m === "dark" ? m : null;
    };
    const resolveMode = () => readExplicit() ?? (mq && mq.matches ? "dark" : "light");
    const syncTheme = (mode) => {
      const isDark = mode === "dark";
      themeButton.setAttribute("aria-pressed", String(isDark));
      themeButton.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
      const label = themeButton.querySelector(".theme-toggle-label");
      if (label) label.textContent = isDark ? "Dark" : "Light";
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta instanceof HTMLMetaElement) meta.content = isDark ? darkColor : lightColor;
    };
    syncTheme(resolveMode());
    themeButton.addEventListener("click", () => {
      const next = resolveMode() === "dark" ? "light" : "dark";
      document.documentElement.dataset.mode = next;
      try { localStorage.setItem(storageKey, next); } catch {}
      syncTheme(next);
    });
    if (mq && mq.addEventListener) {
      mq.addEventListener("change", () => {
        if (readExplicit() === null) syncTheme(mq.matches ? "dark" : "light");
      });
    }
  }

  const bench = document.getElementById("nf-bench");
  const controls = document.getElementById("nf-controls");
  const zInput = document.getElementById("nf-z-offset");
  const zValue = document.getElementById("nf-z-value");
  const diagEl = document.getElementById("nf-diag");
  const tagEl = document.getElementById("nf-tag");
  const statusEl = document.getElementById("nf-status-strip");
  const mobileStatusEl = document.getElementById("nf-mobile-status");
  const zGantryEl = document.getElementById("nf-z-gantry");
  const headEl = document.getElementById("nf-head");
  const bowdenEl = document.getElementById("nf-bowden");
  const streamEl = document.getElementById("nf-stream");
  const probePinEl = document.getElementById("nf-probe-pin");
  const probeMarksEl = document.getElementById("nf-probe-marks");
  const sparksEl = document.getElementById("nf-sparks");
  const gougeEl = document.getElementById("nf-gouge");
  const warpedEl = document.getElementById("nf-warped-part");
  const extraNestEl = document.getElementById("nf-spaghetti-extra");
  const probeBtn = document.getElementById("nf-probe-btn");
  const yankBtn = document.getElementById("nf-yank-btn");

  if (
    !(bench instanceof HTMLElement) ||
    !(controls instanceof HTMLElement) ||
    !(zInput instanceof HTMLInputElement) ||
    !(zValue instanceof HTMLElement) ||
    !(diagEl instanceof HTMLElement) ||
    !zGantryEl ||
    !headEl ||
    !bowdenEl ||
    !streamEl ||
    !extraNestEl
  ) {
    return;
  }

  controls.hidden = false;

  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  let zOffset = Number(zInput.value) || 0.8;
  let headX = 576;
  let headY = 24;
  let dir = 1;
  let probing = false;
  let probeStep = 0;
  let probeTimer = 0;
  let verdictIndex = 0;
  let sweetPhase = "idle";
  let sweetTimer = 0;
  let extrudeAccum = 0;
  let nestCount = 0;
  let bedScarred = false;
  let lastTs = 0;

  const formatMm = (value) => (value >= 0 ? "+" : "") + value.toFixed(2) + " mm";

  const setText = (el, text) => {
    if (el) el.textContent = text;
  };

  const setStatus = (stripText, shortText) => {
    setText(statusEl, "STATUS: " + stripText);
    setText(mobileStatusEl, shortText);
  };

  const zToDy = (z) => {
    if (z <= -0.1) return 80;
    if (z <= 0.1) return 75;
    return Math.max(12, 40 - z * 20);
  };

  const syncGeometry = (x, dy) => {
    zGantryEl.setAttribute("transform", "translate(0 " + dy.toFixed(1) + ")");
    headEl.setAttribute("transform", "translate(" + x.toFixed(1) + " 0)");
    const topX = x;
    const topY = 84 + dy;
    const c1x = 96;
    const c1y = 48;
    const c2x = Math.max(200, topX - 104);
    const c2y = Math.min(58, topY - 40);
    bowdenEl.setAttribute(
      "d",
      "M 62 124 C " + c1x + " " + c1y + ", " + c2x.toFixed(1) + " " + c2y.toFixed(1) + ", " + topX.toFixed(1) + " " + topY.toFixed(1)
    );

    const nozzleY = 188 + dy;
    const targetX = Math.min(732, Math.max(558, x + 52));
    const midY = (nozzleY + 238) / 2;
    const sway = Math.sin(x * 0.055) * 18;
    streamEl.setAttribute(
      "d",
      "M " + x.toFixed(1) + " " + nozzleY.toFixed(1) +
        " C " + (x + sway).toFixed(1) + " " + midY.toFixed(1) +
        ", " + (targetX - sway * 0.6).toFixed(1) + " " + (midY + 14).toFixed(1) +
        ", " + targetX.toFixed(1) + " 238"
    );
  };

  const addSpaghettiLoop = () => {
    if (nestCount >= 16) return;
    nestCount += 1;
    const path = document.createElementNS(svgNs, "path");
    const base = 548 + ((nestCount * 37) % 192);
    const peakY = 186 + ((nestCount * 23) % 58);
    const endX = 552 + ((nestCount * 53) % 208);
    const endY = 236 + ((nestCount * 17) % 30);
    const c1x = base - 38 + ((nestCount * 19) % 72);
    const c2x = endX - 28 + ((nestCount * 29) % 58);
    path.setAttribute(
      "d",
      "M " + base + " 258 C " + c1x + " " + peakY + ", " + c2x + " " + (peakY - 12) + ", " + endX + " " + endY
    );
    path.setAttribute("class", "nf-pla-loop");
    path.setAttribute("opacity", (0.72 + (nestCount % 3) * 0.1).toFixed(2));
    extraNestEl.appendChild(path);
  };

  const applyRegimeUi = () => {
    zValue.textContent = formatMm(zOffset);
    if (probing) return;

    if (zOffset <= -0.1) {
      sweetPhase = "idle";
      bedScarred = true;
      streamEl.setAttribute("visibility", "hidden");
      if (sparksEl) sparksEl.setAttribute("visibility", "visible");
      if (gougeEl) gougeEl.setAttribute("visibility", "visible");
      if (warpedEl) warpedEl.setAttribute("visibility", "hidden");
      setText(tagEl, "Z " + formatMm(zOffset) + " · PEI SCRAPE");
      setStatus("GOUGING BUILD PLATE", "Gouging PEI");
      diagEl.textContent = "Nozzle scraping the PEI sheet. Still no page, just a groove.";
      return;
    }

    if (sparksEl) sparksEl.setAttribute("visibility", "hidden");

    if (zOffset <= 0.1) {
      if (sweetPhase === "idle") {
        sweetPhase = "printing";
        sweetTimer = 0;
        streamEl.setAttribute("visibility", "hidden");
        if (warpedEl) {
          warpedEl.setAttribute("visibility", "visible");
          warpedEl.setAttribute("transform", "translate(0 0) rotate(0 391 263)");
        }
        setText(tagEl, "Z " + formatMm(zOffset) + " · LAYER 1 HOLDING");
        setStatus("WAIT... FIRST LAYER?", "Layer 1 holding");
        diagEl.textContent = "First layer sticking. Don't breathe near it.";
      }
      return;
    }

    sweetPhase = "idle";
    streamEl.setAttribute("visibility", "visible");
    if (warpedEl) warpedEl.setAttribute("visibility", "hidden");
    setText(tagEl, "LAYER 404 / 404 · ADHESION 0%");
    setStatus("PRINTING... 99%", "Printing… 99%");
    diagEl.textContent = "Extruding straight into thin air.";
  };

  zInput.addEventListener("input", () => {
    zOffset = Number(zInput.value);
    if (probing) {
      probing = false;
      if (probePinEl) probePinEl.setAttribute("y2", "182");
    }
    applyRegimeUi();
    headY = zToDy(zOffset);
    syncGeometry(headX, headY);
  });

  if (probeBtn instanceof HTMLButtonElement) {
    probeBtn.addEventListener("click", () => {
      if (reducedMotion) {
        const verdict = verdicts[verdictIndex % verdicts.length];
        verdictIndex += 1;
        if (probeMarksEl) probeMarksEl.setAttribute("visibility", "visible");
        setText(tagEl, "ABL 3/3 · STILL 404");
        setStatus("BED FLAT · PAGE MISSING", "Bed flat · 404");
        diagEl.textContent = verdict;
        return;
      }
      probing = true;
      probeStep = 0;
      probeTimer = 0;
      sweetPhase = "idle";
      streamEl.setAttribute("visibility", "hidden");
      if (sparksEl) sparksEl.setAttribute("visibility", "hidden");
      if (warpedEl) warpedEl.setAttribute("visibility", "hidden");
      if (probeMarksEl) probeMarksEl.setAttribute("visibility", "hidden");
      setText(tagEl, "ABL PROBE · 1 / 3");
      setStatus("PROBING EMPTY BED", "Probing bed");
      diagEl.textContent = "Running 3-point bed probe across empty build plate...";
    });
  }

  if (yankBtn instanceof HTMLButtonElement) {
    yankBtn.addEventListener("click", () => {
      extraNestEl.replaceChildren();
      nestCount = 0;
      bedScarred = false;
      if (gougeEl) gougeEl.setAttribute("visibility", "hidden");
      if (probeMarksEl) probeMarksEl.setAttribute("visibility", "hidden");
      diagEl.textContent = "Yanked the bird's nest. Gantry immediately resumed printing nothing.";
    });
  }

  const probeXs = [290, 460, 624];

  const tick = (ts) => {
    const dt = lastTs === 0 ? 0.016 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (probing) {
      probeTimer += dt;
      const targetX = probeXs[probeStep] ?? 460;
      headX += (targetX - headX) * Math.min(1, dt * 10);
      const dipping = probeTimer > 0.25 && probeTimer < 0.55;
      headY = dipping ? 70 : 24;
      if (probePinEl) probePinEl.setAttribute("y2", dipping ? "198" : "182");
      if (probeTimer >= 0.65) {
        probeStep += 1;
        probeTimer = 0;
        if (probeStep >= probeXs.length) {
          probing = false;
          if (probePinEl) probePinEl.setAttribute("y2", "182");
          if (probeMarksEl) probeMarksEl.setAttribute("visibility", "visible");
          const verdict = verdicts[verdictIndex % verdicts.length];
          verdictIndex += 1;
          setText(tagEl, "ABL 3/3 · STILL 404");
          setStatus("BED FLAT · PAGE MISSING", "Bed flat · 404");
          diagEl.textContent = verdict;
          if (zOffset > 0.1) streamEl.setAttribute("visibility", "visible");
        } else {
          setText(tagEl, "ABL PROBE · " + (probeStep + 1) + " / 3");
        }
      }
      syncGeometry(headX, headY);
      requestAnimationFrame(tick);
      return;
    }

    if (sweetPhase === "printing" || sweetPhase === "popped") {
      sweetTimer += dt;
      headX += dir * 135 * dt;
      if (headX > 450) { headX = 450; dir = -1; }
      if (headX < 332) { headX = 332; dir = 1; }
      headY = 75;
      if (sweetPhase === "printing" && sweetTimer >= 1.45) {
        sweetPhase = "popped";
        sweetTimer = 0;
        setText(tagEl, "WARPED AT LAYER 2 · 404");
        setStatus("DETACHED — RESUMING SPAGHETTI", "Warped · 404");
        diagEl.textContent = "Warped at layer 2 and popped clean off the bed.";
        streamEl.setAttribute("visibility", "visible");
      }
      if (sweetPhase === "popped" && warpedEl) {
        const p = Math.min(1, sweetTimer / 0.55);
        const tx = p * 215;
        const ty = -Math.sin(p * Math.PI) * 58 + p * 6;
        const rot = p * 128;
        warpedEl.setAttribute(
          "transform",
          "translate(" + tx.toFixed(1) + " " + ty.toFixed(1) + ") rotate(" + rot.toFixed(1) + " 391 263)"
        );
      }
      syncGeometry(headX, headY);
      requestAnimationFrame(tick);
      return;
    }

    const minX = zOffset <= -0.1 ? 280 : 518;
    const maxX = 682;
    const speed = zOffset <= -0.1 ? 105 : 130;
    headX += dir * speed * dt;
    if (headX > maxX) { headX = maxX; dir = -1; }
    if (headX < minX) { headX = minX; dir = 1; }
    headY = zToDy(zOffset);

    if (zOffset > 0.1) {
      extrudeAccum += dt;
      if (extrudeAccum >= 1.35) {
        extrudeAccum = 0;
        addSpaghettiLoop();
      }
    }

    syncGeometry(headX, headY);
    if (!bedScarred && gougeEl) gougeEl.setAttribute("visibility", "hidden");
    requestAnimationFrame(tick);
  };

  applyRegimeUi();
  headY = zToDy(zOffset);
  syncGeometry(headX, headY);
  if (!reducedMotion) {
    requestAnimationFrame(tick);
  }
})();`;

const renderPrinterSvg = (displayPath: string) => {
  const partLabel = escapeHtml(truncatePartLabel(displayPath));

  return `<svg class="not-found-svg" viewBox="0 0 880 340" width="880" height="340" role="img" aria-label="Technical elevation of a CoreXY 3D printer extruding hot-pink PLA spaghetti into empty air beside a dashed missing-part outline for ${escapeAttribute(displayPath)}">
  <rect class="nf-sheet" x="1" y="1" width="878" height="338" />
  <line class="nf-tick" x1="440" y1="1" x2="440" y2="8" />
  <line class="nf-tick" x1="440" y1="332" x2="440" y2="339" />
  <line class="nf-tick" x1="1" y1="170" x2="8" y2="170" />
  <line class="nf-tick" x1="872" y1="170" x2="879" y2="170" />

  <rect class="nf-badge-bg" x="1" y="1" width="94" height="36" />
  <text class="nf-badge-text" x="48" y="23" text-anchor="middle">DWG 404</text>
  <line class="nf-rule-strong" x1="1" y1="37" x2="879" y2="37" />
  <text class="nf-title-text" x="108" y="23">COREXY BUILD PLATE · FRONT ELEVATION</text>
  <text id="nf-tag" class="nf-meta-text" x="864" y="23" text-anchor="end">LAYER 404 / 404 · ADHESION 0%</text>

  <rect class="nf-frame" x="108" y="54" width="734" height="14" />
  <line class="nf-centerline" x1="114" y1="61" x2="836" y2="61" />
  <rect class="nf-frame" x="108" y="68" width="14" height="226" />
  <line class="nf-centerline" x1="115" y1="72" x2="115" y2="290" />
  <rect class="nf-frame" x="828" y="68" width="14" height="226" />
  <line class="nf-centerline" x1="835" y1="72" x2="835" y2="290" />
  <rect class="nf-frame" x="108" y="294" width="734" height="10" />

  <rect class="nf-frame" x="62" y="148" width="46" height="8" />
  <circle class="nf-spool-flange" cx="62" cy="152" r="28" />
  <circle class="nf-spool-pla" cx="62" cy="152" r="19" />
  <circle class="nf-spool-hub" cx="62" cy="152" r="9" />
  <text class="nf-small-muted" x="62" y="196" text-anchor="middle">1.75 mm SPOOL</text>

  <rect class="nf-bed" x="180" y="268" width="540" height="10" />
  <path class="nf-spring" d="M 218 278 L 226 281 L 218 284 L 226 287 L 218 291 L 222 294" />
  <path class="nf-spring" d="M 674 278 L 682 281 L 674 284 L 682 287 L 674 291 L 678 294" />
  <line id="nf-gouge" class="nf-pla-gouge" x1="274" y1="269" x2="684" y2="269" visibility="hidden" />
  <g id="nf-probe-marks" visibility="hidden">
    <path class="nf-probe-tick" d="M 285 268 L 295 268 M 290 263 L 290 273" />
    <path class="nf-probe-tick" d="M 455 268 L 465 268 M 460 263 L 460 273" />
    <path class="nf-probe-tick" d="M 619 268 L 629 268 M 624 263 L 624 273" />
  </g>
  <text class="nf-small-muted" x="450" y="290" text-anchor="middle">250 mm PEI SHEET · 60°C</text>

  <rect class="nf-phantom" x="276" y="194" width="230" height="74" />
  <path class="nf-corner" d="M 270 194 L 282 194 M 276 188 L 276 200" />
  <path class="nf-corner" d="M 500 194 L 512 194 M 506 188 L 506 200" />

  <g id="nf-warped-part" visibility="hidden">
    <rect class="nf-warped-rect" x="333" y="258" width="116" height="10" />
    <text class="nf-warped-label" x="391" y="253" text-anchor="middle">LAYER 1</text>
  </g>

  <g id="nf-spaghetti" class="nf-spaghetti-base">
    <path class="nf-pla-loop" d="M 548 266 C 538 228, 598 198, 626 232 C 650 262, 582 274, 598 230 C 614 186, 690 192, 678 242 C 668 274, 628 252, 652 214 C 678 176, 746 204, 724 250" />
    <path class="nf-pla-loop" opacity="0.88" d="M 562 267 C 582 212, 654 184, 694 226 C 728 260, 650 270, 672 218 C 690 178, 760 218, 746 262 C 738 282, 758 288, 770 286" />
    <path class="nf-pla-loop" opacity="0.82" d="M 580 266 C 560 238, 632 216, 658 248 C 684 278, 732 232, 710 198 C 690 168, 620 194, 614 248" />
    <path class="nf-pla-loop" opacity="0.95" d="M 612 266 C 636 230, 708 224, 730 258 C 742 276, 722 286, 742 290" />
    <g id="nf-spaghetti-extra"></g>
  </g>

  <path id="nf-bowden" class="nf-bowden" d="M 62 124 C 96 48, 472 58, 576 108" />
  <path id="nf-stream" class="nf-pla-stream" d="M 576 212 C 594 226, 622 234, 628 238" />

  <g id="nf-z-gantry" transform="translate(0 24)">
    <line class="nf-rail" x1="122" y1="94" x2="828" y2="94" />
    <line class="nf-rail" x1="122" y1="100" x2="828" y2="100" />
    <line class="nf-belt" x1="122" y1="97" x2="828" y2="97" />
    <rect class="nf-frame" x="122" y="89" width="10" height="16" />
    <rect class="nf-frame" x="818" y="89" width="10" height="16" />

    <g id="nf-head" transform="translate(576 0)">
      <rect class="nf-head-body" x="-26" y="84" width="52" height="24" />
      <line class="nf-rule" x1="-18" y1="92" x2="18" y2="92" />
      <line class="nf-rule" x1="-18" y1="100" x2="18" y2="100" />
      <rect class="nf-head-body" x="-20" y="108" width="40" height="32" />
      <circle class="nf-rule" cx="0" cy="124" r="9" fill="none" />
      <rect class="nf-head-body" x="-16" y="140" width="32" height="26" />
      <line class="nf-rule" x1="-16" y1="147" x2="16" y2="147" />
      <line class="nf-rule" x1="-16" y1="154" x2="16" y2="154" />
      <line class="nf-rule" x1="-16" y1="160" x2="16" y2="160" />
      <rect class="nf-frame" x="-26" y="152" width="8" height="22" />
      <line id="nf-probe-pin" class="nf-probe-pin" x1="-22" y1="174" x2="-22" y2="182" />
      <rect class="nf-frame" x="-12" y="166" width="24" height="10" />
      <polygon class="nf-nozzle" points="-6,176 6,176 2,188 -2,188" />
      <circle class="nf-pla-dot" cx="0" cy="190" r="2.6" />
      <g id="nf-sparks" visibility="hidden">
        <line class="nf-pla-spark" x1="-14" y1="185" x2="-24" y2="179" />
        <line class="nf-pla-spark" x1="-12" y1="190" x2="-23" y2="192" />
        <line class="nf-pla-spark" x1="14" y1="185" x2="24" y2="179" />
        <line class="nf-pla-spark" x1="12" y1="190" x2="23" y2="192" />
      </g>
    </g>
  </g>

  <g class="nf-annotations">
    <text class="nf-small-muted nf-halo" x="391" y="213" text-anchor="middle">MISSING PART</text>
    <text class="nf-part-path nf-halo" x="391" y="236" text-anchor="middle">${partLabel}</text>
    <text class="nf-small-muted nf-halo" x="391" y="256" text-anchor="middle">INFILL 0% · MASS 0.0 g</text>

    <line class="nf-dim-ext" x1="244" y1="194" x2="272" y2="194" />
    <line class="nf-dim-ext" x1="244" y1="268" x2="272" y2="268" />
    <line class="nf-dim-line" x1="252" y1="198" x2="252" y2="264" />
    <polygon class="nf-arrow" points="252,194 249,201 255,201" />
    <polygon class="nf-arrow" points="252,268 249,261 255,261" />
    <text class="nf-dim-text nf-halo" x="242" y="236" text-anchor="end">0.00 ± 1 PAGE</text>

    <polyline class="nf-leader" points="708,198 716,86 818,86" />
    <circle class="nf-pla-dot" cx="708" cy="198" r="2.8" />
    <text class="nf-pla-label nf-halo" x="818" y="81" text-anchor="end">HOT-PINK PLA</text>
    <text class="nf-small-muted nf-halo" x="818" y="99" text-anchor="end">6h 14m · 0% PART</text>
  </g>

  <line class="nf-rule-strong" x1="1" y1="312" x2="879" y2="312" />
  <text class="nf-small-muted" x="16" y="329">UNITS: MM · TOLERANCE: ±1 PAGE · SCALE 1:2</text>
  <text id="nf-status-strip" class="nf-status-text" x="864" y="329" text-anchor="end">STATUS: PRINTING... 99%</text>
</svg>`;
};

const renderHeaderHtml = () => `<header>
  <nav class="site-nav" aria-label="Primary navigation">
    <a class="brand" href="${homePath}"><strong>${siteName}</strong></a>
    <div class="site-links">
      <ul>
        ${navigation
          .map(
            ([href, label]) =>
              `<li><a href="${escapeAttribute(href)}">${escapeHtml(label)}</a></li>`
          )
          .join("")}
      </ul>
    </div>
    <button class="theme-toggle" type="button" aria-label="Switch color theme" aria-pressed="false">
      <span class="theme-toggle-icon" aria-hidden="true">◐</span>
      <span class="theme-toggle-label">Theme</span>
    </button>
  </nav>
</header>`;

export const renderNotFoundHtml = (
  rawPath: string,
  assets: NotFoundDocumentAssets
) => {
  const displayPath = decodeDisplayPath(rawPath);
  const escapedPath = escapeHtml(displayPath);

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<title>404 — Detached at layer 0 · ${siteName}</title>`,
    '<meta name="robots" content="noindex">',
    `<meta name="color-scheme" content="light dark"><meta name="theme-color" content="${lightThemeColor}"><script>${themeInitScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
    ...assets.stylesheets.map(
      (href) =>
        `<link rel="stylesheet" crossorigin href="${escapeAttribute(href)}">`
    ),
    "</head>",
    "<body>",
    '<div class="wiki-shell">',
    renderHeaderHtml(),
    '<main data-path="/404">',
    '<div class="not-found-intro">',
    "<h1>404 — Detached at layer 0</h1>",
    `<p><code>${escapedPath}</code> never stuck to the bed. The printer ran for six hours.</p>`,
    "</div>",
    '<section id="nf-bench" class="not-found-bench" aria-label="Missing page print failure schematic">',
    renderPrinterSvg(displayPath),
    '<dl class="not-found-mobile-specs">',
    "<div><dt>Tolerance</dt><dd>0.00 ± 1 page</dd></div>",
    "<div><dt>Infill</dt><dd>0% · 0.0 g</dd></div>",
    '<div><dt>Status</dt><dd id="nf-mobile-status">Printing… 99%</dd></div>',
    "</dl>",
    '<div id="nf-controls" class="not-found-controls" hidden>',
    '<p id="nf-diag" class="not-found-diag" role="status" aria-live="polite">Extruding straight into thin air.</p>',
    '<div class="not-found-bar">',
    '<label class="not-found-slider" for="nf-z-offset">',
    '<span class="not-found-slider-head"><span>Z-offset</span><span id="nf-z-value" class="not-found-slider-value">+0.80 mm</span></span>',
    '<input id="nf-z-offset" type="range" min="-0.40" max="2.00" step="0.05" value="0.80">',
    "</label>",
    '<div class="not-found-actions">',
    '<button id="nf-probe-btn" class="blueprint-sim-btn" type="button">Probe bed</button>',
    '<button id="nf-yank-btn" class="blueprint-sim-btn" type="button">Yank spaghetti</button>',
    "</div>",
    "</div>",
    "</div>",
    "</section>",
    `<script>${buildInteractiveScript()}</script>`,
    '<nav class="not-found-routes" aria-label="Working pages">',
    "<p>Try somewhere that actually printed:</p>",
    "<ul>",
    ...escapeLinks.map(
      ([href, label]) =>
        `<li><a href="${escapeAttribute(href)}">${escapeHtml(label)}</a></li>`
    ),
    "</ul>",
    "</nav>",
    "</main>",
    `<footer><p><a href="${researchPath}">${escapeHtml(readerCredit)}</a></p></footer>`,
    "</div>",
    "</body>",
    "</html>",
  ].join("\n");
};

export const renderNotFoundResponse = (
  path: string,
  assets: NotFoundDocumentAssets
) =>
  Effect.sync(
    () =>
      new Response(renderNotFoundHtml(path, assets), {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex",
        },
      })
  );
