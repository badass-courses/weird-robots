import illustrations from "../assets/illustrations.json" with { type: "json" };
import type { SocialPreview } from "./social-preview.ts";

export interface OgPage {
  readonly path: string;
  readonly title: string;
  readonly preview: SocialPreview;
}

type Spot = keyof typeof illustrations;

type Theme = NonNullable<SocialPreview["theme"]>;

interface Section {
  readonly number: string;
  readonly name: string;
  readonly theme: Theme;
  readonly spot: Spot;
}

const workshop = {
  number: "01",
  name: "Weird Robots",
  theme: "paper",
  spot: "eye-rig",
} as const;

const research: Section = {
  number: "08",
  name: "Maker research",
  theme: "paper",
  spot: "camera",
};

const sections = new Map<string, Section>(
  Object.entries({
    studio: { ...workshop, theme: "ink", spot: "side-eye" },
    projects: {
      number: "02",
      name: "Projects",
      theme: "paper",
      spot: "walking-eye",
    },
    gear: { number: "03", name: "Bench gear", theme: "split", spot: "bench" },
    glossary: { number: "04", name: "Glossary", theme: "paper", spot: "gears" },
    channels: {
      number: "05",
      name: "Channels",
      theme: "ink",
      spot: "viewfinder",
    },
    patterns: { number: "06", name: "Patterns", theme: "paper", spot: "slate" },
    examples: { number: "07", name: "Examples", theme: "ink", spot: "camera" },
    maker: research,
    skills: { number: "09", name: "Skills", theme: "ink", spot: "bench" },
    "steam-deck": {
      number: "10",
      name: "Field controller",
      theme: "paper",
      spot: "gamepad",
    },
    shops: { number: "11", name: "Shops", theme: "paper", spot: "bench" },
    machines: { number: "12", name: "Machines", theme: "paper", spot: "gears" },
  } satisfies Record<string, Section>)
);

const sectionFor = (path: string): Section => {
  if (path === "/" || path.startsWith("/projects/eyeball")) {
    return workshop;
  }

  if (path.startsWith("/projects/parol6")) {
    return { number: "02", name: "PAROL6", theme: "ink", spot: "synth-arm" };
  }

  if (path.startsWith("/projects/ideas")) {
    return {
      number: "02",
      name: "Idea board",
      theme: "paper",
      spot: "walking-eye",
    };
  }

  return sections.get(path.split("/")[1] ?? "") ?? research;
};

const benchSubjects: readonly [RegExp, Spot][] = [
  [/\/gear\/.*(?:square|rule|blocks|mat)$/u, "rule"],
  [/\/gear\/.*(?:pin-|rod|washer)/u, "brad"],
  [/\/gear\/.*(?:paper|card|sheet)/u, "stock"],
  [/\/gear\/(?:surebonder|3m-|lineco)/u, "bond"],
  [/\/gear\/.*(?:skewer|thread|straw|band|toothpicks)/u, "spool"],
  [/\/center-of-buoyancy$/u, "float"],
  [/\/gear\/.*ping-pong/u, "eye-rig"],
  [/\/(?:bench-kit|materials-and-manufacturing)$/u, "bench"],
  [
    /\/(?:servo-types|electronics-and-pcb|brownout|software-endstop)$/u,
    "servo",
  ],
  [/\/(?:saccade|eyelid-pitch-coupling|concentric-pivot)$/u, "side-eye"],
  [/\/(?:breakout|outlier|series-arc|subs-to-views-multiple)$/u, "camera"],
  [/\/(?:linkages-and-transmission|cad-specs)$/u, "gears"],
];

const spotFor = (page: OgPage, section: Section): Spot => {
  if (page.path.startsWith("/channels/") && page.path.includes("/breakdown/")) {
    return "camera";
  }

  return (
    benchSubjects.find(([pattern]) => pattern.test(page.path))?.[1] ??
    section.spot
  );
};

const sourceFor = (key: Spot) =>
  `/art/${key}${illustrations[key].style === "ink" ? "-light" : ""}.webp`;

const spotDescriptions = new Map(
  Object.entries(illustrations).map(([key, art]) => [
    `/art/${key}${art.style === "ink" ? "-light" : ""}.webp`,
    art.alt,
  ])
);

const artDescription = (
  preview: SocialPreview,
  path: string,
  descriptions: ReadonlyMap<string, string>
) => {
  if (preview.artAlt !== undefined && !path.startsWith("/ideas/blueprints/")) {
    return preview.artAlt;
  }

  if (preview.artGrid) {
    return "Four machine studies show a quadcopter, a soft actuator, a pair of arms and a quadruped.";
  }

  if (preview.tierRows) {
    return preview.tierRows
      .map((row) => `Tier ${row.label} has ${row.tiles.length} channels.`)
      .join(" ");
  }

  const subject =
    preview.artAlt ?? spotDescriptions.get(path) ?? descriptions.get(path);

  if (path.startsWith("/ideas/blueprints/")) {
    return subject
      ?.split(/;?\s+[Pp]anel B\b/u)[0]
      ?.replace(/two-panel schematic/iu, "Diagram")
      .replace(/: Panel A /u, ", ");
  }

  return subject;
};

export const edition = (
  page: OgPage,
  descriptions: ReadonlyMap<string, string> = new Map()
) => {
  const { path, preview, title } = page;
  const section = sectionFor(path);
  const theme = preview.theme ?? section.theme;

  const mark = /\s\((?<stamp>\d+:\d+(?::\d+)?|title)\)$/u.exec(title)?.groups
    ?.stamp;

  const session = /^(?<id>\d\.\d) /u.exec(title)?.groups?.id;

  const heading =
    preview.headline ??
    title
      .replace(/ 🦾$/u, "")
      .replace(/: (?:video|channel) breakdown$/iu, "")
      .replace(/\s\((?:\d+:\d+(?::\d+)?|title)\)$/u, "")
      .replace(/^\d\.\d /u, "");

  const tiles = preview.artGrid;

  const paths =
    tiles ??
    (preview.tierRows === undefined
      ? [preview.art ?? sourceFor(spotFor(page, section))]
      : []);

  const artAlt = artDescription(preview, paths[0] ?? "", descriptions);

  if (artAlt === undefined || artAlt.trim() === "") {
    throw new Error(
      `${page.path} needs a description of the selected art. Set preview.artAlt.`
    );
  }

  const artwork = paths.map((src) =>
    theme === "paper" ? src : src.replace(/-light\.webp$/u, "-dark.webp")
  );

  return {
    section,
    theme,
    heading,
    artwork,
    artAlt,
    detail: (preview.subtitle ?? preview.detail)
      .replaceAll(/\s+/gu, " ")
      .trim(),
    stamp: mark ?? session ?? section.number,
    timecode: mark !== undefined,
  };
};

export type Edition = ReturnType<typeof edition>;
