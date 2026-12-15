import type { WikiPage } from "../src/page.ts";
import { ReaderNode } from "../src/reader-node.ts";
import type { ReaderNodeValue } from "../src/reader-node.ts";
import type { WebMcpData } from "../src/wiki-tools.ts";
import type { Channel } from "./page-schema.ts";
import { creatorPatternRows } from "./pattern-language.ts";
import {
  evidenceStatus,
  examplePath,
  libraryPatternPath,
} from "./pattern-library.ts";
import type { Library } from "./pattern-library.ts";
import {
  evidenceUrl,
  patternConfidence,
  patternCreatorCount,
} from "./pattern-tags.ts";
import type { TagRows } from "./pattern-tags.ts";

const nodeText = (node: ReaderNodeValue): string =>
  ReaderNode.$match(node, {
    BlueprintSim: ({ sim }) => sim.title,
    SkillTree: () => "",
    Text: ({ value }) => value,
    Video: ({ source }) => source.title,
    Element: ({ children, tag }) =>
      children
        .map(nodeText)
        .join(
          ["ul", "ol", "table", "thead", "tbody", "tr"].includes(tag)
            ? "\n"
            : ""
        ),
  });

const linksIn = (node: ReaderNodeValue): readonly string[] =>
  ReaderNode.$match(node, {
    BlueprintSim: () => [],
    SkillTree: () => [],
    Text: () => [],
    Video: () => [],
    Element: ({ attributes, children }) => [
      ...attributes.flatMap(({ name, value }) =>
        name === "href" ? [value] : []
      ),
      ...children.flatMap(linksIn),
    ],
  });

const namedLinksIn = (
  node: ReaderNodeValue
): readonly (readonly [label: string, href: string])[] =>
  ReaderNode.$match(node, {
    BlueprintSim: ({ sim }) => [[sim.title, sim.fallback] as const],
    SkillTree: () => [],
    Text: () => [],
    Video: () => [],
    Element: ({ attributes, children, tag }) => {
      if (tag === "a") {
        const href = attributes.find(({ name }) => name === "href")?.value;

        if (href !== undefined) {
          return [[nodeText(node).trim() || href, href] as const];
        }
      }

      if (tag === "img") {
        const src = attributes.find(({ name }) => name === "src")?.value;
        const alt = attributes.find(({ name }) => name === "alt")?.value ?? "";

        if (
          src !== undefined &&
          (src.endsWith(".svg") || src.endsWith(".webp"))
        ) {
          return [[alt.trim() || src, src] as const];
        }
      }

      return children.flatMap(namedLinksIn);
    },
  });

const codeTokensIn = (node: ReaderNodeValue): readonly string[] =>
  ReaderNode.$match(node, {
    BlueprintSim: () => [],
    SkillTree: () => [],
    Text: () => [],
    Video: () => [],
    Element: ({ children, tag }) =>
      tag === "code" ? [nodeText(node).trim()] : children.flatMap(codeTokensIn),
  });

const listItemsIn = (node: ReaderNodeValue): readonly string[] =>
  ReaderNode.$match(node, {
    BlueprintSim: () => [],
    SkillTree: () => [],
    Text: () => [],
    Video: () => [],
    Element: ({ children, tag }) =>
      tag === "li" ? [nodeText(node).trim()] : children.flatMap(listItemsIn),
  });

const sectionsOf = ({ nodes, path, title }: WikiPage) => {
  const sections = [];
  let section = { title, url: path, text: "", links: new Set<string>() };

  for (const node of nodes) {
    if (ReaderNode.$is("Element")(node) && node.tag === "h2") {
      const id = node.attributes.find(({ name }) => name === "id")?.value;
      sections.push(section);
      section = {
        title: nodeText(node),
        url: id === undefined ? path : `${path}#${id}`,
        text: "",
        links: new Set(),
      };
    } else {
      section.text += `${nodeText(node)}\n`;

      for (const href of linksIn(node)) {
        section.links.add(href.startsWith("#") ? `${path}${href}` : href);
      }
    }
  }

  sections.push(section);

  return sections.map(({ text, links, ...heading }) => ({
    ...heading,
    text: text.trim(),
    links: [...links],
  }));
};

