import { channelPath } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import type { VideoSnapshots } from "./pattern-language.ts";
import {
  evidenceUrl,
  patternConfidence,
  patternCreatorCount,
  patternLink,
} from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";
import type { WatchRow } from "./watch-data.ts";

export const creatorView = "/patterns/by-creator";

export const patternView = "/patterns/by-pattern";

const field = "ai-and-hardware";

const levels = ["video", "channel"] as const;

interface Pattern {
  readonly slug: string;
  readonly title: string;
}

interface AuthoredRoute {
  readonly path: string;
  readonly title: string;
}

const humanTitle = (title: string) =>
  title.replace(
    /^(?<number>\d+\. )(?<first>[A-Z])(?<rest>.+)$/u,
    (_, number: string, first: string, rest: string) =>
      `${number}${first}${rest.toLowerCase()}`
  );

export const browserCatalog = (pages: readonly AuthoredRoute[]) =>
  pages
    .flatMap(({ path, title }) => {
      const match = /^\/patterns\/(?<slug>[a-z\d-]+)$/u.exec(path)?.groups
        ?.slug;

      return match === undefined
        ? []
        : [{ slug: match, title: humanTitle(title) }];
    })
    .toSorted((a, b) =>
      a.title.localeCompare(b.title, "en", { numeric: true })
    );

const html = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const countLabel = (count: number, item: string) =>
  `${count} ${item}${count === 1 ? "" : "s"}`;

const anchor = (label: string, href: string) =>
  `<a href="${html(href)}">${html(label)}</a>`;

const viewTabs = (current: string) => {
  const tab = (path: string, label: string) =>
    `<a href="${path}"${path === current ? ' aria-current="page"' : ""}>${label}</a>`;

  return `<nav class="pattern-tabs" aria-label="Pattern browser views">${tab(creatorView, "By creator")}${tab(patternView, "By pattern")}</nav>`;
};

const filterOption = (value: string, title: string) =>
  `<option value="${html(value)}">${html(title)}</option>`;

const toolbar = (patterns: readonly Pattern[]) =>
  `<div class="pattern-filters"><label>Pattern or field<select id="pattern-filter" name="pattern" autocomplete="off">${filterOption("all", "All patterns and fields")}${patterns.map(({ slug, title }) => filterOption(slug, title)).join("")}</select></label><label>Evidence level<select id="evidence-filter" name="evidence" autocomplete="off">${filterOption("all", "All evidence")}${filterOption("video", "Video evidence")}${filterOption("channel", "Channel evidence")}</select></label></div>`;

const caveat =
  "Open a chip to see the evidence from the [channel roster](/channels). No chip means no evidence recorded here, not that the creator never uses the pattern.";

const limits = [
  "## Hypotheses and limits",
  "Chips count distinct uploads or channel evidence records, not repeated tags for the same upload. Card totals describe all recorded evidence, even when a filter hides some chips.",
  "[Comments to build](/patterns/comments-to-build) and [Numbered build mailbag](/patterns/numbered-build-mailbag) have leads, not positive tags. [Shorts to long-form](/patterns/shorts) was not measured. [AI and hardware](/patterns/ai-and-hardware) is a subject field, not a creation pattern.",
];

const sourcesFor = (rows: TagRows, labels: ReadonlyMap<string, string>) => {
  const sources = new Map<string, string>();

  for (const row of rows) {
    if (row.video === null) {
      const url = `/channels/${row.channel}/breakdown#channel-tags`;
      sources.set(
        `${url}\n${row.quote}`,
        anchor(`Channel evidence: “${row.quote}”`, url)
      );
    } else {
      const label = labels.get(row.video);

      if (label === undefined) {
        throw new Error(`Missing public title for tagged upload ${row.video}`);
      }

      const url = evidenceUrl(row.video, row.at);
      sources.set(
        url,
        anchor(`${label}${row.at === null ? "" : ` at ${row.at}`}`, url)
      );
    }
  }

  return [...sources.values()].map((source) => `<li>${source}</li>`).join("");
};

const chip = (
  pattern: string,
  label: string,
  confidence: string,
  rows: TagRows,
  titles: ReadonlyMap<string, string>,
  creatorSlug?: string
) => {
  if (rows.length === 0) {
    return "";
  }

  const evidence = levels.filter((level) =>
    rows.some((row) => row.level === level)
  );

  const videoCount = new Set(
    rows.flatMap(({ video }) => (video === null ? [] : [video]))
  ).size;

  const channelCount = rows.filter(({ level }) => level === "channel").length;

  const counts = [
    videoCount === 0 ? "" : countLabel(videoCount, "video"),
    channelCount === 0 ? "" : countLabel(channelCount, "channel record"),
  ]
    .filter(Boolean)
    .join(" · ");

  return `<details class="evidence-chip" data-pattern="${pattern}" data-evidence="${evidence.join(" ")}"><summary${creatorSlug === undefined ? "" : ` data-channel="${creatorSlug}"`}><span>${html(label)}</span> <small>· ${html(confidence)} · ${counts}</small></summary><ul>${sourcesFor(rows, titles)}</ul></details>`;
};

const confidenceLabel = (tags: TagRows, slug: string) =>
  slug === field ? "Subject field" : patternConfidence(tags, slug);

const channelAvatar = (channel: Channel, size: number) =>
  channel.avatar === undefined
    ? ""
    : `<img class="channel-avatar" src="${html(channel.avatar)}" alt="${html(channel.creator)} avatar" width="${size}" height="${size}" loading="lazy">`;

