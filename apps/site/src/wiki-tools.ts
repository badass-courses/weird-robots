import type { AnyCapability } from "@rat-stack/capability/contract";
import { implement } from "@rat-stack/capability/implement";
import { toWebMcp } from "@rat-stack/capability/to-web-mcp";
import type { WebMcpTool } from "@rat-stack/capability/to-web-mcp";
import {
  ChannelBreakdown,
  channelBreakdownContract,
  CreatorPatternRow,
  creatorPatternMatrixContract,
  CurriculumItemKind,
  listProjectsContract,
  PatternLibraryPage,
  PatternSummary,
  PatternVideo,
  patternVideosContract,
  playbookSectionsContract,
  ProjectSummary,
  ProjectUnitDetail,
  readPatternLibraryContract,
  readProjectUnitContract,
  searchCurriculumContract,
  searchPatternsContract,
  WikiSection,
  WikiToolUnavailable,
} from "@rat-stack/core/contracts";
import type { wikiReadWebMcpContracts } from "@rat-stack/core/contracts";
import { Effect, Schema } from "effect";

export const CurriculumChunk = Schema.Struct({
  project: Schema.String,
  unit: Schema.NullOr(Schema.String),
  kind: CurriculumItemKind,
  title: Schema.String,
  section: Schema.String,
  url: Schema.String,
  text: Schema.String,
  assets: Schema.Array(Schema.String),
});

export const WikiToolData = Schema.Struct({
  patterns: Schema.Array(
    PatternSummary.mapFields((fields) => ({ ...fields, text: Schema.String }))
  ),
  videos: Schema.Array(PatternVideo),
  breakdowns: Schema.Array(ChannelBreakdown),
  library: Schema.Array(PatternLibraryPage),
  matrix: Schema.Array(CreatorPatternRow),
  playbook: Schema.Array(WikiSection),
  projects: Schema.Array(ProjectSummary),
  projectUnits: Schema.Array(ProjectUnitDetail),
  curriculumChunks: Schema.Array(CurriculumChunk),
});

export type WebMcpData = typeof WikiToolData.Type;

type WikiToolName = (typeof wikiReadWebMcpContracts)[number]["name"];

const normalize = (text: string) => text.trim().toLowerCase();

const slugify = (text: string) =>
  normalize(text)
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");

const patternSlug = (patterns: WebMcpData["patterns"], query: string) => {
  const key = slugify(query);

  return patterns.find(
    ({ slug, title }) => slug === key || slugify(title) === key
  )?.slug;
};

const excerptFor = (text: string, tokens: readonly string[]) => {
  const compact = text.replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= 240) {
    return compact;
  }

  const lower = compact.toLowerCase();
  let hitIndex = -1;

  for (const token of tokens) {
    const found = lower.indexOf(token);

    if (found !== -1 && (hitIndex === -1 || found < hitIndex)) {
      hitIndex = found;
    }
  }

  if (hitIndex <= 60) {
    return `${compact.slice(0, 237)}...`;
  }

  const start = Math.max(0, hitIndex - 60);
  const end = Math.min(compact.length, start + 234);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < compact.length ? "..." : "";

  return `${prefix}${compact.slice(start, end)}${suffix}`;
};

const loadData = Effect.tryPromise(
  () => import("../dist/web-mcp-data.json", { with: { type: "json" } })
).pipe(
  Effect.flatMap(({ default: data }) =>
    Schema.decodeUnknownEffect(WikiToolData)(data)
  ),
  Effect.mapError(
    (cause) =>
      new WikiToolUnavailable({
        cause,
        message:
          "The public wiki data could not be loaded. Try reloading the page.",
      })
  )
);

const readData = <A>(select: (data: WebMcpData) => A) =>
  loadData.pipe(Effect.map(select));