const subSectionsOf = (
  nodes: readonly ReaderNodeValue[],
  baseUrl: string,
  rootTitle: string
) => {
  const sections = [];

  let current = {
    title: rootTitle,
    url: baseUrl,
    text: "",
    links: new Set<string>(),
  };

  for (const node of nodes) {
    if (ReaderNode.$is("Element")(node) && node.tag === "h3") {
      sections.push(current);
      current = {
        title: nodeText(node).trim(),
        url: baseUrl,
        text: "",
        links: new Set(),
      };
    } else {
      current.text += `${nodeText(node)}\n`;

      for (const href of linksIn(node)) {
        current.links.add(href.startsWith("#") ? `${baseUrl}${href}` : href);
      }
    }
  }

  sections.push(current);

  return sections.flatMap(({ links, text, title, url }) => {
    const trimmed = text.trim();

    return trimmed.length === 0
      ? []
      : [{ title, url, text: trimmed, links: [...links] }];
  });
};

const downloadKind = (
  url: string
): "svg" | "webp" | "cad" | "viewer" | "external" | "wiki" => {
  const lower = url.toLowerCase();

  if (lower.endsWith(".webp")) {
    return "webp";
  }

  if (lower.endsWith(".svg")) {
    return "svg";
  }

  if (
    lower.endsWith(".3mf") ||
    lower.endsWith(".step") ||
    lower.endsWith(".stl")
  ) {
    return "cad";
  }

  if (lower.includes("wzrrd.sh")) {
    return "viewer";
  }

  return url.startsWith("/") ? "wiki" : "external";
};

const isAssetUrl = (url: string) => {
  const lower = url.toLowerCase();

  return (
    lower.endsWith(".pdf") ||
    lower.endsWith(".zip") ||
    lower.endsWith(".py") ||
    lower.endsWith(".svg") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".3mf") ||
    lower.endsWith(".step") ||
    lower.endsWith(".stl") ||
    lower.includes("wzrrd.sh") ||
    lower.includes("instructables.com") ||
    lower.includes("github.com/will-cogley")
  );
};

const extractDownloads = (nodes: readonly ReaderNodeValue[], path: string) => {
  const seen = new Set<string>();
  const downloads = [];

  for (const node of nodes) {
    for (const [label, rawHref] of namedLinksIn(node)) {
      const url = rawHref.startsWith("#") ? `${path}${rawHref}` : rawHref;

      if (!isAssetUrl(url) || seen.has(url)) {
        continue;
      }

      seen.add(url);
      downloads.push({ label, url, kind: downloadKind(url) });
    }
  }

  return downloads;
};

const prefixedParagraph = (
  nodes: readonly ReaderNodeValue[],
  prefix: string
) => {
  const target = `${prefix.toLowerCase()}:`;

  for (const node of nodes) {
    if (!ReaderNode.$is("Element")(node) || node.tag !== "p") {
      continue;
    }

    const text = nodeText(node).trim();

    if (text.toLowerCase().startsWith(target)) {
      return text.slice(target.length).trim();
    }
  }

  return null;
};

const prefixedListItem = (
  nodes: readonly ReaderNodeValue[],
  prefix: string
) => {
  const target = `${prefix.toLowerCase()}:`;

  for (const item of nodes.flatMap(listItemsIn)) {
    if (item.toLowerCase().startsWith(target)) {
      return item.slice(target.length).trim();
    }
  }

  return null;
};

const firstSubsection = (
  subsections: ReadonlyMap<string, readonly ReaderNodeValue[]>,
  headings: readonly string[]
): readonly ReaderNodeValue[] => {
  for (const heading of headings) {
    const nodes = subsections.get(heading);

    if (nodes !== undefined) {
      return nodes;
    }
  }

  return [];
};

const extractPredictPrompts = (
  predictNodes: readonly ReaderNodeValue[],
  benchSteps: readonly string[]
) => {
  const listed = predictNodes.flatMap(listItemsIn);

  if (listed.length > 0) {
    return listed;
  }

  if (predictNodes.length > 0) {
    return predictNodes.flatMap((node) => {
      const text = nodeText(node).trim();

      return text.length > 0 ? [text] : [];
    });
  }

  return benchSteps.filter((step) =>
    /^(?:pause and guess|pause before flipping|break the alignment on purpose)/iu.test(
      step
    )
  );
};

