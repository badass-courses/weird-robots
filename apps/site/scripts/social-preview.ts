import { DomUtils } from "htmlparser2";
import type { parseDocument } from "htmlparser2";

import type { Channel } from "./page-schema.ts";
import { patternConfidence, patternCreatorCount } from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";

export interface SocialPreview {
  readonly kind: string;
  readonly detail: string;
  readonly art?: string;
  readonly artAlt?: string;
  readonly headline?: string;
  readonly subtitle?: string;
  readonly theme?: "ink" | "paper" | "split";
  readonly artGrid?: readonly string[];
  readonly tierRows?: readonly {
    readonly label: string;
    readonly color: string;
    readonly tiles: readonly string[];
  }[];
}

const blueprintArtPattern =
  /^\/(?:ideas\/blueprints|blueprints|eyeball)\/(?!cardboard-|teardown-template)[^/]+\.svg$/u;

const skippedBlueprintSuffix = /(?:-(?:dark|mobile|a4))\.svg$/u;

const napkinArtPattern =
  /^\/(?:art\/machines|eyeball|parol6|ratcam)\/[^/]+-light\.webp$/u;

const curatedArtGrid = new Map<string, readonly string[]>([
  [
    "/projects/ideas",
    [
      "/ideas/blueprints/crazyflie.svg",
      "/ideas/blueprints/soft-robotics-toolkit.svg",
      "/ideas/blueprints/alohamini.svg",
      "/ideas/blueprints/mjbots-quad-a1.svg",
    ],
  ],
  [
    "/projects",
    [
      "/eyeball/eyeball-quad.svg",
      "/ideas/blueprints/crazyflie.svg",
      "/parol6/napkin-parol6-m3-light.webp",
      "/ideas/blueprints/mjbots-quad-a1.svg",
    ],
  ],
]);

const parol6VideoMilestone = /^\/projects\/parol6\/video-m(?<num>[1-7])$/u;

const detectPageArt = (
  path: string,
  document: ReturnType<typeof parseDocument>
): string | undefined => {
  if (path === "/projects/parol6") {
    return "/parol6/napkin-parol6-m3-light.webp";
  }

  const parol6Video = parol6VideoMilestone.exec(path)?.groups?.num;

  if (parol6Video !== undefined) {
    return `/parol6/napkin-parol6-m${parol6Video}-light.webp`;
  }

  const srcs = DomUtils.getElementsByTagName("img", document.children)
    .map(({ attribs }) => attribs.src ?? "")
    .filter((src) => src.length > 0);

  const blueprint = srcs.find(
    (src) => blueprintArtPattern.test(src) && !skippedBlueprintSuffix.test(src)
  );

  if (blueprint !== undefined) {
    return blueprint;
  }

  return srcs.find((src) => napkinArtPattern.test(src));
};

export const attachPreviewArt = (
  path: string,
  document: ReturnType<typeof parseDocument>,
  preview: SocialPreview
): SocialPreview => {
  if (preview.artGrid !== undefined || preview.tierRows !== undefined) {
    return preview;
  }

  const grid = curatedArtGrid.get(path);

  if (grid !== undefined && preview.art === undefined) {
    return { ...preview, artGrid: grid };
  }

  const art = preview.art ?? detectPageArt(path, document);

  if (art === undefined) {
    return preview;
  }

  const alt =
    preview.artAlt ??
    DomUtils.getElementsByTagName("img", document.children)
      .find(({ attribs }) => attribs.src === art)
      ?.attribs.alt?.trim();

  return alt !== undefined && alt.length > 0
    ? { ...preview, art, artAlt: alt }
    : { ...preview, art };
};

const countLabel = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const milestoneRoute = /^\/projects\/parol6\/(?:video-)?m[1-9](?:-|$)/u;

