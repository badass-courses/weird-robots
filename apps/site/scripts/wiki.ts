import { implement } from "@rat-stack/capability/implement";
import { backlinksContract } from "@rat-stack/core/contracts";
import { LoreGraph } from "@rat-stack/lore";
import { buildLoreGraph } from "@rat-stack/lore/build";
import { Effect, Schema } from "effect";
import { DomUtils, parseDocument } from "htmlparser2";

import { backlinkContext } from "./backlink-context.ts";
import { channelBody, channelPath, channelTable, literal } from "./channels.ts";
import { violation } from "./content-rule-violation.ts";
import { checkEvidence, evidenceOf } from "./figures.ts";
import {
  glossaryFirstUseWarnings,
  glossaryFirstUseWarningText,
} from "./glossary-first-use.ts";
import { markdownHast, serializeHast } from "./markdown-html.ts";
import type { CodeHighlighter } from "./markdown-html.ts";
import type { Channel } from "./page-schema.ts";
import { Frontmatter } from "./page-schema.ts";
import { patternLibraryPages } from "./pattern-library-pages.ts";
import { libraryProblems, libraryRedirects } from "./pattern-library.ts";
import type { Library } from "./pattern-library.ts";
import { checkPatternTags, renderPatternTags } from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";
import { compileReaderNodes } from "./reader-body-document.ts";
import { attachPreviewArt, socialPreview } from "./social-preview.ts";
import type { SocialPreview } from "./social-preview.ts";
import { contentHeadings, frontmatterData } from "./svx-ast.ts";
import { decorateTiers } from "./tier-badges.ts";
import { tierBoard } from "./tier-board.ts";
import type { TierData } from "./tiers.ts";
import type { WatchRow } from "./watch-data.ts";
import { channelWatch, watchPath } from "./watch-page.ts";

export const seedDate = "Nov 23, 2026";

export const Evidence = Schema.Record(
  Schema.String,
  Schema.Array(Schema.String)
);

export interface SourcePage {
  readonly path: string;
  readonly title: string;
  readonly body: string;
  readonly found?: string;
  readonly verbatim?: boolean;
  readonly preview?: SocialPreview;
}

type ContentSource = readonly [filename: string, body: string];

const readPage = ([filename, body]: ContentSource, path: string) => ({
  path,
  body,
  ...Schema.decodeUnknownSync(Frontmatter)(frontmatterData(body, filename)),
});

export const readWikiPage = (source: ContentSource): SourcePage => {
  const path = `/${source[0].slice(0, -4)}`.replace(/\/index$/u, "");
  const { research, found, ...page } = readPage(source, path);

  return research === false ? page : { ...page, found: found ?? seedDate };
};

const readProjectPage = (source: ContentSource): SourcePage => {
  const [filename] = source;
  const path = `/projects/${filename.slice(0, -4)}`.replace(/\/index$/u, "");

  return readPage(source, filename === "hub.svx" ? "/" : path);
};

const channelPage = (row: Channel): SourcePage => ({
  path: channelPath(row),
  title: row.creator,
  body: channelBody(row),
  found: row.found,
});

const anchorId = (heading: string) =>
  heading
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");

const agentMarker = "<!-- FOR THE AGENT -->";

const ratcamCourseRoutes = new Set([
  "/projects/ratcam",
  "/projects/ratcam/make-him-look-at-you",
  "/projects/ratcam/write-down-who-yours-is",
  "/projects/ratcam/draw-him-flat",
  "/projects/ratcam/build-a-bust",
  "/projects/ratcam/keep-him-himself",
  "/projects/ratcam/give-him-a-room",
  "/projects/ratcam/model-sheet",
]);

const stripFrontmatter = (body: string) =>
  body.replace(/^---\n[\s\S]*?\n---\n/u, "");

const visibleMarkdown = (body: string) => {
  const index = body.indexOf(agentMarker);

  return index === -1 ? body : body.slice(0, index).trimEnd();
};

const firstNonEmpty = (fallback: string, ...values: (string | undefined)[]) => {
  for (const value of values) {
    const trimmed = value?.trim();

    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }

  return fallback;
};