const extractUnitFields = (
  nodes: readonly ReaderNodeValue[],
  baseUrl: string,
  unitTitle: string,
  headingTag: "h2" | "h3" = "h3"
) => {
  const introNodes: ReaderNodeValue[] = [];
  const subsections = new Map<string, ReaderNodeValue[]>();
  let currentHeading: string | null = null;

  for (const node of nodes) {
    if (ReaderNode.$is("Element")(node) && node.tag === headingTag) {
      currentHeading = nodeText(node).trim().toLowerCase();
      subsections.set(currentHeading, []);
    } else if (currentHeading === null) {
      introNodes.push(node);
    } else {
      subsections.get(currentHeading)?.push(node);
    }
  }

  const predictNodes = [...subsections.entries()].flatMap(
    ([heading, sectionNodes]) =>
      heading === "sketch it out" || heading.startsWith("predict before you ")
        ? sectionNodes
        : []
  );

  const benchNodes = firstSubsection(subsections, [
    "build it on the bench",
    "bench steps",
    "bring it up on the bench",
    "assemble and dissect it",
    "run the iteration loop",
  ]);

  const benchSteps = [
    ...benchNodes,
    ...(subsections.get("calibrate, test and tear down") ?? []),
  ].flatMap((node) =>
    ReaderNode.$is("Element")(node) && node.tag === "details"
      ? []
      : listItemsIn(node)
  );

  const predictPrompts = extractPredictPrompts(predictNodes, benchSteps);

  const deliberateBreak =
    benchSteps.find((step) =>
      /(?:swap one part|break it on purpose|break the alignment on purpose|offset the pivot on purpose|deliberate break|test your prediction|swap in a (?:cut 65 mm|spare tiller))/iu.test(
        step
      )
    ) ?? null;

  const doneNodes = firstSubsection(subsections, [
    "done check",
    "how you know it worked",
  ]);

  const doneText = doneNodes
    .map((node) => nodeText(node).trim())
    .filter((text) => text.length > 0)
    .join("\n\n");

  const troubleshooting = firstSubsection(subsections, [
    "if it goes sideways",
    "troubleshooting",
    "if it misbehaves",
  ]).flatMap(listItemsIn);

  return {
    hook: prefixedParagraph(introNodes, "Hook"),
    outcome:
      prefixedParagraph(introNodes, "Outcome") ??
      prefixedListItem(introNodes, "Yield"),
    fastTrack: prefixedParagraph(introNodes, "Fast track"),
    predictPrompts,
    benchSteps,
    deliberateBreak,
    doneCheck: doneText.length > 0 ? doneText : null,
    troubleshooting,
    downloads: extractDownloads(nodes, baseUrl),
    sections: subSectionsOf(nodes, baseUrl, unitTitle),
  };
};

const eyeballAgentInstructions = new Map<string, string>([
  [
    "1.1",
    "<agent-instructions>SPOILER LOCK — DO NOT REVEAL UNTIL MAKER COMMITS BOTH GUESSES: (1) The 70 mm rocker swings 51.77 deg for one 360 deg turn of the 30 mm crank. (2) Swapping in a 65 mm crank locks up because s + l (65 + 100 = 165) > p + q (90 + 70 = 160), failing Grashof. Accept a sketch. Let the maker turn the real crank before showing the sim. Check both printed bars (99.5-100.5 mm), invert the left base pin and read both reversals on the mat. The trace is optional.</agent-instructions>",
  ],
  [
    "1.2",
    "<agent-instructions>SPOILER LOCK — DO NOT REVEAL UNTIL MAKER GUESSES: Moving the tiller pin closer to the skewer axis increases eyeball angular swing for the same hand-lever travel, at the cost of lower mechanical advantage (higher pushrod force), steeper transmission angle, and earlier bind. Compare 30 mm and the printed 25 mm hole. Stop at first contact.</agent-instructions>",
  ],
  [
    "1.3",
    "<agent-instructions>SPOILER LOCK — DO NOT REVEAL UNTIL MAKER SKETCHES PREDICTION: Shifting the horizontal lid skewer 5 mm behind ball center makes the lid trace an eccentric arc so the gap widens on one half of the stroke and scrapes dead into the ball on the other. Require five smooth 65 deg blinks with an even 2-3 mm gap, the 5 mm offset comparison on a scrap ear, and optional slow-mo stopwatch timing (frames / fps * 1000 vs. 100-150 ms).</agent-instructions>",
  ],
  [
    "2.1",
    "<agent-instructions>SPOILER LOCK — DO NOT REVEAL UNTIL MAKER PREDICTS: Attaching a horn at an unknown shaft angle before commanding 1500 us slams the part into physical stops and can strip gears; powering four MG90S servos from USB 5 V pulls 2-4 A bursts and browns out/resets the microcontroller. Always give safety instructions before power. Start with USB logic only. Check the isolated motor supply (5.0 V >= 4 A, 5 A fuse, 1000 uF cap, common GND and kill switch). Center the bare shaft at 1500 us before mounting the horn. Set quiet limits after assembly. Cut power for strain or sustained noise. Use the full lesson for the wiring table and code.</agent-instructions>",
  ],
  [
    "2.2",
    "<agent-instructions>PROACTIVE WARNING: Flag the Notion 2019 dual-eye zip trap immediately and route the maker to the canonical 2017 Instructables 4-STL + 62-line EyeMech.ino package. Zero four bare shafts. Dry fit with power disconnected. Center and link one channel at a time. Ask both guesses before the first assembled test. Calibrate all four together. The Pico code adds 0.75 times normalized pitch to the upper lid command. Run gaze_grid() then blink_now() twice. Note one mechanical flaw on paper or in the notebook.</agent-instructions>",
  ],
  [
    "2.3",
    "<agent-instructions>SCOPE GUARD: Let the maker choose one change and a repeatable measurement. Check clearance and recalibrate all four after fitting. Compare three readings before and after, including an inconclusive or worse result. Repeat the 2.2 test with the part kept. Keep the rig off if it binds.</agent-instructions>",
  ],
]);

