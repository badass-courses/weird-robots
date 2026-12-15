export const SURFACE = "var(--surface, #ffffff)";

export const INK = "var(--ink, #000000)";

export const MUTED = "var(--text-muted, #5c5f77)";

export const RULE = "var(--rule, #ccd0da)";

export const RULE_STRONG = "var(--rule-strong, #6c6f85)";

export const ACCENT = "var(--accent-text, #c8006e)";

export const FONT =
  "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const SW_HEAVY = 2.5;

export const SW_OUTLINE = 1.75;

export const SW_MED = 1.25;

export const SW_THIN = 0.85;

export const SW_HAIR = 0.6;

export const DASH_CENTRE = "12 4 2.5 4";

export const DASH_HIDDEN = "6 4";

export const DASH_FINE = "4 3";

export const DASH_TRACE = "3 3";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface SegmentDistance {
  readonly distance: number;
  readonly closest: Point;
}

export const clamp = (v: number, lo: number, hi: number): number => {
  if (!Number.isFinite(v)) {
    return lo;
  }

  if (v < lo) {
    return lo;
  }

  if (v > hi) {
    return hi;
  }

  return v;
};

export const finiteOr = (v: number | undefined, fallback: number): number =>
  v !== undefined && Number.isFinite(v) ? v : fallback;

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

export const radToDeg = (rad: number): number => (rad * 180) / Math.PI;

export const dist = (a: Point, b: Point): number =>
  Math.hypot(b.x - a.x, b.y - a.y);

export const num = (v: number, decimals = 1): string => {
  const safe = Number.isFinite(v) ? v : 0;
  const rounded = safe.toFixed(decimals);

  return rounded === `-0.${"0".repeat(decimals)}` || rounded === "-0"
    ? (0).toFixed(decimals)
    : rounded;
};

export const signedNum = (v: number, decimals = 1): string => {
  const safe = Number.isFinite(v) ? v : 0;
  const eps = 0.5 * 10 ** -decimals;

  if (Math.abs(safe) < eps) {
    return (0).toFixed(decimals);
  }

  return `${safe > 0 ? "+" : ""}${safe.toFixed(decimals)}`;
};

export const esc = (s: string): string =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

export const polar = (
  cx: number,
  cy: number,
  r: number,
  deg: number
): Point => {
  const rad = degToRad(deg);

  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
};

export const circleIntersections = (
  p0: Point,
  r0: number,
  p1: Point,
  r1: number
): readonly Point[] => {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const d = Math.hypot(dx, dy);

  if (d < 1e-12) {
    return [];
  }

  if (d > r0 + r1 + 1e-9 || d < Math.abs(r0 - r1) - 1e-9) {
    return [];
  }

  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h2 = Math.max(r0 * r0 - a * a, 0);
  const h = Math.sqrt(h2);
  const mx = p0.x + (a * dx) / d;
  const my = p0.y + (a * dy) / d;
  const rx = (-dy * h) / d;
  const ry = (dx * h) / d;

  if (h < 1e-12) {
    return [{ x: mx, y: my }];
  }

  return [
    { x: mx + rx, y: my + ry },
    { x: mx - rx, y: my - ry },
  ];
};

export const pointToSegmentDistance = (
  p: Point,
  a: Point,
  b: Point
): SegmentDistance => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;

  if (l2 < 1e-12) {
    return { distance: dist(p, a), closest: a };
  }

  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / l2, 0, 1);
  const closest: Point = { x: a.x + t * vx, y: a.y + t * vy };

  return { distance: dist(p, closest), closest };
};

export interface DefIds {
  readonly hatch45: string;
  readonly hatch135: string;
  readonly xhatch: string;
  readonly hatchAccent: string;
  readonly hatchFault: string;
  readonly grid: string;
  readonly arrow: string;
  readonly arrowMuted: string;
  readonly arrowAccent: string;
  readonly tick: string;
  readonly tickAccent: string;
}

