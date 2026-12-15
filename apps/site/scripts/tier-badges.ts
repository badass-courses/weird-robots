import { DomUtils, parseDocument } from "htmlparser2";

import { socialOrigin } from "../src/social.ts";
import type { Channel } from "./page-schema.ts";
import { channelReason, escape, videoReason } from "./tier-board.ts";
import type { Placement, Tier, TierData } from "./tiers.ts";

export type HtmlDocument = ReturnType<typeof parseDocument>;

type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const youtubeId = /^[A-Za-z\d_-]{11}$/u;

const hasClass = (element: Element, name: string) =>
  element.attribs.class?.split(/\s+/u).includes(name) === true;

export const channelSlug = (url: URL, roster: ReadonlyMap<string, string>) => {
  if (url.origin === socialOrigin) {
    const slug = /^\/channels\/(?<slug>[a-z\d-]+)(?:\/breakdown)?\/?$/u.exec(
      url.pathname
    )?.groups?.slug;

    return slug === undefined || !roster.has(slug) ? undefined : slug;
  }

  return [...roster].find(
    ([, source]) => source === `${url.origin}${url.pathname}`
  )?.[0];
};

export const linkedVideo = (url: URL) => {
  if (
    ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)
  ) {
    return url.pathname === "/watch"
      ? (url.searchParams.get("v") ?? undefined)
      : undefined;
  }

  return url.hostname === "youtu.be" ? url.pathname.slice(1) : undefined;
};

const renderBadge = (
  tier: Tier,
  placement: Placement,
  href: string,
  ref: string
) => {
  const markup = `<a class="tier-badge" data-tier-for="${ref}" data-tier="${tier}" href="${href}" aria-label="${placement.joel ? "Joel’s placement" : "Tier"} ${tier}: ${escape(placement.why)}">${tier}</a>`;

  const [element] = DomUtils.getElementsByTagName(
    () => true,
    parseDocument(markup).children
  );

  if (element === undefined) {
    throw new Error(`Could not render tier badge for ${ref}`);
  }

  return element;
};

const tierBadge = (placement: Placement, href: string, ref: string) =>
  placement.tier === null
    ? undefined
    : renderBadge(placement.tier, placement, href, ref);

const append = (target: Element, badge: Element | undefined) => {
  if (badge !== undefined) {
    DomUtils.append(target, badge);
  }
};

export const decorateTiers = (
  document: HtmlDocument,
  route: string,
  data: TierData,
  rows: readonly Channel[]
) => {
  const roster = new Map(rows.map(({ slug, link }) => [slug, link]));

  const channelBadge = (slug: string) => {
    const placement = data.channels[slug];

    if (placement === undefined) {
      throw new Error(`Missing channel tier record for ${slug}`);
    }

    return tierBadge(placement, channelReason(slug), `channel:${slug}`);
  };

  const videoBadge = (id: string) => {
    const placement = data.videos[id] ?? {
      tier: null,
      why: "Outside the comparable watch sample.",
      joel: false,
      inputs: null,
    };

    data.videos[id] = placement;

    return tierBadge(placement, videoReason(id), `video:${id}`);
  };

  for (const link of DomUtils.getElementsByTagName("a", document.children)) {
    const url = URL.parse(link.attribs.href ?? "", socialOrigin);

    if (url === null || hasClass(link, "tier-tile")) {
      continue;
    }

    const slug = channelSlug(url, roster);
    const video = linkedVideo(url);

    if (slug !== undefined) {
      append(link, channelBadge(slug));
    } else if (video !== undefined && youtubeId.test(video)) {
      append(link, videoBadge(video));
    }
  }

  for (const player of DomUtils.getElementsByTagName(
    "video-player",
    document.children
  )) {
    const id = player.attribs["video-id"] ?? "";

    if (player.attribs.provider === "youtube" && youtubeId.test(id)) {
      append(player, videoBadge(id));
    } else if (player.attribs.provider === "mux" && /^[a-z\d]+$/iu.test(id)) {
      append(player, videoBadge(`mux:${id}`));
    }
  }

  for (const summary of DomUtils.getElementsByTagName(
    "summary",
    document.children
  )) {
    const slug = summary.attribs["data-channel"];

    const badge = slug === undefined ? undefined : channelBadge(slug);

    if (badge !== undefined) {
      DomUtils.appendChild(summary, badge);
    }
  }

  const routeSlug = channelSlug(new URL(route, socialOrigin), roster);
  const [heading] = DomUtils.getElementsByTagName("h1", document.children);

  if (routeSlug !== undefined && heading !== undefined) {
    append(heading, channelBadge(routeSlug));
  }
};