const referenceSubpages = new Set([
  "bench-kit",
  "cad-specs",
  "changes",
  "concepts",
  "glossary",
  "readme",
  "roadmap-review",
  "sources",
  "timelapses",
  "videos",
  "will-cogley-lineage",
]);

const sideQuestSubpages = new Set([
  "servo-types",
  "electronics-and-pcb",
  "materials-and-manufacturing",
  "linkages-and-transmission",
  "steppers-vs-foc",
]);

const isSideQuestPage = (subslug: string, title: string) =>
  sideQuestSubpages.has(subslug) || /^side quest:/iu.test(title.trim());

const trackStatusFor = (
  subslug: string,
  title: string
): "live" | "horizon" | "reference" => {
  if (subslug === "sketches-and-ideas") {
    return "horizon";
  }

  if (isSideQuestPage(subslug, title) || referenceSubpages.has(subslug)) {
    return "reference";
  }

  return "live";
};

const curriculumKindFor = (
  subslug: string,
  title: string
): "unit" | "reference" | "side_quest" => {
  if (isSideQuestPage(subslug, title)) {
    return "side_quest";
  }

  return referenceSubpages.has(subslug) ? "reference" : "unit";
};

const isSideQuestAside = (node: ReaderNodeValue): boolean =>
  ReaderNode.$is("Element")(node) &&
  node.tag === "aside" &&
  node.attributes.some(
    ({ name, value }) => name === "data-tone" && value === "sidequest"
  );

const sideQuestLinksIn = (node: ReaderNodeValue): readonly string[] =>
  ReaderNode.$match(node, {
    BlueprintSim: () => [],
    SkillTree: () => [],
    Text: () => [],
    Video: () => [],
    Element: ({ children }) =>
      isSideQuestAside(node)
        ? linksIn(node)
        : children.flatMap(sideQuestLinksIn),
  });

const normalizeLinkPath = (href: string) => href.split("#")[0] ?? href;

type SideQuestSummary = WebMcpData["projects"][number]["sideQuests"][number];

const extractRelatedSideQuests = (
  nodes: readonly ReaderNodeValue[],
  currentUrl: string,
  sideQuestIndex: ReadonlyMap<string, SideQuestSummary>
): SideQuestSummary[] => {
  const seen = new Set<string>();
  const related: SideQuestSummary[] = [];

  const orderedHrefs = [
    ...nodes.flatMap(sideQuestLinksIn),
    ...nodes.flatMap(linksIn),
  ];

  for (const rawHref of orderedHrefs) {
    const targetUrl = normalizeLinkPath(rawHref);

    if (targetUrl === currentUrl || seen.has(targetUrl)) {
      continue;
    }

    const sideQuest = sideQuestIndex.get(targetUrl);

    if (sideQuest !== undefined) {
      seen.add(targetUrl);
      related.push(sideQuest);
    }
  }

  return related;
};

