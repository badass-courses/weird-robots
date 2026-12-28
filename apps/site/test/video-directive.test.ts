import { parseDocument } from "htmlparser2";
import { expect, it } from "vitest";

import { compileReaderNodes } from "../scripts/reader-body-document.ts";
import { ReaderNode } from "../src/reader-node.ts";

const compile = (markup: string) =>
  compileReaderNodes(parseDocument(markup).children, "<test>");

it("reads a public Mux caption track and precise poster time", () => {
  expect(
    compile(
      '<video-player provider="mux" video-id="Playback01" title="Plate" poster-time="2.5" caption-id="Track1" caption-language="en" caption-label="English"></video-player>'
    )
  ).toEqual([
    ReaderNode.Video({
      source: {
        provider: "mux",
        id: "Playback01",
        title: "Plate",
        posterTime: 2.5,
        captions: { id: "Track1", language: "en", label: "English" },
      },
    }),
  ]);
});

it("reads a lazy YouTube iframe directive", () => {
  expect(
    compile(
      '<video-player provider="youtube" video-id="IeNjttIZtzo" title="Example" loading="lazy"></video-player>'
    )
  ).toEqual([
    ReaderNode.Video({
      source: {
        provider: "youtube",
        id: "IeNjttIZtzo",
        title: "Example",
        loading: "lazy",
      },
    }),
  ]);
});

it("reads a looping Mux living poster with a local poster image and renditions", () => {
  expect(
    compile(
      '<video-player provider="mux" video-id="Loop01" title="Living poster" mode="loop" rendition="1080p" mobile-rendition="720p" poster="/ratcam/the-sewer-lair-web-v2.webp"></video-player>'
    )
  ).toEqual([
    ReaderNode.Video({
      source: {
        provider: "mux",
        id: "Loop01",
        title: "Living poster",
        mode: "loop",
        rendition: "1080p",
        mobileRendition: "720p",
        poster: "/ratcam/the-sewer-lair-web-v2.webp",
      },
    }),
  ]);
});

it.each([
  'provider="mux" video-id="Playback01" loading="lazy"',
  'provider="youtube" video-id="IeNjttIZtzo" loading="eager"',
  'provider="youtube" video-id="IeNjttIZtzo" mode="loop"',
  'provider="youtube" video-id="IeNjttIZtzo" poster="/ratcam/poster.webp"',
  'provider="mux" video-id="Playback01?token=abc"',
  'provider="mux" video-id="Playback01" caption-id="Track1"',
  'provider="mux" video-id="Playback01" poster-time="-1"',
  'provider="youtube" video-id="dQw4w9WgXcQ" poster-time="1"',
  'provider="youtube" video-id="dQw4w9WgXcQ" src="https://example.com"',
])("rejects invalid or extraneous player attributes: %s", (attributes) => {
  expect(() =>
    compile(`<video-player ${attributes} title="Example"></video-player>`)
  ).toThrow("Invalid video-player");
});