const card = (
  title: string,
  url: string,
  annotation: string,
  evidence: string,
  pattern?: string,
  avatar = ""
) =>
  `<section class="pattern-card"${pattern === undefined ? "" : ` data-pattern="${pattern}"`}><h2>${avatar}${anchor(title, url)}</h2><p class="pattern-count">${html(annotation)}</p>${evidence === "" ? '<p class="empty-evidence">No supporting evidence recorded.</p>' : `<div class="evidence-chips">${evidence}</div>`}</section>`;

const browser = (path: string, patterns: readonly Pattern[], cards: string) =>
  `<div class="pattern-browser">${viewTabs(path)}${toolbar(patterns)}<div class="pattern-cards">${cards}<p class="empty-filter">No entries match these filters. Try another pattern or evidence level.</p></div></div>`;

export const creatorPatternPages = (
  channels: readonly Channel[],
  tags: TagRows,
  catalog: readonly Pattern[],
  watch: readonly WatchRow[],
  snapshots: VideoSnapshots
) => {
  const titles = new Map([
    ...watch.map(({ id, title }) => [id, title] as const),
    ...Object.entries(snapshots).map(([id, { title }]) => [id, title] as const),
  ]);

  const byCreator = channels
    .map((channel) => {
      const rows = tags.filter(({ channel: slug }) => slug === channel.slug);

      const count = new Set(
        rows
          .filter(({ pattern }) => pattern !== field)
          .map(({ pattern }) => pattern)
      ).size;

      const evidence = catalog
        .map(({ slug, title }) => ({
          slug,
          title,
          tagged: rows.filter(({ pattern }) => pattern === slug),
        }))
        .toSorted((a, b) => b.tagged.length - a.tagged.length)
        .map(({ slug, title, tagged }) =>
          chip(slug, title, confidenceLabel(tags, slug), tagged, titles)
        )
        .join("");

      const fields = rows.some(({ pattern }) => pattern === field)
        ? " · 1 subject field"
        : "";

      return {
        channel,
        count,
        markup: card(
          channel.creator,
          `${channelPath(channel)}/breakdown`,
          `${countLabel(count, "pattern")}${fields}`,
          evidence,
          undefined,
          channelAvatar(channel, 36)
        ),
      };
    })
    .toSorted(
      (a, b) =>
        b.count - a.count ||
        a.channel.creator.localeCompare(b.channel.creator, "en")
    );

  const byPattern = catalog.map(({ slug, title }) => {
    const rows = tags.filter(({ pattern }) => pattern === slug);
    const creators = new Set(rows.map(({ channel }) => channel)).size;
    const supporting = patternCreatorCount(tags, slug);
    const count = countLabel(creators, "creator");

    const confidence =
      slug === field
        ? `Subject field · ${count}`
        : `Confidence: ${patternConfidence(tags, slug)} · ${count} (${supporting} with video evidence)`;

    const evidence = channels
      .toSorted((a, b) => a.creator.localeCompare(b.creator, "en"))
      .map((channel) =>
        chip(
          slug,
          channel.creator,
          confidenceLabel(tags, slug),
          rows.filter((tag) => tag.channel === channel.slug),
          titles,
          channel.slug
        )
      )
      .join("");

    return card(title, patternLink(slug), confidence, evidence, slug);
  });

  return [
    {
      path: creatorView,
      title: "Who uses which pattern",
      cards: byCreator.map(({ markup }) => markup).join(""),
    },
    {
      path: patternView,
      title: "Creation patterns by evidence",
      cards: byPattern.join(""),
    },
  ].map(({ path, title, cards }) => ({
    path,
    title,
    found: "Nov 24, 2026",
    verbatim: true,
    preview: {
      kind: path === creatorView ? "By creator" : "By pattern",
      detail: `${countLabel(catalog.filter(({ slug }) => slug !== field).length, "pattern")} · ${countLabel(channels.length, "roster creator")}`,
    },
    body: [caveat, browser(path, catalog, cards), ...limits].join("\n\n"),
  }));
};

export const browserFiltersCss = (patterns: readonly Pattern[]) =>
  ["all", ...patterns.map(({ slug }) => slug)]
    .flatMap((pattern) =>
      ["all", ...levels].flatMap((level) => {
        if (pattern === "all" && level === "all") {
          return [];
        }

        const scope = `.pattern-browser:has(#pattern-filter option[value="${pattern}"]:checked):has(#evidence-filter option[value="${level}"]:checked)`;

        const matching = [
          ".evidence-chip",
          pattern === "all" ? "" : `[data-pattern="${pattern}"]`,
          level === "all" ? "" : `[data-evidence~="${level}"]`,
        ].join("");

        const cardMatch =
          level === "all" && pattern !== "all"
            ? `[data-pattern="${pattern}"]`
            : "";

        const noMatch =
          cardMatch === "" ? matching : `${matching},.pattern-card${cardMatch}`;

        const hideCard = cardMatch === "" ? "" : `:not(${cardMatch})`;

        return [
          `${scope} .pattern-card${hideCard}:not(:has(${matching})),${scope} .evidence-chip:not(${matching}) { display: none; }`,
          `${scope}:not(:has(${noMatch})) .empty-filter { display: block; }`,
        ];
      })
    )
    .join("\n");