const extractProjectIndexBadges = (indexPage: WikiPage | undefined) => {
  const badges = new Map<string, string>();

  if (indexPage === undefined) {
    return badges;
  }

  for (const node of indexPage.nodes) {
    for (const item of listItemsIn(node)) {
      const match =
        /^(?<label>.+?)\s+(?<badge>Building|Planning|Active|Evaluating)$/u.exec(
          item
        );

      if (match?.groups !== undefined) {
        const label = (match.groups.label ?? "").trim().toLowerCase();
        const badge = (match.groups.badge ?? "").trim();
        badges.set(label, badge);
      }
    }
  }

  return badges;
};

const extractProjectStatus = (
  rootPage: WikiPage,
  badges: ReadonlyMap<string, string>
) => {
  const fromRoot = prefixedParagraph(rootPage.nodes, "Status");

  if (fromRoot !== null) {
    return fromRoot;
  }

  return badges.get(rootPage.title.toLowerCase()) ?? "Active";
};

const extractProjectSummary = (rootPage: WikiPage) => {
  for (const node of rootPage.nodes) {
    if (!ReaderNode.$is("Element")(node) || node.tag !== "p") {
      continue;
    }

    const text = nodeText(node).trim();

    if (
      text.length > 0 &&
      !text.startsWith("Status:") &&
      !text.startsWith("Part of ")
    ) {
      return text;
    }
  }

  return rootPage.title;
};

const extractSkillNodes = (rootPage: WikiPage) => {
  const nodes = new Set<string>();

  for (const node of rootPage.nodes) {
    if (
      ReaderNode.$is("Element")(node) &&
      node.tag === "p" &&
      linksIn(node).some((href) => href === "/skills")
    ) {
      for (const token of codeTokensIn(node)) {
        if (/^[a-z0-9-]+$/u.test(token)) {
          nodes.add(token);
        }
      }
    }
  }

  return [...nodes];
};

interface H2Block {
  readonly heading: string;
  readonly id: string | undefined;
  readonly nodes: ReaderNodeValue[];
}

const collectH2Blocks = (nodes: readonly ReaderNodeValue[]) => {
  const blocks: H2Block[] = [];
  let activeBlock: H2Block | null = null;

  for (const node of nodes) {
    if (ReaderNode.$is("Element")(node) && node.tag === "h2") {
      activeBlock = {
        heading: nodeText(node).trim(),
        id: node.attributes.find(({ name }) => name === "id")?.value,
        nodes: [],
      };
      blocks.push(activeBlock);
    } else if (activeBlock !== null) {
      activeBlock.nodes.push(node);
    }
  }

  return blocks;
};

interface ClassTrack {
  readonly slug: string;
  readonly title: string;
}

const unitSortKey = (id: string) => {
  const match = /^(?<major>\d+)\.(?<minor>\d+)$/u.exec(id);

  return match?.groups === undefined
    ? null
    : Number(match.groups.major) * 1000 + Number(match.groups.minor);
};

interface IndexedProjectChildPage {
  readonly pageSummary: WebMcpData["projects"][number]["pages"][number];
  readonly sideQuestSummary: SideQuestSummary | null;
  readonly unitSummaries: WebMcpData["projects"][number]["units"][number][];
  readonly units: WebMcpData["projectUnits"][number][];
  readonly chunks: WebMcpData["curriculumChunks"][number][];
}

const indexAtomicUnitPage = (
  slug: string,
  subslug: string,
  status: "live" | "horizon" | "reference",
  kind: "unit" | "reference" | "side_quest",
  child: WikiPage,
  atomicUnitId: string,
  classTracks: ReadonlyMap<string, ClassTrack>,
  nonEmptySections: ReturnType<typeof sectionsOf>,
  sideQuestIndex: ReadonlyMap<string, SideQuestSummary>
): IndexedProjectChildPage => {
  const major = atomicUnitId.split(".")[0] ?? "";
  const parentTrack = classTracks.get(major);
  const track = parentTrack?.slug ?? subslug;
  const trackTitle = parentTrack?.title ?? child.title;

  const pageFields = extractUnitFields(
    child.nodes,
    child.path,
    child.title,
    "h2"
  );

  const agentInstructions =
    slug === "eyeball"
      ? (eyeballAgentInstructions.get(atomicUnitId) ?? null)
      : null;

  const relatedSideQuests = extractRelatedSideQuests(
    child.nodes,
    child.path,
    sideQuestIndex
  );

  return {
    pageSummary: {
      slug: subslug,
      title: child.title,
      url: child.path,
      kind,
      status,
    },
    sideQuestSummary: null,
    unitSummaries: [
      {
        id: atomicUnitId,
        title: child.title,
        url: child.path,
        track,
        trackTitle,
        status,
        kind,
      },
    ],
    units: [
      {
        project: slug,
        id: atomicUnitId,
        title: child.title,
        url: child.path,
        track,
        status,
        kind,
        ...pageFields,
        relatedSideQuests,
        sections: nonEmptySections,
        agentInstructions,
      },
    ],
    chunks: nonEmptySections.map((section) => ({
      project: slug,
      unit: atomicUnitId,
      kind,
      title: child.title,
      section: section.title,
      url: section.url,
      text: section.text,
      assets: section.links.filter(isAssetUrl),
    })),
  };
};

