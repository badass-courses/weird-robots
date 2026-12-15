import { Resvg } from "@resvg/resvg-js";

import { ogHeight, ogWidth, siteHost } from "../src/social.ts";
import type { Edition, OgPage } from "./og-direction.ts";

export interface CardArt {
  readonly dataUri: string;
  readonly width: number;
  readonly height: number;
}

const paper = "#f4f1ea";

const ink = "#181825";

const pink = "#ff168a";

const mono = "JetBrains Mono";

const margin = 48;

const fonts = new URL("../assets/fonts/", import.meta.url);

const files = (names: string[]) =>
  names.map((name) => new URL(`${name}.ttf`, fonts).pathname);

const display = files(["Inter-ExtraBold", "Inter-Medium"]);

export const typewriter = files([
  "JetBrainsMono-Regular",
  "JetBrainsMono-Bold",
]);

const xml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const letters = (
  line: string,
  x: number,
  y: number,
  size: number,
  bold: boolean
) =>
  `<text font-family="Inter" font-weight="${bold ? 800 : 500}" font-size="${size}" letter-spacing="${bold ? -0.025 * size : 0}" x="${x}" y="${y}">${xml(line)}</text>`;

const fixed = (
  line: string,
  x: number,
  y: number,
  size: number,
  anchor = "start"
) =>
  `<text font-family="${mono}" font-size="${size}" font-weight="700" text-anchor="${anchor}" x="${x}" y="${y}">${xml(line)}</text>`;

const svg = (body: string, width = ogWidth, height = ogHeight) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">${body}</svg>`;

const widths = new Map<string, number>();

const widthOf = (line: string, bold: boolean) => {
  const key = (bold ? "h" : "p") + line;
  const cached = widths.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const bounds = new Resvg(
    svg(letters(line, 20, 120, 100, bold), 30_000, 180),
    {
      font: { fontFiles: display, loadSystemFonts: false },
    }
  ).getBBox();

  if (bounds === undefined) {
    throw new Error(`No printable glyphs in ${line}`);
  }

  const width = (bounds.x - 20 + bounds.width) / 100;
  widths.set(key, width);

  return width;
};

const wrap = (text: string, max: number, bold: boolean) => {
  const lines: string[] = [];
  let line = "";

  for (const word of text.trim().split(/\s+/u)) {
    const joined = line ? `${line} ${word}` : word;

    if (line && widthOf(joined, bold) > max) {
      lines.push(line);
      line = word;
    } else {
      line = joined;
    }
  }

  if (line) {
    lines.push(line);
  }

  return lines;
};

const fitTitle = (title: string, width: number, maxSize: number) => {
  for (let size = maxSize; size >= 40; size -= 1) {
    const lines = wrap(title, width / size, true);

    if (
      lines.length * size > 350 ||
      lines.some((s) => widthOf(s, true) * size > width)
    ) {
      continue;
    }

    const last = lines.at(-1);
    const prior = lines.at(-2);

    if (
      last !== undefined &&
      prior !== undefined &&
      widthOf(last, true) * size < width * 0.38
    ) {
      const words = prior.split(" ");
      const candidate = `${words.pop()} ${last}`;

      if (
        words.length &&
        widthOf(candidate, true) * size < width &&
        widthOf(words.join(" "), true) > widthOf(last, true)
      ) {
        lines.splice(-2, 2, words.join(" "), candidate);
      }
    }

    return { lines, size };
  }

  throw new Error(
    `Set preview.headline to a shorter, legible title for ${title}`
  );
};

const fitDetail = (detail: string, width: number, height: number) => {
  const sentence =
    detail.length <= 110
      ? detail
      : (detail.split(/(?<=[.?!])\s+(?=[A-Z])/u)[0] ?? detail);

  for (let size = 40; size >= 28; size -= 1) {
    const limit = Math.min(4, Math.floor(height / (size * 1.15)));
    const lines = wrap(sentence, width / size, false);

    if (
      limit > 0 &&
      lines.length <= limit &&
      lines.every((l) => widthOf(l, false) * size <= width)
    ) {
      return { lines, size };
    }
  }

  const size = 30;
  const max = width / size;
  const limit = Math.max(1, Math.min(4, Math.floor(height / (size * 1.15))));
  const lines = wrap(sentence, max, false).slice(0, limit);

  if (lines.some((line) => widthOf(line, false) > max)) {
    throw new Error("Set preview.subtitle to a phrase with shorter words.");
  }

  const last = lines.pop() ?? "";
  const words = last.split(" ");

  while (words.length > 0 && widthOf(`${words.join(" ")}…`, false) > max) {
    words.pop();
  }

  return {
    lines: [...lines, `${words.join(" ").replace(/[\s.,:–—-]+$/u, "")}…`],
    size,
  };
};

const plate = (art: CardArt, x: number, y: number, w: number, h: number) => {
  const factor = Math.min(w / art.width, h / art.height);
  const width = Math.round(art.width * factor);
  const height = Math.round(art.height * factor);

  return `<image x="${Math.round(x + (w - width) / 2)}" y="${Math.round(y + (h - height) / 2)}" width="${width}" height="${height}" xlink:href="${art.dataUri}"/>`;
};