export const wikiReadCapabilities = {
  [readPatternLibraryContract.name]: implement(
    readPatternLibraryContract,
    ({ path = "/patterns" }) =>
      readData(({ library }) => ({
        page: library.find(({ url }) => url === path.trim()) ?? null,
      }))
  ),
  [searchPatternsContract.name]: implement(
    searchPatternsContract,
    ({ query = "", confidence }) =>
      readData(({ patterns }) => ({
        patterns: patterns.flatMap(({ text, ...pattern }) => {
          const match = normalize(
            `${pattern.slug} ${pattern.title} ${text}`
          ).includes(normalize(query));

          return match &&
            (confidence === undefined || pattern.confidence === confidence)
            ? [pattern]
            : [];
        }),
      }))
  ),
  [patternVideosContract.name]: implement(
    patternVideosContract,
    ({ pattern }) =>
      readData(({ patterns, videos }) => {
        const selected = patternSlug(patterns, pattern);

        return { videos: videos.filter((video) => video.pattern === selected) };
      })
  ),
  [channelBreakdownContract.name]: implement(
    channelBreakdownContract,
    ({ slug }) =>
      readData(({ breakdowns }) => ({
        breakdown:
          breakdowns.find((item) => item.slug === normalize(slug)) ?? null,
      }))
  ),
  [creatorPatternMatrixContract.name]: implement(
    creatorPatternMatrixContract,
    ({ pattern, creator = "" }) =>
      readData(({ matrix, patterns }) => {
        const selected =
          pattern === undefined ? undefined : patternSlug(patterns, pattern);

        const query = normalize(creator);

        return {
          rows: matrix.flatMap((row) => {
            if (
              !normalize(row.creator).includes(query) &&
              !row.creatorSlug.includes(query)
            ) {
              return [];
            }

            const cells = row.cells.filter(
              (cell) => pattern === undefined || cell.pattern === selected
            );

            return cells.length === 0 ? [] : [{ ...row, cells }];
          }),
        };
      })
  ),
  [playbookSectionsContract.name]: implement(
    playbookSectionsContract,
    ({ query }) =>
      readData(({ playbook }) => ({
        sections: playbook.filter(({ title, text }) =>
          normalize(`${title} ${text}`).includes(normalize(query))
        ),
      }))
  ),
  [listProjectsContract.name]: implement(listProjectsContract, ({ status }) =>
    readData(({ projects }) => {
      const filter = status === undefined ? "" : normalize(status);

      return {
        projects:
          filter.length === 0
            ? projects
            : projects.filter(
                (project) =>
                  normalize(project.status).includes(filter) ||
                  project.units.some((unit) => unit.status === filter)
              ),
      };
    })
  ),
  [readProjectUnitContract.name]: implement(
    readProjectUnitContract,
    ({ project, unit }) =>
      readData(({ projectUnits }) => {
        const projectKey = slugify(project);
        const unitRaw = normalize(unit);
        const unitSlug = slugify(unit);

        const candidates = projectUnits.filter(
          (item) =>
            item.project === projectKey || slugify(item.project) === projectKey
        );

        const exact = candidates.find(
          (item) =>
            normalize(item.id) === unitRaw ||
            slugify(item.id) === unitSlug ||
            normalize(item.url) === unitRaw
        );

        if (exact !== undefined) {
          return { unit: exact };
        }

        const fuzzy = candidates.find(
          (item) =>
            slugify(item.title).includes(unitSlug) ||
            slugify(item.track) === unitSlug
        );

        return { unit: fuzzy ?? null };
      })
  ),
  [searchCurriculumContract.name]: implement(
    searchCurriculumContract,
    ({ project, query }) =>
      readData(({ curriculumChunks }) => {
        const projectFilter =
          project === undefined ? undefined : slugify(project);

        const tokens = normalize(query)
          .split(/\s+/u)
          .filter((token) => token.length > 0);

        if (tokens.length === 0) {
          return { matches: [] };
        }

        const scored = curriculumChunks.flatMap((chunk) => {
          if (projectFilter !== undefined && chunk.project !== projectFilter) {
            return [];
          }

          const header = normalize(
            `${chunk.project} ${chunk.unit ?? ""} ${chunk.title} ${chunk.section}`
          );

          const haystack = `${header} ${normalize(chunk.text)}`;

          if (!tokens.every((token) => haystack.includes(token))) {
            return [];
          }

          const score =
            tokens.filter((token) => header.includes(token)).length * 3 +
            (haystack.includes(normalize(query)) ? 2 : 0) +
            (chunk.assets.length > 0 ? 1 : 0);

          return [
            {
              score,
              match: {
                project: chunk.project,
                unit: chunk.unit,
                kind: chunk.kind,
                title: chunk.title,
                section: chunk.section,
                url: chunk.url,
                excerpt: excerptFor(chunk.text, tokens),
                assets: chunk.assets,
              },
            },
          ];
        });

        return {
          matches: scored
            .toSorted((left, right) => right.score - left.score)
            .slice(0, 20)
            .map(({ match }) => match),
        };
      })
  ),
} satisfies Record<WikiToolName, AnyCapability>;

export const wikiToolBindings = {
  read_pattern_library: toWebMcp(wikiReadCapabilities.read_pattern_library),
  search_patterns: toWebMcp(wikiReadCapabilities.search_patterns),
  pattern_videos: toWebMcp(wikiReadCapabilities.pattern_videos),
  channel_breakdown: toWebMcp(wikiReadCapabilities.channel_breakdown),
  creator_pattern_matrix: toWebMcp(wikiReadCapabilities.creator_pattern_matrix),
  playbook_sections: toWebMcp(wikiReadCapabilities.playbook_sections),
  list_projects: toWebMcp(wikiReadCapabilities.list_projects),
  read_project_unit: toWebMcp(wikiReadCapabilities.read_project_unit),
  search_curriculum: toWebMcp(wikiReadCapabilities.search_curriculum),
} satisfies Record<WikiToolName, WebMcpTool>;