const projectPreview = (
  path: string,
  title: string,
  document: ReturnType<typeof parseDocument>
): SocialPreview => {
  const milestone = /^M(?<number>[1-9])\b/u.exec(title)?.groups?.number;

  if (milestone !== undefined) {
    return { kind: "PAROL6 project", detail: `Milestone ${milestone}` };
  }

  const links = DomUtils.getElementsByTagName("a", document.children);

  const milestones = new Set(
    links.flatMap(({ attribs }) => {
      const route = attribs.href?.split("#")[0] ?? "";
      const number = /\bm(?<number>[1-9])\b/u.exec(route)?.groups?.number;

      return milestoneRoute.test(route) && number !== undefined ? [number] : [];
    })
  );

  const [heading] = DomUtils.getElementsByTagName("h2", document.children);

  const detail =
    heading === undefined ? "PAROL6 build wiki" : DomUtils.textContent(heading);

  return {
    kind: "Project",
    detail:
      milestones.size === 0
        ? detail
        : countLabel(milestones.size, "linked milestone"),
  };
};

export const socialPreview = (
  path: string,
  title: string,
  document: ReturnType<typeof parseDocument>,
  tags: TagRows,
  channel: Channel | undefined
): SocialPreview => {
  if (path === "/") {
    return {
      kind: "Home",
      detail: "Build projects and YouTube maker research",
    };
  }

  if (path.startsWith("/projects")) {
    return projectPreview(path, title, document);
  }

  if (path === "/gear" || path.startsWith("/gear/")) {
    const summary = DomUtils.getElementsByTagName("p", document.children).find(
      (item) => {
        const text = DomUtils.textContent(item).trim();
        const className = item.attribs.class ?? "";

        return (
          text.length > 0 &&
          !className.includes("gear-meta") &&
          !className.includes("gear-disclosure") &&
          !text.startsWith("Research date:")
        );
      }
    );

    return {
      kind: "Gear",
      detail:
        summary === undefined
          ? "Checked workshop tools, consumables, and stock"
          : DomUtils.textContent(summary).trim(),
    };
  }

  if (channel !== undefined && path.includes("/breakdown/")) {
    return { kind: "Video breakdown", detail: channel.creator };
  }

  if (channel !== undefined) {
    return {
      kind: "Channel",
      detail: `${channel.subs} subscribers · ${channel.found}`,
    };
  }

  if (path.endsWith("/breakdown")) {
    const items = DomUtils.getElementsByTagName("li", document.children);

    const subscribers = items
      .map((item) => DomUtils.textContent(item))
      .find((item) => item.startsWith("Subscribers:"));

    if (subscribers === undefined) {
      throw new Error(`Missing rendered subscriber count for ${path}`);
    }

    return {
      kind: "Channel breakdown",
      detail: subscribers,
    };
  }

  if (
    path.startsWith("/patterns/") &&
    path !== "/patterns/by-creator" &&
    path !== "/patterns/ai-and-hardware"
  ) {
    const pattern = path.slice("/patterns/".length);
    const confidence = patternConfidence(tags, pattern);
    const creators = patternCreatorCount(tags, pattern);

    return {
      kind: "Creation pattern",
      detail: `Confidence: ${confidence} · ${countLabel(creators, "creator")} with video evidence`,
    };
  }

  if (path.startsWith("/glossary/")) {
    const summary = DomUtils.getElementsByTagName("p", document.children).find(
      (item) => {
        const text = DomUtils.textContent(item).trim();

        return text.length > 0 && !text.startsWith("Research date:");
      }
    );

    return {
      kind: "Glossary",
      detail:
        summary === undefined
          ? "Maker research and workshop glossary"
          : DomUtils.textContent(summary).trim(),
    };
  }

  const sections = DomUtils.getElementsByTagName(
    "h2",
    document.children
  ).length;

  const heading = DomUtils.getElementsByTagName("p", document.children).find(
    (item) => !DomUtils.textContent(item).startsWith("Research date:")
  );

  const detail =
    heading === undefined
      ? "YouTube maker research"
      : DomUtils.textContent(heading);

  const kind = path.startsWith("/playbook") ? "Playbook" : "Maker research";

  return {
    kind,
    detail: sections > 0 ? countLabel(sections, "section") : detail,
  };
};
