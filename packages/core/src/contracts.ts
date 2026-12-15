import { defineContract } from "@rat-stack/capability/contract";
import { Schema } from "effect";

import { AssetReadError } from "./asset-read-error.js";
import { NoPath } from "./no-path.js";
import { UnknownPage } from "./unknown-page.js";
import { suggestVideoContract } from "./video-suggestion.js";

export { NoPath } from "./no-path.js";

export { UnknownPage } from "./unknown-page.js";

export {
  canonicalYouTubeUrl,
  maxSuggestionReason,
  maxSuggestionUrl,
  suggestVideoContract,
  suggestionFormId,
  suggestionRoute,
  SuggestionFormUnavailable,
  VideoSuggestion,
} from "./video-suggestion.js";

export const LoreGroup = Schema.Literals([
  "idea",
  "concept",
  "source",
  "person",
  "system",
]);

export const LorePageReference = Schema.Struct({
  group: Schema.String,
  id: Schema.String,
  title: Schema.String,
  url: Schema.String,
});

export const LoreNode = Schema.Struct({
  description: Schema.String,
  group: LoreGroup,
  id: Schema.String,
  slug: Schema.String,
  terms: Schema.Array(Schema.String),
  title: Schema.String,
  url: Schema.String,
});

export const LoreEdgeKind = Schema.Literals(["link", "citation", "mention"]);

export const LoreEdge = Schema.Struct({
  excerpt: Schema.optional(Schema.String),
  from: LorePageReference,
  kind: LoreEdgeKind,
  to: LorePageReference,
});

export const BacklinksOutput = Schema.Struct({
  backlinks: Schema.Array(
    Schema.Struct({
      kind: LoreEdgeKind,
      page: LorePageReference,
    })
  ),
});

export const NeighborsOutput = Schema.Struct({
  neighbors: Schema.Array(
    Schema.Struct({
      distance: Schema.Finite,
      node: LoreNode,
    })
  ),
});

export const MentionsOutput = Schema.Struct({
  mentions: Schema.Array(
    Schema.Struct({
      excerpt: Schema.String,
      page: LorePageReference,
    })
  ),
});

export const LorePathOutput = Schema.Struct({
  edges: Schema.Array(LoreEdge),
  nodes: Schema.Array(LoreNode),
});

export const backlinksContract = defineContract("backlinks", {
  annotations: { idempotent: true, readOnly: true },
  description: "List pages that link to or mention one lore page",
  failure: Schema.Union([UnknownPage, AssetReadError]),
  input: Schema.Struct({ slug: Schema.String }),
  output: BacklinksOutput,
});

export const neighborsContract = defineContract("neighbors", {
  annotations: { idempotent: true, readOnly: true },
  description:
    "List lore pages within one or two incoming or outgoing graph hops",
  failure: Schema.Union([UnknownPage, AssetReadError]),
  input: Schema.Struct({
    depth: Schema.Literals([1, 2]),
    slug: Schema.String,
  }),
  output: NeighborsOutput,
});

export const mentionsContract = defineContract("mentions", {
  annotations: { idempotent: true, readOnly: true },
  description:
    "Find unlinked mentions of one lore page and show their excerpts",
  failure: Schema.Union([UnknownPage, AssetReadError]),
  input: Schema.Struct({ slug: Schema.String }),
  output: MentionsOutput,
});

export const pathContract = defineContract("path", {
  annotations: { idempotent: true, readOnly: true },
  description: "Find the shortest undirected chain between two lore pages",
  failure: Schema.Union([UnknownPage, NoPath, AssetReadError]),
  input: Schema.Struct({ from: Schema.String, to: Schema.String }),
  output: LorePathOutput,
});

export class WikiToolUnavailable extends Schema.TaggedError<
  WikiToolUnavailable,
  { readonly brand: unique symbol }
>()("WikiToolUnavailable", {
  message: Schema.String,
  cause: Schema.Defect(),
}) {}

const readAnnotations = {
  idempotent: true,
  readOnly: true,
  untrustedContent: true,
};

export const PatternConfidence = Schema.Literals(["**", "*", "Hypothesis"]);

export const PatternSummary = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  url: Schema.String,
  confidence: PatternConfidence,
  creatorCount: Schema.Int,
});

