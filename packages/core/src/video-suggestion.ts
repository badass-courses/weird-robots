import { defineContract } from "@rat-stack/capability/contract";
import { Schema } from "effect";

export const suggestionRoute = "/api/suggest-video";

export const suggestionFormId = "suggest-video";

export const maxSuggestionUrl = 2048;

export const maxSuggestionReason = 500;

export const canonicalYouTubeUrl = (value: string) => {
  const url = URL.parse(value.trim());

  if (
    url === null ||
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== ""
  ) {
    return null;
  }

  const path = url.pathname.replace(/\/$/u, "");
  const idPattern = /^[A-Za-z0-9_-]{11}$/u;
  const host = url.hostname;

  if (host === "youtu.be") {
    const id = path.slice(1);

    return idPattern.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }

  if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) {
    return null;
  }

  const id =
    path === "/watch"
      ? url.searchParams.get("v")
      : /^\/(?:shorts|live)\/(?<videoId>[A-Za-z0-9_-]+)$/u.exec(path)?.groups
          ?.videoId;

  if (id !== null && id !== undefined && idPattern.test(id)) {
    return `https://www.youtube.com/watch?v=${id}`;
  }

  const channel = decodeYouTubePath(path);

  if (/^\/@[\p{L}\p{M}\p{N}_.-]{3,30}$/u.test(channel)) {
    return new URL(channel.toLowerCase(), "https://www.youtube.com").href;
  }

  if (
    /^\/(?:channel\/UC[A-Za-z0-9_-]{22}|(?:c|user)\/[A-Za-z0-9_.-]{1,100})$/u.test(
      channel
    )
  ) {
    return new URL(channel, "https://www.youtube.com").href;
  }

  return null;
};

const decodeYouTubePath = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return "";
  }
};

export const VideoSuggestion = Schema.Struct({
  url: Schema.String.check(
    Schema.isMaxLength(maxSuggestionUrl),
    Schema.makeFilter(
      (url) =>
        canonicalYouTubeUrl(url) !== null ||
        "Expected an HTTPS YouTube video or channel URL"
    )
  ),
  why: Schema.String.check(
    Schema.isMaxLength(maxSuggestionReason),
    Schema.makeFilter(
      (why) =>
        (why.trim().length > 0 && !why.includes("\u0000")) ||
        "A plain-text reason is required"
    )
  ),
});

export class SuggestionFormUnavailable extends Schema.TaggedError<
  SuggestionFormUnavailable,
  { readonly brand: unique symbol }
>()("SuggestionFormUnavailable", { message: Schema.String }) {}

export const suggestVideoContract = defineContract("suggest_video", {
  annotations: { title: "Draft a video suggestion", consequential: true },
  description:
    "Fill the visible video suggestion form with a YouTube video or channel URL and a reason. This only prepares a draft. A person must review it and press Submit.",
  input: VideoSuggestion,
  output: Schema.Struct({
    submitted: Schema.Literal(false),
    message: Schema.String,
  }),
  failure: SuggestionFormUnavailable,
});