type HtmlElement = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const elementToMarkdown = (
  first: HtmlElement,
  indent: string,
  line: string
): string | null => {
  if (first.name === "nav") {
    return null;
  }

  if (first.name === "figure") {
    const [figcaption] = DomUtils.getElementsByTagName(
      "figcaption",
      first.children
    );

    const [img] = DomUtils.getElementsByTagName("img", first.children);

    const label = firstNonEmpty(
      "Picture",
      figcaption === undefined ? undefined : DomUtils.textContent(figcaption),
      img?.attribs.alt
    );

    return `${indent}[Picture: ${label}]`;
  }

  if (first.name === "video-player" || first.name === "video-poster") {
    const label = firstNonEmpty("Video", first.attribs.title);

    return `${indent}[Video: ${label}]`;
  }

  if (first.name === "blueprint-sim") {
    const label = firstNonEmpty(
      "Diagram",
      first.attribs.caption,
      first.attribs.title
    );

    return `${indent}[Diagram: ${label}]`;
  }

  if (first.name === "blockquote") {
    return `${indent}> ${DomUtils.textContent(first).trim()}`;
  }

  if (first.name === "h3") {
    return `${indent}### ${DomUtils.textContent(first).trim()}`;
  }

  if (first.name === "h2") {
    return `${indent}## ${DomUtils.textContent(first).trim()}`;
  }

  return line;
};

const htmlLineToMarkdown = (line: string): string | null => {
  const trimmed = line.trim();

  if (line.includes("colour-swatch")) {
    return DomUtils.textContent(parseDocument(line));
  }

  if (!trimmed.startsWith("<") || trimmed.startsWith("<!--")) {
    return line;
  }

  if (trimmed === "</div>" || trimmed.startsWith("<div ")) {
    return null;
  }

  const indent = line.slice(0, line.length - line.trimStart().length);
  const parsed = parseDocument(trimmed);
  const [first] = DomUtils.getElementsByTagName(() => true, parsed.children);

  return first === undefined ? line : elementToMarkdown(first, indent, line);
};

const cleanMarkdownBody = (rawBody: string) => {
  const lines = rawBody.split("\n");
  const out: string[] = [];
  let inFence = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    const converted = htmlLineToMarkdown(line);

    if (converted !== null) {
      out.push(converted);
    }
  }

  return out
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
};

const plainTextTwin = (page: SourcePage, body: string) => {
  const stripped = stripFrontmatter(body);
  const markerIndex = stripped.indexOf(agentMarker);

  if (markerIndex === -1) {
    return `# ${page.title}\n\n${cleanMarkdownBody(stripped)}\n`;
  }

  const visible = cleanMarkdownBody(stripped.slice(0, markerIndex));
  const agentNotes = stripped.slice(markerIndex + agentMarker.length).trim();

  return `# ${page.title}\n\n${visible}\n\n${agentMarker}\n${agentNotes}\n`;
};

const compileHtml = (page: SourcePage, highlight: CodeHighlighter) => {
  const byline =
    page.found === undefined
      ? ""
      : `Research date: ${page.found} · [Sources and method](/method)\n\n`;

  const visible = visibleMarkdown(stripFrontmatter(page.body));

  const tree = markdownHast(`# ${literal(page.title)}\n\n${byline}${visible}`, {
    highlight,
    sourcePath: page.path,
    smartPunctuation:
      page.found !== undefined &&
      page.path !== watchPath &&
      page.verbatim !== true,
  });

  const ids = contentHeadings(visible, 2).map(anchorId).values();

  for (const block of tree.children) {
    if (block.type === "element" && block.tagName === "h2") {
      block.properties.id = ids.next().value;
    }
  }

  tree.children = tree.children.map((block) =>
    block.type === "element" && block.tagName === "table"
      ? {
          children: [block],
          properties: {
            "aria-label":
              page.found === undefined ? "Table" : "Channel research",
            class: "table-wrapper table-wide",
            role: "region",
            tabindex: 0,
          },
          tagName: "div",
          type: "element",
        }
      : block
  );

  if (page.path === watchPath || page.path.startsWith("/channels/")) {
    for (const block of tree.children) {
      if (block.type === "element" && block.tagName === "ul") {
        block.properties.class = "watch-cards";
        block.properties.role = "list";
      }
    }
  }

  return serializeHast(tree);
};