export const PatternVideo = Schema.Struct({
  pattern: Schema.String,
  creator: Schema.String,
  creatorSlug: Schema.String,
  videoId: Schema.String,
  title: Schema.NullOr(Schema.String),
  timestamp: Schema.NullOr(Schema.String),
  url: Schema.String,
  quote: Schema.String,
  observation: Schema.optionalKey(Schema.String),
  source: Schema.String,
  researchedOn: Schema.String,
});

export const CreatorPatternRow = Schema.Struct({
  creator: Schema.String,
  creatorSlug: Schema.String,
  url: Schema.String,
  cells: Schema.Array(
    Schema.Struct({ pattern: Schema.String, urls: Schema.Array(Schema.String) })
  ),
});

export const WikiSection = Schema.Struct({
  title: Schema.String,
  url: Schema.String,
  text: Schema.String,
  links: Schema.Array(Schema.String),
});

export const ChannelBreakdown = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  url: Schema.String,
  sections: Schema.Array(WikiSection),
});

export const searchPatternsContract = defineContract("search_patterns", {
  annotations: { ...readAnnotations, title: "Search creation patterns" },
  description:
    "Find creation patterns by name, text or confidence. Counts use distinct creators with library examples, or video tags for earlier research.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({
    query: Schema.optionalKey(Schema.String),
    confidence: Schema.optionalKey(PatternConfidence),
  }),
  output: Schema.Struct({ patterns: Schema.Array(PatternSummary) }),
});

export const patternVideosContract = defineContract("pattern_videos", {
  annotations: { ...readAnnotations, title: "List tagged pattern videos" },
  description:
    "List the recorded video evidence, creators and timestamps for a pattern slug or title.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({ pattern: Schema.NonEmptyString }),
  output: Schema.Struct({ videos: Schema.Array(PatternVideo) }),
});

export const channelBreakdownContract = defineContract("channel_breakdown", {
  annotations: { ...readAnnotations, title: "Read a channel breakdown" },
  description:
    "Read the public channel breakdown by slug, including its sample of tagged uploads. This is not a full upload history.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({ slug: Schema.NonEmptyString }),
  output: Schema.Struct({ breakdown: Schema.NullOr(ChannelBreakdown) }),
});

export const creatorPatternMatrixContract = defineContract(
  "creator_pattern_matrix",
  {
    annotations: {
      ...readAnnotations,
      title: "Read the creator pattern matrix",
    },
    description:
      "Read the evidence matrix, optionally filtered by pattern slug or title and creator slug or name. Empty cells mean no evidence is listed.",
    failure: WikiToolUnavailable,
    input: Schema.Struct({
      pattern: Schema.optionalKey(Schema.String),
      creator: Schema.optionalKey(Schema.String),
    }),
    output: Schema.Struct({ rows: Schema.Array(CreatorPatternRow) }),
  }
);

export const playbookSectionsContract = defineContract("playbook_sections", {
  annotations: { ...readAnnotations, title: "Search the YouTube playbook" },
  description: "Find sections of the YouTube playbook by title or text.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({ query: Schema.NonEmptyString }),
  output: Schema.Struct({ sections: Schema.Array(WikiSection) }),
});

export const PatternLibraryPage = Schema.Struct({
  title: Schema.String,
  url: Schema.String,
  sections: Schema.Array(WikiSection),
});

export const ProjectTrackStatus = Schema.Literals([
  "live",
  "horizon",
  "reference",
]);

export const CurriculumItemKind = Schema.Literals([
  "unit",
  "reference",
  "side_quest",
]);

export const ProjectSideQuestSummary = Schema.Struct({
  project: Schema.String,
  slug: Schema.String,
  title: Schema.String,
  url: Schema.String,
  kind: Schema.Literal("side_quest"),
});

export const ProjectUnitSummary = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  url: Schema.String,
  track: Schema.String,
  trackTitle: Schema.String,
  status: ProjectTrackStatus,
  kind: CurriculumItemKind,
});

export const ProjectPageSummary = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  url: Schema.String,
  kind: CurriculumItemKind,
  status: ProjectTrackStatus,
});

export const ProjectSummary = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  url: Schema.String,
  status: Schema.String,
  summary: Schema.String,
  skillNodes: Schema.Array(Schema.String),
  units: Schema.Array(ProjectUnitSummary),
  sideQuests: Schema.Array(ProjectSideQuestSummary),
  pages: Schema.Array(ProjectPageSummary),
});

