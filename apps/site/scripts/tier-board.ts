import { channelPath, literal, subsCount } from "./channels.ts";
import type { Channel } from "./page-schema.ts";
import { patternLink } from "./pattern-tags.ts";
import { tierColors, tierOrder } from "./tiers.ts";
import type { Tier, TierData } from "./tiers.ts";
import type { WatchRow } from "./watch-data.ts";

export const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export const channelReason = (slug: string) => `/channels#tier-${slug}`;

export const videoReason = (id: string) => `/channels#tier-video-${id}`;

export const initials = (name: string) =>
  name
    .split(/\s+/u)
    .flatMap((word) => /[\p{L}\p{Nd}]/u.exec(word)?.[0] ?? [])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const avatarTile = (channel: Channel, tier: Tier | null) => {
  const avatar =
    channel.avatar === undefined
      ? `<span>${escape(initials(channel.creator))}</span>`
      : `<img src="${escape(channel.avatar)}" alt="" width="56" height="56" loading="lazy">`;

  return `<a class="tier-tile" href="${channelReason(channel.slug)}" data-channel="${channel.slug}" aria-label="${escape(channel.creator)} · ${tier === null ? "Unranked" : `Tier ${tier}`}">${avatar}</a>`;
};

const boardRow = (tier: Tier | null, channels: readonly Channel[]) => {
  const label = tier ?? "Unranked";
  const tiles = channels.map((channel) => avatarTile(channel, tier)).join("");

  return `<div class="tier-row"><strong class="tier-mark" data-tier="${label}">${label}</strong><div class="tier-tiles">${tiles === "" ? '<span class="tier-empty">No placements</span>' : tiles}</div></div>`;
};

const method = [
  "## How the tiers work",
  "This provisional list ranks what another maker can learn from the channel, not how good the channel is. Ties are intentional. The sample is selected, not a full upload history; a missing rank is not a low score.",
  "A supported pattern has video evidence on this channel and at least one confidence star across the roster. Series craft counts distinct videos tagged [Series arc](/glossary/series-arc) with stakes, Long numbered series or One milestone per episode. The AI and hardware subject field does not count as a creation pattern.",
  "- **S:** At least two supported patterns, at least two tagged series videos and an S-tier watch pick.\n- **A:** At least two supported patterns, or at least two tagged series videos and an S-tier watch pick.\n- **B:** At least one creation pattern with video evidence.\n- **C:** A channel tag or an S/A watch pick, but no creation pattern with video evidence.\n- **D/F:** No automatic placements; the sample cannot justify a lower grade.\n- **Unranked:** No input clears the rubric. A placement labeled Joel’s placement is an editorial override.",
  "The [watch list](/watch) uses each video’s view-to-subscriber multiple and its editorial reason. The channel list reuses the watch pick’s S/A signal, then asks whether the channel supplies repeated examples. The table preserves the exact subscriber and growth snapshots and the reported format. These are context, not points: growth windows differ, and saved picks cannot establish upload cadence. The count of tagged series videos and the watch sample size show how much evidence repeats.",
];

const patternInputs = (
  items: TierData["channels"][string]["inputs"]["confidence"]
) =>
  items.length === 0
    ? "No video-backed patterns"
    : items
        .map(
          ({ pattern, confidence }) =>
            `[${pattern.replaceAll("-", " ")}](${patternLink(pattern)}) (${literal(confidence)})`
        )
        .join("; ");

const inputRow = (channel: Channel, row: TierData["channels"][string]) => {
  const { inputs, joel, tier, why } = row;
  const tierText = tier ?? "Unranked";

  const placement = joel
    ? `**Joel’s placement: ${tierText}.**`
    : `**${tierText}.**`;

  const signal = inputs.standout ? "A" : "Neither S nor A";
  const watchSignal = inputs.breakout ? "S" : signal;

  return `| <span id="tier-${channel.slug}"></span>[${literal(channel.creator)}](${channelPath(channel)}/breakdown) | ${placement} ${literal(why)} | ${patternInputs(inputs.confidence)} · ${inputs.supported} supported · ${inputs.channelTags} channel-level patterns | ${inputs.series} tagged series videos · ${inputs.sample} watch picks · ${watchSignal} | ${literal(inputs.subs)} (${inputs.researchedOn}) · ${literal(inputs.growth)} · ${literal(inputs.format)} |`;
};

const videoReasons = (data: TierData, watch: readonly WatchRow[]) => {
  const title = new Map(watch.map(({ id, title: label }) => [id, label]));

  const rows = Object.entries(data.videos).flatMap(
    ([id, { inputs, joel, tier, why }]) => {
      if (tier === null) {
        return [];
      }

      const context =
        inputs === null
          ? "Not in the watch sample."
          : `${inputs.views ?? "Not recorded"} views · ${inputs.multiple ?? "Not recorded"}× subs · ${inputs.researchedOn}`;

      return [
        `<li id="tier-video-${id}"><strong>${escape(title.get(id) ?? id)}</strong><br>${joel ? "Joel’s placement: " : "Tier "}${tier}. ${escape(why)} <small>${context}</small></li>`,
      ];
    }
  );

  return `<details class="tier-video-reasons"><summary>Video tier reasons</summary><ul>${rows.join("")}</ul></details>`;
};

export const tierBoard = (
  channels: readonly Channel[],
  data: TierData,
  watch: readonly WatchRow[]
) => {
  const ordered = channels.toSorted((a, b) =>
    a.creator.localeCompare(b.creator, "en")
  );

  const tiers = [...tierOrder, null];

  const groups = tiers.map((tier) => ({
    tier,
    channels: ordered.filter(({ slug }) => data.channels[slug]?.tier === tier),
  }));

  const tierRows = groups.flatMap(({ tier, channels: members }) =>
    tier === null && members.length === 0 ? [] : [boardRow(tier, members)]
  );

  const body = [
    `<div class="tier-board" role="group" aria-label="Channel tier list">${tierRows.join("")}</div>`,
    ...method,
    "## Inputs by channel",
    [
      "| Creator | Placement and reason | Patterns and confidence | Series and watch sample | Roster snapshot |",
      "| --- | --- | --- | --- | --- |",
      ...channels
        .toSorted((a, b) => subsCount(a.subs) - subsCount(b.subs))
        .map((channel) => {
          const row = data.channels[channel.slug];

          if (row === undefined) {
            throw new Error(`Missing tier data for ${channel.slug}`);
          }

          return inputRow(channel, row);
        }),
    ].join("\n"),
    videoReasons(data, watch),
  ].join("\n\n");

  const mini = groups.flatMap(({ tier, channels: members }) =>
    tier === null
      ? []
      : [
          {
            label: tier,
            color: tierColors[tier],
            tiles: members.map(({ creator }) => initials(creator)),
          },
        ]
  );

  return {
    body,
    preview: {
      kind: "Channel tier list",
      detail: `${channels.length} channels · provisional placements`,
      tierRows: mini,
    },
  };
};