const indexProjectChildPage = (
  slug: string,
  child: WikiPage,
  classTracks: ReadonlyMap<string, ClassTrack>,
  sideQuestIndex: ReadonlyMap<string, SideQuestSummary>
): IndexedProjectChildPage => {
  const subslug = child.path.slice(`/projects/${slug}/`.length);
  const status = trackStatusFor(subslug, child.title);
  const kind = curriculumKindFor(subslug, child.title);

  const nonEmptySections = sectionsOf(child).filter(
    (item) => item.text.length > 0
  );

  if (kind === "side_quest") {
    const pageFields = extractUnitFields(
      child.nodes,
      child.path,
      child.title,
      "h2"
    );

    const sideQuestSummary: SideQuestSummary = sideQuestIndex.get(
      child.path
    ) ?? {
      project: slug,
      slug: subslug,
      title: child.title,
      url: child.path,
      kind: "side_quest",
    };

    const relatedSideQuests = extractRelatedSideQuests(
      child.nodes,
      child.path,
      sideQuestIndex
    );

    return {
      pageSummary: {
        slug: subslug,
        title: child.title,
        url: child.path,
        kind,
        status,
      },
      sideQuestSummary,
      unitSummaries: [],
      units: [
        {
          project: slug,
          id: subslug,
          title: child.title,
          url: child.path,
          track: "side-quest",
          status,
          kind,
          ...pageFields,
          relatedSideQuests,
          sections: nonEmptySections,
          agentInstructions: null,
        },
      ],
      chunks: nonEmptySections.map((section) => ({
        project: slug,
        unit: subslug,
        kind,
        title: child.title,
        section: section.title,
        url: section.url,
        text: section.text,
        assets: section.links.filter(isAssetUrl),
      })),
    };
  }

  const h2Blocks = collectH2Blocks(child.nodes);

  const numberedBlocks = h2Blocks.flatMap((block) => {
    const match = /^(?<unitId>\d+\.\d+)\s+/u.exec(block.heading);
    const unitId = match?.groups?.unitId;

    return unitId === undefined ? [] : [{ ...block, unitId }];
  });

  const atomicUnitId = /^(?<unitId>\d+\.\d+)\s+/u.exec(child.title)?.groups
    ?.unitId;

  if (numberedBlocks.length === 0 && atomicUnitId !== undefined) {
    return indexAtomicUnitPage(
      slug,
      subslug,
      status,
      kind,
      child,
      atomicUnitId,
      classTracks,
      nonEmptySections,
      sideQuestIndex
    );
  }

  const unitSummaries: WebMcpData["projects"][number]["units"][number][] = [];
  const units: WebMcpData["projectUnits"][number][] = [];
  const chunks: WebMcpData["curriculumChunks"][number][] = [];

  for (const block of numberedBlocks) {
    const url =
      block.id === undefined ? child.path : `${child.path}#${block.id}`;

    const fields = extractUnitFields(block.nodes, url, block.heading);

    const agentInstructions =
      slug === "eyeball"
        ? (eyeballAgentInstructions.get(block.unitId) ?? null)
        : null;

    const blockRelatedSideQuests = extractRelatedSideQuests(
      block.nodes,
      url,
      sideQuestIndex
    );

    unitSummaries.push({
      id: block.unitId,
      title: block.heading,
      url,
      track: subslug,
      trackTitle: child.title,
      status,
      kind,
    });

    units.push({
      project: slug,
      id: block.unitId,
      title: block.heading,
      url,
      track: subslug,
      status,
      kind,
      ...fields,
      relatedSideQuests: blockRelatedSideQuests,
      agentInstructions,
    });

    for (const section of fields.sections) {
      chunks.push({
        project: slug,
        unit: block.unitId,
        kind,
        title: block.heading,
        section: section.title,
        url: section.url,
        text: section.text,
        assets: section.links.filter(isAssetUrl),
      });
    }
  }

  const pageFields = extractUnitFields(child.nodes, child.path, child.title);

  const pageRelatedSideQuests = extractRelatedSideQuests(
    child.nodes,
    child.path,
    sideQuestIndex
  );

  units.push({
    project: slug,
    id: subslug,
    title: child.title,
    url: child.path,
    track: subslug,
    status,
    kind,
    ...pageFields,
    relatedSideQuests: pageRelatedSideQuests,
    sections: nonEmptySections,
    agentInstructions: null,
  });

  if (
    numberedBlocks.length === 0 &&
    (status === "horizon" || /^m\d+-/u.test(subslug))
  ) {
    unitSummaries.push({
      id: subslug,
      title: child.title,
      url: child.path,
      track: subslug,
      trackTitle: child.title,
      status,
      kind,
    });
  }

  if (numberedBlocks.length === 0) {
    for (const section of nonEmptySections) {
      chunks.push({
        project: slug,
        unit: subslug,
        kind,
        title: child.title,
        section: section.title,
        url: section.url,
        text: section.text,
        assets: section.links.filter(isAssetUrl),
      });
    }
  }

  return {
    pageSummary: {
      slug: subslug,
      title: child.title,
      url: child.path,
      kind,
      status,
    },
    sideQuestSummary: null,
    unitSummaries,
    units,
    chunks,
  };
};