export const defIdsFor = (suffix: string): DefIds => ({
  hatch45: `bp-hatch-${suffix}`,
  hatch135: `bp-hatch135-${suffix}`,
  xhatch: `bp-xhatch-${suffix}`,
  hatchAccent: `bp-hatch-accent-${suffix}`,
  hatchFault: `bp-hatch-fault-${suffix}`,
  grid: `bp-grid-${suffix}`,
  arrow: `bp-arrow-${suffix}`,
  arrowMuted: `bp-arrow-muted-${suffix}`,
  arrowAccent: `bp-arrow-accent-${suffix}`,
  tick: `bp-tick-${suffix}`,
  tickAccent: `bp-tick-accent-${suffix}`,
});

export const defsBlock = (ids: DefIds): string =>
  [
    "<defs>",
    `<pattern id="${ids.hatch45}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="${INK}" stroke-width="0.8"/></pattern>`,
    `<pattern id="${ids.hatch135}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="7" stroke="${INK}" stroke-width="0.8"/></pattern>`,
    `<pattern id="${ids.xhatch}" width="5.5" height="5.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 V5.5 M0,0 H5.5" fill="none" stroke="${INK}" stroke-width="0.65"/></pattern>`,
    `<pattern id="${ids.hatchAccent}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${ACCENT}" stroke-width="1.05"/><line x1="3" y1="0" x2="3" y2="6" stroke="${INK}" stroke-width="0.55" stroke-dasharray="2 2"/></pattern>`,
    `<pattern id="${ids.hatchFault}" width="5.5" height="5.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5.5" stroke="${ACCENT}" stroke-width="1.25"/><line x1="0" y1="0" x2="5.5" y2="0" stroke="${INK}" stroke-width="0.85"/></pattern>`,
    `<pattern id="${ids.grid}" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20,0 L0,0 0,20" fill="none" stroke="${RULE}" stroke-width="0.45"/></pattern>`,
    `<marker id="${ids.arrow}" viewBox="0 0 8 6" refX="7.4" refY="3" markerWidth="7" markerHeight="5.2" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="${INK}"/></marker>`,
    `<marker id="${ids.arrowMuted}" viewBox="0 0 8 6" refX="7.4" refY="3" markerWidth="7" markerHeight="5.2" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="${MUTED}"/></marker>`,
    `<marker id="${ids.arrowAccent}" viewBox="0 0 8 6" refX="7.4" refY="3" markerWidth="7" markerHeight="5.2" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="${ACCENT}"/></marker>`,
    `<marker id="${ids.tick}" viewBox="0 0 8 6" refX="7.4" refY="3" markerWidth="9" markerHeight="6.8" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0.9 L8,3 L0,5.1 Z" fill="${INK}"/></marker>`,
    `<marker id="${ids.tickAccent}" viewBox="0 0 8 6" refX="7.4" refY="3" markerWidth="9" markerHeight="6.8" markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0,0.9 L8,3 L0,5.1 Z" fill="${ACCENT}"/></marker>`,
    "</defs>",
  ].join("\n");

export const svgText = (
  x: number,
  y: number,
  text: string,
  opts?: {
    readonly size?: number | undefined;
    readonly weight?: number | undefined;
    readonly anchor?: "start" | "middle" | "end" | undefined;
    readonly fill?: string | undefined;
    readonly italic?: boolean | undefined;
    readonly letterSpacing?: number | undefined;
  }
): string => {
  const size = opts?.size ?? 10;
  const weight = opts?.weight ?? 400;
  const anchor = opts?.anchor ?? "start";
  const fill = opts?.fill ?? INK;
  const italic = opts?.italic === true ? ' font-style="italic"' : "";

  const ls =
    opts?.letterSpacing === undefined
      ? ""
      : ` letter-spacing="${num(opts.letterSpacing, 2)}"`;

  return `<text x="${num(x)}" y="${num(y)}" font-family="${FONT}" font-size="${num(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${italic}${ls}>${esc(text)}</text>`;
};