const tag = (label: string, x: number, y: number, round: boolean) => {
  const width = Math.max(140, 42 + label.length * 23);

  const body = round
    ? `<circle r="68" fill="${pink}"/><circle r="59" fill="none" stroke="${ink}" stroke-width="3"/>${fixed(label, 0, 18, 52, "middle")}`
    : `<rect x="${-width / 2}" y="-34" width="${width}" height="68" rx="9" fill="${pink}"/>${fixed(label, 0, 13, 37, "middle")}`;

  return `<g transform="translate(${x} ${y}) rotate(${round ? 10 : -6})" fill="${ink}">${body}</g>`;
};

const tierChart = (
  rows: NonNullable<OgPage["preview"]["tierRows"]>,
  color: string
) => {
  const step = Math.min(56, 375 / rows.length);
  const unit = 320 / Math.max(1, ...rows.map((row) => row.tiles.length));

  return rows
    .map(({ label, tiles }, i) => {
      const y = 244 + step * i;

      return `<g fill="${color}">${fixed(label, 699, y, 30)}
      <rect x="745" y="${y - 21}" width="${unit * tiles.length}" height="22"/>
      ${fixed(String(tiles.length), 1150, y, 28, "end")}
      <path d="M695 ${y + 16}h454" stroke="${color}" opacity=".5"/></g>`;
    })
    .join("");
};

export const layout = (
  page: OgPage,
  edition: Edition,
  art: readonly CardArt[]
) => {
  const { section, heading, detail, stamp, timecode, theme } = edition;
  const foreground = theme === "ink" ? paper : ink;
  const background = theme === "ink" ? ink : paper;
  const split = theme === "split";
  const measure = widthOf(heading, true);
  const short = !split && measure <= 8.6;
  const wide = heading.length > 43;
  const column = wide ? 725 : 621;
  const left = split ? 640 : column;

  const title = fitTitle(
    heading,
    short ? 916 : left,
    short ? Math.min(172, Math.floor(914 / measure)) : 139
  );

  const start = margin + title.size * 0.73;

  const bottom =
    start + (title.lines.length - 1) * title.size + title.size * 0.19;

  const copy = fitDetail(detail, left - 12, 459 - bottom);
  const stampWidth = timecode ? Math.max(140, 42 + stamp.length * 23) : 136;
  const stampX = ogWidth - margin - stampWidth / 2;
  const stampY = timecode || stamp.length > 2 ? 83 : 109;
  const gutter = split ? 730 : left + 83;
  const clearance = timecode ? 132 : 148;
  const artTop = short ? Math.ceil(bottom) + 5 : clearance;
  const area = ogWidth - gutter - 31;
  const artHeight = ogHeight - artTop - 32;
  const width = left;
  const route = siteHost + (page.path === "/" ? "" : page.path);
  const addressSize = Math.min(25, Math.floor(width / (0.61 * route.length)));

  const address =
    addressSize >= 17
      ? route
      : `${siteHost}/${page.path.split("/")[1]}/…/${page.path.split("/").at(-1)}`;

  const subject = page.preview.tierRows
    ? tierChart(page.preview.tierRows, foreground)
    : art
        .map((item, i) =>
          art.length === 1
            ? plate(item, gutter, artTop, area, artHeight)
            : plate(
                item,
                gutter + ((i % 2) * area) / 2,
                artTop + (Math.floor(i / 2) * artHeight) / 2,
                area / 2 - 12,
                artHeight / 2 - 12
              )
        )
        .join("");

  const body = [
    `<rect width="1200" height="630" fill="${background}"/>`,
    split
      ? `<path fill="${ink}" d="M710 0H1200V630H710V370l-18-18 18-18Z"/>`
      : "",
    `<g fill="${foreground}">`,
    ...title.lines.map((line, i) =>
      letters(
        line,
        margin - 3,
        Math.round(start + title.size * i),
        title.size,
        true
      )
    ),
    ...copy.lines.map((line, i) =>
      letters(
        line,
        margin,
        Math.round(bottom + 18 + copy.size * (0.8 + i * 1.15)),
        copy.size,
        false
      )
    ),
    `<path d="M48 492h${width}M48 544h${width}" stroke="${foreground}" stroke-width="1.5" opacity=".62"/>`,
    fixed(
      address,
      margin,
      528,
      Math.min(25, Math.floor(width / (0.61 * address.length)))
    ),
    fixed(
      `[ ${section.number} // ${section.name.toUpperCase()} ]`,
      margin,
      585,
      22
    ),
    "</g>",
    subject,
    tag(stamp, stampX, stampY, !timecode && stamp.length === 2),
  ].join("");

  return { body: svg(body), title, copy };
};

export const renderCard = (body: string) =>
  new Resvg(body, {
    font: { fontFiles: [...display, ...typewriter], loadSystemFonts: false },
  })
    .render()
    .asPng();