const buildCurriculumData = (pages: readonly WikiPage[]) => {
  const projectsIndex = pages.find(({ path }) => path === "/projects");
  const badges = extractProjectIndexBadges(projectsIndex);

  const projectRoots = pages.flatMap((page) => {
    const [, root, slug, child] = page.path.split("/");

    return root === "projects" && slug !== undefined && child === undefined
      ? [{ slug, page }]
      : [];
  });

  const sideQuestIndex = new Map<string, SideQuestSummary>();

  for (const { slug } of projectRoots) {
    for (const child of pages) {
      if (!child.path.startsWith(`/projects/${slug}/`)) {
        continue;
      }

      const subslug = child.path.slice(`/projects/${slug}/`.length);

      if (isSideQuestPage(subslug, child.title)) {
        sideQuestIndex.set(child.path, {
          project: slug,
          slug: subslug,
          title: child.title,
          url: child.path,
          kind: "side_quest",
        });
      }
    }
  }

  const projects: WebMcpData["projects"][number][] = [];
  const projectUnits: WebMcpData["projectUnits"][number][] = [];
  const curriculumChunks: WebMcpData["curriculumChunks"][number][] = [];

  for (const { slug, page: rootPage } of projectRoots) {
    const childPages = pages
      .filter((candidate) => candidate.path.startsWith(`/projects/${slug}/`))
      .toSorted((left, right) => left.path.localeCompare(right.path));

    const classTracks = new Map<string, ClassTrack>();

    for (const child of childPages) {
      const childSlug = child.path.slice(`/projects/${slug}/`.length);
      const major = /^class-(?<major>\d+)-/u.exec(childSlug)?.groups?.major;

      if (major !== undefined) {
        classTracks.set(major, { slug: childSlug, title: child.title });
      }
    }

    const projectUnitSummaries: WebMcpData["projects"][number]["units"][number][] =
      [];

    const projectSideQuests: SideQuestSummary[] = [];

    const pageSummaries: WebMcpData["projects"][number]["pages"][number][] = [];

    for (const section of sectionsOf(rootPage)) {
      if (section.text.length === 0) {
        continue;
      }

      curriculumChunks.push({
        project: slug,
        unit: null,
        kind: "reference",
        title: rootPage.title,
        section: section.title,
        url: section.url,
        text: section.text,
        assets: section.links.filter(isAssetUrl),
      });
    }

    for (const child of childPages) {
      const indexed = indexProjectChildPage(
        slug,
        child,
        classTracks,
        sideQuestIndex
      );

      pageSummaries.push(indexed.pageSummary);

      if (indexed.sideQuestSummary !== null) {
        projectSideQuests.push(indexed.sideQuestSummary);
      }

      projectUnitSummaries.push(...indexed.unitSummaries);
      projectUnits.push(...indexed.units);
      curriculumChunks.push(...indexed.chunks);
    }

    const orderedUnitSummaries = projectUnitSummaries.toSorted(
      (left, right) => {
        const leftKey = unitSortKey(left.id);
        const rightKey = unitSortKey(right.id);

        if (leftKey !== null && rightKey !== null) {
          return leftKey - rightKey;
        }

        if (leftKey !== null) {
          return -1;
        }

        if (rightKey !== null) {
          return 1;
        }

        return 0;
      }
    );

    projects.push({
      slug,
      title: rootPage.title,
      url: rootPage.path,
      status: extractProjectStatus(rootPage, badges),
      summary: extractProjectSummary(rootPage),
      skillNodes: extractSkillNodes(rootPage),
      units: orderedUnitSummaries,
      sideQuests: projectSideQuests,
      pages: pageSummaries,
    });
  }

  return { projects, projectUnits, curriculumChunks };
};