export const svgLine = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts?: {
    readonly sw?: number | undefined;
    readonly stroke?: string | undefined;
    readonly dash?: string | undefined;
    readonly cap?: "butt" | "round" | "square" | undefined;
    readonly markerStart?: string | undefined;
    readonly markerEnd?: string | undefined;
  }
): string => {
  const sw = opts?.sw ?? SW_OUTLINE;
  const stroke = opts?.stroke ?? INK;
  const da = opts?.dash === undefined ? "" : ` stroke-dasharray="${opts.dash}"`;

  const lc =
    opts?.cap === undefined || opts.cap === "butt"
      ? ""
      : ` stroke-linecap="${opts.cap}"`;

  const ms =
    opts?.markerStart === undefined
      ? ""
      : ` marker-start="url(#${opts.markerStart})"`;

  const me =
    opts?.markerEnd === undefined
      ? ""
      : ` marker-end="url(#${opts.markerEnd})"`;

  return `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${stroke}" stroke-width="${num(sw, 2)}"${da}${lc}${ms}${me}/>`;
};

export const svgPath = (
  d: string,
  opts?: {
    readonly sw?: number | undefined;
    readonly fill?: string | undefined;
    readonly stroke?: string | undefined;
    readonly dash?: string | undefined;
    readonly linejoin?: "miter" | "round" | "bevel" | undefined;
    readonly linecap?: "butt" | "round" | "square" | undefined;
    readonly markerStart?: string | undefined;
    readonly markerEnd?: string | undefined;
    readonly fillRule?: "evenodd" | "nonzero" | undefined;
  }
): string => {
  const sw = opts?.sw ?? SW_OUTLINE;
  const fill = opts?.fill ?? "none";
  const stroke = opts?.stroke ?? INK;
  const da = opts?.dash === undefined ? "" : ` stroke-dasharray="${opts.dash}"`;

  const lj =
    opts?.linejoin === undefined ? "" : ` stroke-linejoin="${opts.linejoin}"`;

  const lc =
    opts?.linecap === undefined ? "" : ` stroke-linecap="${opts.linecap}"`;

  const ms =
    opts?.markerStart === undefined
      ? ""
      : ` marker-start="url(#${opts.markerStart})"`;

  const me =
    opts?.markerEnd === undefined
      ? ""
      : ` marker-end="url(#${opts.markerEnd})"`;

  const fr =
    opts?.fillRule === undefined ? "" : ` fill-rule="${opts.fillRule}"`;

  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${num(sw, 2)}"${da}${lj}${lc}${ms}${me}${fr}/>`;
};

export const svgRect = (
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: {
    readonly sw?: number | undefined;
    readonly fill?: string | undefined;
    readonly stroke?: string | undefined;
    readonly dash?: string | undefined;
    readonly rx?: number | undefined;
  }
): string => {
  const sw = opts?.sw ?? SW_OUTLINE;
  const fill = opts?.fill ?? SURFACE;
  const stroke = opts?.stroke ?? INK;
  const da = opts?.dash === undefined ? "" : ` stroke-dasharray="${opts.dash}"`;
  const rx = opts?.rx === undefined ? "" : ` rx="${num(opts.rx)}"`;

  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${num(sw, 2)}"${da}${rx}/>`;
};

export const svgCircle = (
  cx: number,
  cy: number,
  r: number,
  opts?: {
    readonly sw?: number | undefined;
    readonly fill?: string | undefined;
    readonly stroke?: string | undefined;
    readonly dash?: string | undefined;
  }
): string => {
  const sw = opts?.sw ?? SW_OUTLINE;
  const fill = opts?.fill ?? SURFACE;
  const stroke = opts?.stroke ?? INK;
  const da = opts?.dash === undefined ? "" : ` stroke-dasharray="${opts.dash}"`;

  return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(Math.max(r, 0))}" fill="${fill}" stroke="${stroke}" stroke-width="${num(sw, 2)}"${da}/>`;
};

