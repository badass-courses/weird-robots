import type { Channel } from "./page-schema.ts";

export const literal = (text: string) =>
  text.replaceAll(
    /[&<>[\]`*_|\\#!().+~-]/gu,
    (character) => `&#${character.codePointAt(0)};`
  );

export const channelPath = (row: Channel) => `/channels/${row.slug}`;

const fields = [
  ["Subs", "subs"],
  ["Growth", "growth"],
  ["Format", "format"],
  ["Why it’s interesting", "why"],
  ["Best outlier", "outlier"],
  ["Trigger", "trigger"],
] as const;

export const channelBody = (row: Channel) =>
  [
    `[YouTube channel](${row.link}) · [Field definitions](/fields)`,
    ...fields.map(([label, key]) => `## ${label}\n\n${literal(row[key])}`),
  ].join("\n\n");

export const subsCount = (subs: string) => {
  const count = Number(subs.replace(/[KM]$/u, ""));

  if (subs.endsWith("M")) {
    return count * 1_000_000;
  }

  return subs.endsWith("K") ? count * 1000 : count;
};

export const channelTable = (rows: readonly Channel[]) =>
  [
    `| Found | Creator | Link | ${fields.map(([label]) => label).join(" | ")} |`,
    `| --- | --- | --- | ${fields.map(() => "---").join(" | ")} |`,
    ...rows
      .toSorted((a, b) => subsCount(a.subs) - subsCount(b.subs))
      .map(
        (row) =>
          `| ${[
            row.found,
            `[${literal(row.creator)}](${channelPath(row)})`,
            `[YouTube](${row.link})`,
            ...fields.map(([, key]) => literal(row[key])),
          ].join(" | ")} |`
      ),
  ].join("\n");