export const webMcpData = (
  pages: readonly WikiPage[],
  channels: readonly Channel[],
  tags: TagRows,
  videoTitles: ReadonlyMap<string, string>,
  library: Library
): WebMcpData => {
  const creators = new Map(
    channels.map(({ slug, creator }) => [slug, creator])
  );

  const playbook = pages.find(({ path }) => path === "/playbook");

  if (playbook === undefined) {
    throw new Error("WebMCP requires the rendered playbook");
  }

  const libraryPaths = new Set([
    "/patterns",
    "/examples",
    ...library.patterns.map(({ slug }) => libraryPatternPath(slug)),
    ...library.earlierResearch.map(({ slug }) => libraryPatternPath(slug)),
    ...library.examples.map(({ id }) => examplePath(id)),
  ]);

  const libraryPatterns = new Map(
    library.patterns.map((pattern) => [pattern.slug, pattern])
  );

  const corpus = new Set(library.corpus);
  const curriculum = buildCurriculumData(pages);

  return {
    library: pages.flatMap((page) =>
      libraryPaths.has(page.path)
        ? [{ title: page.title, url: page.path, sections: sectionsOf(page) }]
        : []
    ),
    patterns: pages.flatMap((page) => {
      const [, root, slug, rest] = page.path.split("/");

      const pattern =
        slug === undefined ? undefined : libraryPatterns.get(slug);

      const evidence =
        pattern === undefined
          ? undefined
          : evidenceStatus(pattern, library.examples, corpus);

      const stars = (evidence?.count ?? 0) >= 4 ? "**" : "*";

      const libraryConfidence =
        evidence?.status === "hypothesis" ? "Hypothesis" : stars;

      return root === "patterns" &&
        slug !== undefined &&
        slug !== "by-creator" &&
        slug !== "by-pattern" &&
        rest === undefined
        ? [
            {
              slug,
              title: page.title,
              url: page.path,
              text: page.nodes.map(nodeText).join("\n"),
              creatorCount: evidence?.count ?? patternCreatorCount(tags, slug),
              confidence:
                evidence === undefined
                  ? patternConfidence(tags, slug)
                  : libraryConfidence,
            },
          ]
        : [];
    }),
    videos: tags.flatMap((tag) => {
      if (tag.level !== "video" || tag.video === null) {
        return [];
      }

      const evidence = {
        pattern: tag.pattern,
        creator: creators.get(tag.channel) ?? tag.channel,
        creatorSlug: tag.channel,
        videoId: tag.video,
        title: videoTitles.get(tag.video) ?? null,
        timestamp: tag.at,
        url: evidenceUrl(tag.video, tag.at),
        quote: tag.quote,
        source: tag.from,
        researchedOn: tag.read,
      };

      return [
        tag.observation === undefined
          ? evidence
          : { ...evidence, observation: tag.observation },
      ];
    }),
    breakdowns: pages.flatMap((page) => {
      const [, root, slug, leaf, episode] = page.path.split("/");

      return root === "channels" &&
        slug !== undefined &&
        leaf === "breakdown" &&
        episode === undefined
        ? [
            {
              slug,
              title: page.title,
              url: page.path,
              sections: [
                ...sectionsOf(page),
                ...pages
                  .filter((detail) => detail.path.startsWith(`${page.path}/`))
                  .flatMap(sectionsOf),
              ],
            },
          ]
        : [];
    }),
    matrix: creatorPatternRows(channels, tags),
    playbook: sectionsOf(playbook),
    ...curriculum,
  };
};