export const wikiPages = (
  authored: readonly SourcePage[],
  projects: readonly ContentSource[],
  rows: readonly Channel[],
  highlight: CodeHighlighter,
  seed: typeof Evidence.Type,
  generated: readonly SourcePage[],
  watch: readonly WatchRow[],
  tags: TagRows,
  patternEvidence: typeof Evidence.Type,
  tiers: TierData,
  library: Library
) => {
  const index = authored.find(({ path }) => path === "/channels");
  const glossary = authored.find(({ path }) => path === "/glossary");

  if (
    index === undefined ||
    glossary === undefined ||
    !index.body.includes("<!-- channels-table -->")
  ) {
    throw new Error(
      "Wiki requires a glossary and a channels page with a table marker"
    );
  }

  const glossaryPrefix = "/glossary/";

  const terms = authored.flatMap((page) =>
    page.path.startsWith(glossaryPrefix)
      ? [{ term: page.title, routePath: page.path }]
      : []
  );

  const authoredResearchRoutes = new Set(
    authored.flatMap(({ found, path }) => (found === undefined ? [] : [path]))
  );

  const contentPaths = new Set(
    [...authored, ...generated].map(({ path }) => path)
  );

  checkPatternTags(tags, rows, new Set(authored.map(({ path }) => path)));

  const board = tierBoard(rows, tiers, watch);

  const all = [
    ...authored.map((page) =>
      page.path === index.path
        ? {
            ...page,
            preview: board.preview,
            body: page.body.replace(
              "<!-- channels-table -->",
              `${board.body}\n\n## Full roster\n\n${channelTable(rows)}`
            ),
          }
        : page
    ),
    ...rows.map((row) => {
      const page = channelPage(row);
      const breakdown = `${page.path}/breakdown`;

      return contentPaths.has(breakdown)
        ? {
            ...page,
            body: `${page.body}\n\n## Breakdown\n\n[Series and video breakdown](${breakdown})`,
          }
        : page;
    }),
    ...generated,
    ...projects.map(readProjectPage),
  ].map((page) => ({
    ...page,
    body: renderPatternTags(page.body, tags, rows),
  }));

  const routes = new Set(all.map(({ path }) => path));

  if (routes.size !== all.length) {
    throw new Error("Duplicate wiki path; channel slugs must be unique");
  }

  for (const path of new Set([
    ...Object.keys(seed),
    ...Object.keys(patternEvidence),
  ])) {
    if (!routes.has(path)) {
      throw new Error(`Seed evidence route is missing: ${path}`);
    }
  }

  const patternPrefix = "/patterns/";

  const patternSlugs = (pages: readonly SourcePage[]) =>
    pages.flatMap(({ path }) =>
      path.startsWith(patternPrefix) ? [path.slice(patternPrefix.length)] : []
    );

  const problems = libraryProblems(library, {
    creators: new Set(rows.map(({ slug }) => slug)),
    channels: new Set(
      rows.flatMap(({ slug }) =>
        routes.has(`/channels/${slug}/breakdown`) ? [slug] : []
      )
    ),
    videos: new Map(watch.map(({ id, channel }) => [id, channel])),
    reviewedVideos: new Set(
      watch.flatMap(({ id, channel }) =>
        authoredResearchRoutes.has(`/channels/${channel}/breakdown/${id}`)
          ? [id]
          : []
      )
    ),
    legacy: new Set(patternSlugs(authored)),
    reserved: new Set(patternSlugs(generated)),
  });

  if (problems.length > 0) {
    throw new Error(problems.map(({ message }) => message).join("\n"));
  }

  const {
    replacements,
    generated: libraryPages,
    appendSections,
  } = patternLibraryPages(library, watch, rows, all);

  const replacement = new Map(replacements.map((page) => [page.path, page]));
  const priorPages = new Map(all.map((page) => [page.path, page]));

  const pages: readonly SourcePage[] = [
    ...all.map((page) => ({ ...page, ...replacement.get(page.path) })),
    ...replacements.filter(({ path }) => !routes.has(path)),
    ...libraryPages,
  ];

  const audited = pages.map((page) => {
    const prior = page.path === index.path ? index : priorPages.get(page.path);

    const facts =
      prior === undefined ? [] : evidenceOf(compileHtml(prior, highlight));

    const baseline = seed[page.path];
    const additions = patternEvidence[page.path];

    if (baseline !== undefined || additions !== undefined) {
      checkEvidence(
        page.path,
        [...(baseline ?? []), ...(additions ?? [])],
        facts
      );
    } else if (
      authoredResearchRoutes.has(page.path) &&
      page.found === seedDate
    ) {
      throw new Error(`Missing figure evidence for ${page.path}`);
    }

    if (
      page.path !== glossary.path &&
      !page.path.startsWith(glossaryPrefix) &&
      authoredResearchRoutes.has(page.path)
    ) {
      const errors = glossaryFirstUseWarnings(
        page.path,
        prior?.body ?? page.body,
        terms
      );

      if (errors.length > 0) {
        throw new Error(errors.map(glossaryFirstUseWarningText).join("\n"));
      }
    }

    const channel = rows.find((row) => channelPath(row) === page.path);
    const picks = channel === undefined ? "" : channelWatch(watch, channel);

    const body = `${page.body}${appendSections(page)}${picks === "" ? "" : `\n\n## Watch\n\n${picks}`}`;
    const fullHtml = compileHtml({ ...page, body }, highlight);

    return {
      page,
      markdown: ratcamCourseRoutes.has(page.path)
        ? plainTextTwin(page, body)
        : undefined,
      html: fullHtml,
      document: parseDocument(fullHtml),
    };
  });

  const redirects = libraryRedirects(library);
  const published = audited.filter(({ page }) => !redirects.has(page.path));

  const anchors = new Map(
    published.map(({ page, document }) => [
      page.path,
      new Set(
        DomUtils.getElementsByTagName(() => true, document.children).map(
          (element) => element.attribs.id
        )
      ),
    ])
  );

  const targetExists = (target: string) => {
    const [path = "", fragment] = target.split("#");
    const ids = anchors.get(path);

    return ids !== undefined && (fragment === undefined || ids.has(fragment));
  };

  for (const [from, target] of redirects) {
    if (!targetExists(target)) {
      throw violation(
        `Redirect ${from} points to missing target ${target}.`,
        "A permanent redirect must reach a published page and any named anchor without a redirect chain.",
        "Use a published destination in .brain/data/pattern-library.json."
      );
    }
  }

  const links = published.flatMap(({ page, document }) =>
    DomUtils.getElementsByTagName("a", document.children).flatMap((anchor) => {
      const target = anchor.attribs.href ?? "";

      if (!target.startsWith("/") && !target.startsWith("#")) {
        return [];
      }

      const [originalRoute = ""] = target.split("#");
      const redirect = redirects.get(originalRoute);

      const resolved =
        redirect ?? (originalRoute === "" ? `${page.path}${target}` : target);

      const [destination = ""] = resolved.split("#");

      if (!targetExists(resolved)) {
        throw new Error(`Broken wiki link ${target} on ${page.path}`);
      }

      if (redirect !== undefined) {
        anchor.attribs.href = redirect;
      }

      return destination === page.path
        ? []
        : [
            {
              from: page.path,
              to: destination,
              context: backlinkContext(anchor),
            },
          ];
    })
  );

  const contexts = new Map<string, string>();

  for (const { from, to, context } of links) {
    const key = `${from}\n${to}`;

    if (!contexts.has(key) || contexts.get(key) === "") {
      contexts.set(key, context);
    }
  }

  const snapshot = buildLoreGraph({
    links,
    pages: published.map(({ page }) => ({
      group: "wiki",
      id: page.path,
      routePath: page.path,
      text: page.body,
      title: page.title,
      url: page.path,
      lore: {
        description: page.title,
        group: "source",
        slug: page.path,
        sources: [],
        terms: [],
      },
    })),
  });

  const backlinks = implement(backlinksContract, ({ slug }) =>
    Effect.gen(function* findBacklinks() {
      const graph = yield* LoreGraph;

      return yield* graph.backlinks(slug);
    })
  );

  const compileWithBacklinks = ({
    page,
    markdown,
    html,
    document,
  }: (typeof audited)[number]) =>
    backlinks.handler({ slug: page.path }).pipe(
      Effect.map(({ backlinks: incoming }) => {
        const plainNodes = compileReaderNodes(document.children, page.path);

        const basePreview =
          page.preview ??
          socialPreview(
            page.path,
            page.title,
            document,
            tags,
            rows.find(
              (row) =>
                channelPath(row) === page.path ||
                page.path.startsWith(`${channelPath(row)}/breakdown/`)
            )
          );

        const preview = attachPreviewArt(page.path, document, basePreview);

        if (page.path !== "/studio") {
          decorateTiers(document, page.path, tiers, rows);
        }

        const isRatcamCourse = ratcamCourseRoutes.has(page.path);

        const related = incoming
          .filter(
            ({ page: link }) =>
              !isRatcamCourse || !ratcamCourseRoutes.has(link.url)
          )
          .map(({ page: link }) => ({
            title: link.title,
            url: link.url,
            context: isRatcamCourse
              ? ""
              : (contexts.get(`${link.url}\n${page.path}`) ?? ""),
          }));

        return {
          path: page.path,
          title: page.title,
          found: page.found ?? "",
          nodes: compileReaderNodes(document.children, page.path),
          related,
          markdown,
          plainNodes,
          preview,
          renderedFacts: evidenceOf(html),
        };
      })
    );

  return Effect.forEach(compileWithBacklinks)(published).pipe(
    Effect.provide(LoreGraph.layer(snapshot))
  );
};