export const ProjectDownloadKind = Schema.Literals([
  "svg",
  "webp",
  "cad",
  "viewer",
  "external",
  "wiki",
]);

export const ProjectDownload = Schema.Struct({
  label: Schema.String,
  url: Schema.String,
  kind: ProjectDownloadKind,
});

export const ProjectUnitDetail = Schema.Struct({
  project: Schema.String,
  id: Schema.String,
  title: Schema.String,
  url: Schema.String,
  track: Schema.String,
  status: ProjectTrackStatus,
  kind: CurriculumItemKind,
  hook: Schema.NullOr(Schema.String),
  outcome: Schema.NullOr(Schema.String),
  fastTrack: Schema.NullOr(Schema.String),
  predictPrompts: Schema.Array(Schema.String),
  benchSteps: Schema.Array(Schema.String),
  deliberateBreak: Schema.NullOr(Schema.String),
  doneCheck: Schema.NullOr(Schema.String),
  troubleshooting: Schema.Array(Schema.String),
  relatedSideQuests: Schema.Array(ProjectSideQuestSummary),
  downloads: Schema.Array(ProjectDownload),
  sections: Schema.Array(WikiSection),
  agentInstructions: Schema.NullOr(Schema.String),
});

export const CurriculumSearchMatch = Schema.Struct({
  project: Schema.String,
  unit: Schema.NullOr(Schema.String),
  kind: CurriculumItemKind,
  title: Schema.String,
  section: Schema.String,
  url: Schema.String,
  excerpt: Schema.String,
  assets: Schema.Array(Schema.String),
});

export const readPatternLibraryContract = defineContract(
  "read_pattern_library",
  {
    annotations: { ...readAnnotations, title: "Read the pattern library" },
    description:
      "Read the language index, a pattern at /patterns/<slug>, or timestamped evidence at /examples/<id>. Omit the path for the index.",
    failure: WikiToolUnavailable,
    input: Schema.Struct({ path: Schema.optionalKey(Schema.NonEmptyString) }),
    output: Schema.Struct({ page: Schema.NullOr(PatternLibraryPage) }),
  }
);

export const listProjectsContract = defineContract("list_projects", {
  annotations: { ...readAnnotations, title: "List build projects" },
  description:
    "List Weird Robots hardware projects, active vs. horizon tracks, skill-tree nodes, addressable required curriculum units, and optional side quests.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({
    status: Schema.optionalKey(Schema.String),
  }),
  output: Schema.Struct({ projects: Schema.Array(ProjectSummary) }),
});

export const readProjectUnitContract = defineContract("read_project_unit", {
  annotations: { ...readAnnotations, title: "Read a project curriculum unit" },
  description:
    "Read one build unit, reference page, or optional side quest by project slug and unit ID or slug (for example project 'eyeball', unit '1.1', '2.2', or 'servo-types'), including kind, related side quests, downloads, Predict prompts, deliberate breaks, done checks, and spoiler-guarded agent instructions.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({
    project: Schema.NonEmptyString,
    unit: Schema.NonEmptyString,
  }),
  output: Schema.Struct({ unit: Schema.NullOr(ProjectUnitDetail) }),
});

export const searchCurriculumContract = defineContract("search_curriculum", {
  annotations: { ...readAnnotations, title: "Search project curriculum" },
  description:
    "Search hardware project curriculum sections by keyword, optionally scoped to one project slug, returning kind ('unit' | 'reference' | 'side_quest'), deep-link URLs, excerpts, and linked .svg/.3mf/.step assets.",
  failure: WikiToolUnavailable,
  input: Schema.Struct({
    query: Schema.NonEmptyString,
    project: Schema.optionalKey(Schema.String),
  }),
  output: Schema.Struct({ matches: Schema.Array(CurriculumSearchMatch) }),
});

export const wikiReadWebMcpContracts = [
  readPatternLibraryContract,
  searchPatternsContract,
  patternVideosContract,
  channelBreakdownContract,
  creatorPatternMatrixContract,
  playbookSectionsContract,
  listProjectsContract,
  readProjectUnitContract,
  searchCurriculumContract,
] as const;

export const wikiWebMcpContracts = [
  ...wikiReadWebMcpContracts,
  suggestVideoContract,
] as const;