export const svgBadge = (
  x: number,
  y: number,
  label: string,
  w = 56,
  h = 19,
  opts?: {
    readonly fill?: string;
    readonly textFill?: string;
    readonly size?: number;
  }
): string => {
  const fill = opts?.fill ?? INK;
  const textFill = opts?.textFill ?? SURFACE;
  const size = opts?.size ?? 10;

  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"/>${svgText(
    x + w / 2,
    y + h * 0.72,
    label,
    {
      size,
      weight: 700,
      anchor: "middle",
      fill: textFill,
    }
  )}`;
};

export const blueprintFrame = (opts: {
  readonly w: number;
  readonly h: number;
  readonly ids: DefIds;
  readonly badge: string;
  readonly title: string;
  readonly rightTag: string;
  readonly bottomStrip?: string;
  readonly showGrid?: boolean;
}): string => {
  const { w, h, ids, badge, title, rightTag, bottomStrip } = opts;
  const barY = 48;
  const hasBottom = bottomStrip !== undefined && bottomStrip.length > 0;
  const bottomY = hasBottom ? h - 42 : h - 16;

  const out: string[] = [
    `<rect width="${num(w, 0)}" height="${num(h, 0)}" fill="${SURFACE}"/>`,
  ];

  if (opts.showGrid !== false) {
    out.push(
      `<rect x="16" y="${num(barY)}" width="${num(w - 32)}" height="${num(bottomY - barY)}" fill="url(#${ids.grid})"/>`
    );
  }

  out.push(
    svgRect(8, 8, w - 16, h - 16, {
      sw: SW_THIN,
      fill: "none",
      stroke: RULE_STRONG,
    }),
    svgRect(16, 16, w - 32, h - 32, { sw: 1.9, fill: "none", stroke: INK })
  );

  for (const tx of [w * 0.25, w * 0.5, w * 0.75]) {
    out.push(
      svgLine(tx, 8, tx, 16, { sw: SW_HAIR, stroke: RULE_STRONG }),
      svgLine(tx, h - 16, tx, h - 8, { sw: SW_HAIR, stroke: RULE_STRONG })
    );
  }

  for (const ty of [h * 0.36, h * 0.68]) {
    out.push(
      svgLine(8, ty, 16, ty, { sw: SW_HAIR, stroke: RULE_STRONG }),
      svgLine(w - 16, ty, w - 8, ty, { sw: SW_HAIR, stroke: RULE_STRONG })
    );
  }

  out.push(
    `<rect x="17" y="17" width="${num(w - 34)}" height="${num(barY - 17)}" fill="${SURFACE}"/>`,
    svgLine(16, barY, w - 16, barY, { sw: SW_MED, stroke: INK }),
    svgBadge(26, 22.5, badge, 58, 19, { size: 10 }),
    svgText(94, 35.5, title, { size: 11, weight: 700, fill: INK })
  );

  if (rightTag.length > 0) {
    out.push(
      svgText(w - 26, 35.2, rightTag, {
        size: 9.2,
        weight: 400,
        anchor: "end",
        fill: MUTED,
      })
    );
  }

  if (hasBottom) {
    out.push(
      `<rect x="17" y="${num(bottomY)}" width="${num(w - 34)}" height="${num(h - 17 - bottomY)}" fill="${SURFACE}"/>`,
      svgLine(16, bottomY, w - 16, bottomY, { sw: SW_MED, stroke: INK }),
      svgText(w / 2, bottomY + 17.5, bottomStrip, {
        size: 9.2,
        weight: 700,
        anchor: "middle",
        fill: INK,
      })
    );
  }

  return out.join("\n");
};

export const svgPivot = (
  x: number,
  y: number,
  r = 5.5,
  opts?: { readonly accent?: boolean; readonly crosshair?: number }
): string => {
  const stroke = opts?.accent === true ? ACCENT : INK;
  const ch = opts?.crosshair ?? r + 4;

  return [
    svgLine(x - ch, y, x + ch, y, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgLine(x, y - ch, x, y + ch, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgCircle(x, y, r, { sw: SW_OUTLINE, fill: SURFACE, stroke }),
    svgCircle(x, y, Math.max(1.8, r * 0.38), {
      sw: 0,
      fill: stroke,
      stroke: "none",
    }),
  ].join("\n");
};

export const svgDragHandle = (
  x: number,
  y: number,
  r = 12,
  opts?: { readonly accent?: boolean }
): string => {
  const isAccent = opts?.accent === true;
  const stroke = isAccent ? ACCENT : INK;

  return [
    svgCircle(x, y, r, { sw: 1.15, fill: "none", stroke, dash: "3 2.5" }),
    svgCircle(x, y, r - 4, {
      sw: SW_THIN,
      fill: "none",
      stroke: isAccent ? ACCENT : RULE_STRONG,
    }),
    svgCircle(x, y, 4.2, { sw: SW_OUTLINE, fill: SURFACE, stroke }),
    svgCircle(x, y, 1.8, { sw: 0, fill: stroke, stroke: "none" }),
  ].join("\n");
};

export const svgHDim = (
  x1: number,
  x2: number,
  y: number,
  extFromY: number,
  label: string,
  tickId: string,
  opts?: {
    readonly size?: number;
    readonly stroke?: string;
    readonly above?: boolean;
  }
): string => {
  const lx1 = Math.min(x1, x2);
  const lx2 = Math.max(x1, x2);
  const size = opts?.size ?? 9.5;
  const stroke = opts?.stroke ?? INK;
  const dirY = y < extFromY ? -1 : 1;
  const extStart = extFromY + dirY * 4;
  const extEnd = y + dirY * 5;
  const mx = (lx1 + lx2) / 2;
  const tw = label.length * size * 0.62 + 10;
  const isAbove = opts?.above === true;
  const ty = isAbove ? y - 5.5 : y + 3.4;

  const out: string[] = [
    svgLine(lx1, extStart, lx1, extEnd, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgLine(lx2, extStart, lx2, extEnd, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgLine(lx1, y, lx2, y, {
      sw: SW_THIN,
      stroke,
      markerStart: tickId,
      markerEnd: tickId,
    }),
  ];

  if (!isAbove) {
    out.push(
      `<rect x="${num(mx - tw / 2)}" y="${num(y - size * 0.65)}" width="${num(tw)}" height="${num(size * 1.25)}" fill="${SURFACE}"/>`
    );
  }

  out.push(
    svgText(mx, ty, label, {
      size,
      weight: 700,
      anchor: "middle",
      fill: stroke,
    })
  );

  return out.join("\n");
};

export const svgVDim = (
  x: number,
  y1: number,
  y2: number,
  extFromX: number,
  label: string,
  tickId: string,
  opts?: { readonly size?: number; readonly stroke?: string }
): string => {
  const ly1 = Math.min(y1, y2);
  const ly2 = Math.max(y1, y2);
  const size = opts?.size ?? 9.5;
  const stroke = opts?.stroke ?? INK;
  const dirX = x < extFromX ? -1 : 1;
  const extStart = extFromX + dirX * 4;
  const extEnd = x + dirX * 5;
  const my = (ly1 + ly2) / 2;
  const tw = label.length * size * 0.62 + 8;

  return [
    svgLine(extStart, ly1, extEnd, ly1, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgLine(extStart, ly2, extEnd, ly2, { sw: SW_HAIR, stroke: RULE_STRONG }),
    svgLine(x, ly1, x, ly2, {
      sw: SW_THIN,
      stroke,
      markerStart: tickId,
      markerEnd: tickId,
    }),
    `<rect x="${num(x - tw / 2)}" y="${num(my - size * 0.65)}" width="${num(tw)}" height="${num(size * 1.25)}" fill="${SURFACE}"/>`,
    svgText(x, my + 3.4, label, {
      size,
      weight: 700,
      anchor: "middle",
      fill: stroke,
    }),
  ].join("\n");
};

export const svgLeader = (
  tx: number,
  ty: number,
  ex: number,
  ey: number,
  shelf: number,
  lines: readonly {
    readonly text: string;
    readonly size?: number;
    readonly weight?: number;
    readonly fill?: string;
    readonly italic?: boolean;
  }[],
  opts?: { readonly lineStep?: number; readonly stroke?: string }
): string => {
  const stroke = opts?.stroke ?? INK;
  const lineStep = opts?.lineStep ?? 13.5;
  const anchor = shelf >= 0 ? "start" : "end";
  const sx = ex + shelf;
  const txOff = shelf >= 0 ? 5.5 : -5.5;

  const out: string[] = [
    svgCircle(tx, ty, 2.2, { sw: 0, fill: stroke, stroke: "none" }),
    svgPath(`M${num(tx)},${num(ty)} L${num(ex)},${num(ey)} H${num(sx)}`, {
      sw: SW_THIN,
      fill: "none",
      stroke,
    }),
  ];

  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i];

    if (ln === undefined) {
      continue;
    }

    out.push(
      svgText(sx + txOff, ey + 3.4 + i * lineStep, ln.text, {
        size: ln.size ?? 9.5,
        weight: ln.weight ?? 400,
        anchor,
        fill: ln.fill ?? stroke,
        italic: ln.italic,
      })
    );
  }

  return out.join("\n");
};

export const svgSquareLink = (
  a: Point,
  b: Point,
  width: number,
  opts?: {
    readonly fill?: string;
    readonly stroke?: string;
    readonly sw?: number;
    readonly dash?: string;
    readonly overhang?: number;
  }
): string => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);

  if (len < 1e-6) {
    return "";
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const hw = width / 2;
  const ov = opts?.overhang ?? hw;
  const sx = a.x - ux * ov;
  const sy = a.y - uy * ov;
  const ex = b.x + ux * ov;
  const ey = b.y + uy * ov;

  const pts: readonly Point[] = [
    { x: sx + nx * hw, y: sy + ny * hw },
    { x: ex + nx * hw, y: ey + ny * hw },
    { x: ex - nx * hw, y: ey - ny * hw },
    { x: sx - nx * hw, y: sy - ny * hw },
  ];

  const d = `M${pts.map((p) => `${num(p.x)},${num(p.y)}`).join(" L")} Z`;

  return svgPath(d, {
    sw: opts?.sw ?? SW_OUTLINE,
    fill: opts?.fill ?? SURFACE,
    stroke: opts?.stroke ?? INK,
    dash: opts?.dash,
    linejoin: "miter",
  });
};

export const annularArcPath = (
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  aStartDeg: number,
  aEndDeg: number
): string => {
  const sweepDeg = (((aEndDeg - aStartDeg) % 360) + 360) % 360;
  const large = sweepDeg > 180 ? 1 : 0;
  const o0 = polar(cx, cy, rOut, aStartDeg);
  const o1 = polar(cx, cy, rOut, aEndDeg);
  const i1 = polar(cx, cy, rIn, aEndDeg);
  const i0 = polar(cx, cy, rIn, aStartDeg);

  return (
    `M${num(o0.x)},${num(o0.y)} ` +
    `A${num(rOut)},${num(rOut)} 0 ${large} 0 ${num(o1.x)},${num(o1.y)} ` +
    `L${num(i1.x)},${num(i1.y)} ` +
    `A${num(rIn)},${num(rIn)} 0 ${large} 1 ${num(i0.x)},${num(i0.y)} Z`
  );
};

export const circularArcPath = (
  cx: number,
  cy: number,
  r: number,
  aStartDeg: number,
  aEndDeg: number,
  ccw = true
): string => {
  const sweepDeg = ccw
    ? (((aEndDeg - aStartDeg) % 360) + 360) % 360
    : (((aStartDeg - aEndDeg) % 360) + 360) % 360;

  const large = sweepDeg > 180 ? 1 : 0;
  const sweepFlag = ccw ? 0 : 1;
  const p0 = polar(cx, cy, r, aStartDeg);
  const p1 = polar(cx, cy, r, aEndDeg);

  return `M${num(p0.x)},${num(p0.y)} A${num(r)},${num(r)} 0 ${large} ${sweepFlag} ${num(p1.x)},${num(p1.y)}`;
};

export const svgGroundStrip = (
  x: number,
  y: number,
  w: number,
  h: number,
  hatchId: string,
  topEdgeOnly = false
): string => {
  const out = [
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${SURFACE}"/>`,
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="url(#${hatchId})"/>`,
  ];

  if (topEdgeOnly) {
    out.push(svgLine(x, y, x + w, y, { sw: SW_OUTLINE, stroke: INK }));
  } else {
    out.push(svgRect(x, y, w, h, { sw: SW_MED, fill: "none", stroke: INK }));
  }

  return out.join("\n");
};

export const svgImpactCross = (
  x: number,
  y: number,
  arm = 5.5,
  opts?: { readonly ring?: boolean }
): string => {
  const out: string[] = [
    svgCircle(x, y, arm + 2.4, { sw: 0, fill: SURFACE, stroke: "none" }),
  ];

  if (opts?.ring !== false) {
    out.push(
      svgCircle(x, y, arm + 2.4, {
        sw: 1.25,
        fill: "none",
        stroke: INK,
        dash: "3 2",
      })
    );
  }

  out.push(
    svgLine(x - arm, y - arm, x + arm, y + arm, {
      sw: 3.1,
      stroke: INK,
      cap: "square",
    }),
    svgLine(x - arm, y + arm, x + arm, y - arm, {
      sw: 3.1,
      stroke: INK,
      cap: "square",
    }),
    svgLine(x - arm, y - arm, x + arm, y + arm, {
      sw: 1.8,
      stroke: ACCENT,
      cap: "square",
    }),
    svgLine(x - arm, y + arm, x + arm, y - arm, {
      sw: 1.8,
      stroke: ACCENT,
      cap: "square",
    })
  );

  return out.join("\n");
};

interface DragHintCoords {
  readonly rx: number;
  readonly textX: number;
}

const dragHintAnchorCoords = (
  x: number,
  w: number,
  anchor: "start" | "middle" | "end"
): DragHintCoords => {
  if (anchor === "middle") {
    return { rx: x - w / 2, textX: x };
  }

  if (anchor === "end") {
    return { rx: x - w, textX: x - 6 };
  }

  return { rx: x, textX: x + 6 };
};

export const svgDragHint = (
  x: number,
  y: number,
  label: string,
  opts?: {
    readonly anchor?: "start" | "middle" | "end";
    readonly accent?: boolean;
    readonly size?: number;
  }
): string => {
  const size = Math.max(opts?.size ?? 9.5, 9.5);
  const anchor = opts?.anchor ?? "middle";
  const w = Math.ceil(label.length * size * 0.63 + 12);
  const h = 15.5;
  const { rx, textX } = dragHintAnchorCoords(x, w, anchor);
  const ry = y - 11.2;
  const isAccent = opts?.accent === true;
  const stroke = isAccent ? ACCENT : INK;

  return [
    svgRect(rx, ry, w, h, { sw: SW_THIN, fill: SURFACE, stroke }),
    svgText(textX, y, label, {
      size,
      weight: 700,
      anchor,
      fill: stroke,
    }),
  ].join("\n");
};

export const svgSpecBox = (
  x: number,
  y: number,
  w: number,
  header: string,
  rows: readonly {
    readonly text: string;
    readonly bold?: boolean;
    readonly fill?: string;
  }[],
  opts?: { readonly accentHeader?: boolean; readonly rowStep?: number }
): string => {
  const rowStep = opts?.rowStep ?? 15.5;
  const hdrH = 20;
  const bodyH = rows.length * rowStep + 12;
  const totalH = hdrH + bodyH;
  const isFault = opts?.accentHeader === true;
  const hdrFill = isFault ? ACCENT : INK;

  const hdrLabel =
    isFault && !header.startsWith("[!]") ? `[!] ${header}` : header;

  const out: string[] = [
    svgRect(x, y, w, totalH, {
      sw: isFault ? SW_OUTLINE : SW_MED,
      fill: SURFACE,
      stroke: isFault ? ACCENT : INK,
    }),
  ];

  if (isFault) {
    out.push(
      svgRect(x + 2.5, y + hdrH + 2.5, w - 5, bodyH - 5, {
        sw: SW_HAIR,
        fill: "none",
        stroke: INK,
        dash: "4 2.5",
      })
    );
  }

  out.push(
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(hdrH)}" fill="${hdrFill}"/>`,
    svgText(x + 8, y + 13.8, hdrLabel, {
      size: 9.5,
      weight: 700,
      fill: SURFACE,
    })
  );

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];

    if (r === undefined) {
      continue;
    }

    out.push(
      svgText(x + 8, y + hdrH + 15.5 + i * rowStep, r.text, {
        size: 9.2,
        weight: r.bold === true ? 700 : 400,
        fill: r.fill ?? INK,
      })
    );
  }

  return out.join("\n");
};
