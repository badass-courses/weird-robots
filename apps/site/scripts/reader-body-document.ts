import { Predicate, Schema } from "effect";
import { ElementType } from "htmlparser2";
import type { parseDocument } from "htmlparser2";

import {
  BlueprintSimSpecSchema,
  ReaderAttributeName,
  ReaderNode,
  ReaderNodeSchema,
  ReaderTag,
} from "../src/reader-node.ts";
import type { ReaderNodeValue } from "../src/reader-node.ts";
import {
  MuxRenditionSchema,
  posterUrl,
  VideoSourceSchema,
} from "../src/video-source.ts";
import type { VideoSource } from "../src/video-source.ts";
import { ReaderInputError } from "./reader-input-error.ts";

const allowedUrl = (url: string) => {
  const normalized = url.replaceAll(/[\t\r\n]/gu, "").trim();

  return (
    !/^[a-z][a-z\d+.-]*:/iu.test(normalized) ||
    /^(?:https?:\/\/|mailto:)/iu.test(normalized)
  );
};

const VideoAttributes = Schema.Struct({
  provider: Schema.Literals(["mux", "youtube", "local"]),
  "video-id": Schema.String,
  title: Schema.String,
  loading: Schema.optionalKey(Schema.Literal("lazy")),
  poster: Schema.optionalKey(Schema.String),
  mode: Schema.optionalKey(Schema.Literal("loop")),
  rendition: Schema.optionalKey(MuxRenditionSchema),
  "mobile-rendition": Schema.optionalKey(MuxRenditionSchema),
  "caption-id": Schema.optionalKey(Schema.String),
  "caption-language": Schema.optionalKey(Schema.String),
  "caption-label": Schema.optionalKey(Schema.String),
  "poster-time": Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^\d+(?:\.\d+)?$/u))
  ),
  width: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^[1-9]\d*$/u))
  ),
  height: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^[1-9]\d*$/u))
  ),
});

const decodeAttributes = Schema.decodeUnknownSync(VideoAttributes, {
  onExcessProperty: "error",
});

const decodeBlueprintSim = Schema.decodeUnknownSync(BlueprintSimSpecSchema, {
  onExcessProperty: "error",
});

const readBlueprintSim = (attributes: Record<string, string>) => {
  const sim = decodeBlueprintSim(attributes);

  if (sim.fallback.trim() === "" || !allowedUrl(sim.fallback)) {
    throw new Error(
      `Unsupported fallback URL ${sim.fallback}; use a public HTTP, relative, fragment or mailto link`
    );
  }

  return sim;
};

const readVideo = (attributes: Record<string, string>) => {
  const {
    "video-id": id,
    "poster-time": time,
    "caption-id": captionId,
    "caption-language": language,
    "caption-label": label,
    "mobile-rendition": mobileRendition,
    provider,
    title,
    loading,
    poster,
    mode,
    rendition,
    width,
    height,
  } = decodeAttributes(attributes);

  const base =
    loading === undefined
      ? { provider, id, title }
      : { provider, id, title, loading };

  const withPosterImage = poster === undefined ? base : { ...base, poster };

  const withDimensions =
    width === undefined || height === undefined
      ? withPosterImage
      : { ...withPosterImage, width: Number(width), height: Number(height) };

  const withMode =
    mode === undefined ? withDimensions : { ...withDimensions, mode };

  const withRendition =
    rendition === undefined ? withMode : { ...withMode, rendition };

  const withMobileRendition =
    mobileRendition === undefined
      ? withRendition
      : { ...withRendition, mobileRendition };

  const withPoster =
    time === undefined
      ? withMobileRendition
      : { ...withMobileRendition, posterTime: Number(time) };

  const source =
    captionId === undefined && language === undefined && label === undefined
      ? withPoster
      : { ...withPoster, captions: { id: captionId, language, label } };

  return Schema.decodeUnknownSync(VideoSourceSchema, {
    onExcessProperty: "error",
  })(source);
};

const posterImage = (source: VideoSource) =>
  ReaderNode.Element({
    tag: "img",
    attributes: [
      { name: "class", value: "video-poster" },
      { name: "src", value: posterUrl(source) },
      { name: "alt", value: "" },
      { name: "width", value: "320" },
      { name: "height", value: "180" },
      { name: "loading", value: "eager" },
    ],
    children: [],
  });

export const compileReaderNodes = (
  nodes: ReturnType<typeof parseDocument>["children"],
  sourcePath: string
) => {
  const failures: string[] = [];

  const convert = (node: (typeof nodes)[number]): ReaderNodeValue => {
    if (node.type === ElementType.Text) {
      return ReaderNode.Text({ value: node.data });
    }

    if (node.type === ElementType.Comment) {
      return ReaderNode.Text({ value: "" });
    }

    if (node.type === ElementType.Tag && node.name === "skill-tree") {
      if (node.children.length > 0) {
        failures.push(
          "Invalid skill-tree: The skill-tree directive must be empty."
        );

        return ReaderNode.Text({ value: "" });
      }

      return ReaderNode.SkillTree({ graph: "skills" });
    }

    if (node.type === ElementType.Tag && node.name === "blueprint-sim") {
      try {
        if (node.children.length > 0) {
          throw new Error("The blueprint-sim directive must be empty.");
        }

        return ReaderNode.BlueprintSim({
          sim: readBlueprintSim(node.attribs),
        });
      } catch (error) {
        failures.push(`Invalid blueprint-sim: ${String(error)}`);

        return ReaderNode.Text({ value: "" });
      }
    }

    if (
      node.type === ElementType.Tag &&
      (node.name === "video-player" || node.name === "video-poster")
    ) {
      try {
        if (node.children.length > 0) {
          throw new Error(`The ${node.name} directive must be empty.`);
        }

        const source = readVideo(node.attribs);

        return node.name === "video-poster"
          ? posterImage(source)
          : ReaderNode.Video({ source });
      } catch (error) {
        failures.push(`Invalid ${node.name}: ${String(error)}`);

        return ReaderNode.Text({ value: "" });
      }
    }

    if (node.type !== ElementType.Tag || !Schema.is(ReaderTag)(node.name)) {
      failures.push(
        `Unsupported reader node: ${node.type === ElementType.Tag ? node.name : node.type}`
      );

      return ReaderNode.Text({ value: "" });
    }

    const attributes = Object.entries(node.attribs)
      .map(([name, value]) => {
        if (!Schema.is(ReaderAttributeName)(name)) {
          failures.push(`Unsupported attribute ${name} on <${node.name}>`);

          return null;
        }

        if (name === "href" || name === "src" || name === "srcset") {
          const urls =
            name === "srcset"
              ? value
                  .split(",")
                  .map((candidate) => candidate.trim().split(/\s+/u)[0] ?? "")
              : [value];

          for (const url of urls) {
            if (!allowedUrl(url)) {
              failures.push(
                `Unsupported ${name} URL ${url}; use a public HTTP, relative, fragment or mailto link`
              );
            }
          }
        }

        return { name, value };
      })
      .filter(Predicate.isNotNull);

    return ReaderNode.Element({
      attributes,
      children: node.children.map(convert),
      tag: node.name,
    });
  };

  const converted = nodes.map(convert);

  if (failures.length > 0) {
    throw new ReaderInputError({ message: failures.join("\n"), sourcePath });
  }

  return Schema.decodeSync(Schema.Array(ReaderNodeSchema))(converted);
};
