import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { CompassIcon } from "@hugeicons/core-free-icons";
import {
  maxSuggestionReason,
  maxSuggestionUrl,
  suggestionFormId,
  suggestionRoute,
} from "@rat-stack/core/contracts";

import type { WikiPage } from "../../../site/src/page.js";
import { ReaderNode } from "../../../site/src/reader-node.js";
import type {
  BlueprintSimSpec,
  ReaderNodeValue,
} from "../../../site/src/reader-node.js";
import { siteName } from "../../../site/src/social.js";
import { suggestionEnabled, suggestionPage } from "../suggestion-config.js";
import { benchNotebook } from "./bench-notebook.js";
import { homeAboutBio, profileLinks } from "./home-about-copy.js";
import { skillIcon } from "./hugeicon.js";
import {
  homePath,
  navigation,
  readerCredit,
  readerParent,
  researchPath,
} from "./reader-layout.js";
import { suggestionCopy } from "./suggestion-copy.js";
import { themeToggleEffectUi } from "./theme-toggle-effect-ui.js";
import { videoPlayerEffectUi } from "./video-player-effect-ui.js";
import type { PlayerMessage } from "./video-player-effect-ui.js";

type ReaderHtml = Html.H<PlayerMessage>;

export type RenderSkillTree = (
  h: ReaderHtml,
  id: string
) => View.Input<PlayerMessage>;

export type RenderBlueprintSim = (
  h: ReaderHtml,
  id: string,
  sim: BlueprintSimSpec
) => View.Input<PlayerMessage>;

const sidequestIconSize = 14;

const attrValue = (
  attributes: readonly { readonly name: string; readonly value: string }[],
  target: string
) => attributes.find(({ name }) => name === target)?.value;

const renderNode = (
  h: ReaderHtml,
  node: ReaderNodeValue,
  id: string,
  playing: string | null,
  renderSkillTree: RenderSkillTree,
  renderBlueprintSim: RenderBlueprintSim,
  inSidequest = false
): View.Input<PlayerMessage> =>
  ReaderNode.$match(node, {
    BlueprintSim: ({ sim }) => renderBlueprintSim(h, id, sim),
    Element: ({ attributes, children, tag }) => {
      const nextSidequest =
        inSidequest ||
        (tag === "aside" && attrValue(attributes, "data-tone") === "sidequest");

      const showSidequestIcon =
        nextSidequest &&
        tag === "span" &&
        attrValue(attributes, "class") === "callout-kind";

      return h
        .el(tag)
        .attrs(
          Object.fromEntries(attributes.map(({ name, value }) => [name, value]))
        )
        .children(
          ...(showSidequestIcon
            ? [skillIcon(CompassIcon, sidequestIconSize, h)]
            : []),
          ...children.map((child, index) =>
            renderNode(
              h,
              child,
              `${id}-${index}`,
              playing,
              renderSkillTree,
              renderBlueprintSim,
              nextSidequest
            )
          )
        );
    },
    SkillTree: () => renderSkillTree(h, id),
    Text: ({ value }) => value,
    Video: ({ source }) => videoPlayerEffectUi(h, id, playing, source),
  });

const header = (h: ReaderHtml) =>
  h.header(
    h.nav
      .class("site-nav")
      .attr("aria-label", "Primary navigation")
      .children(
        h.a.class("brand").attr("href", homePath).children(h.strong(siteName)),
        h.div
          .class("site-links")
          .children(
            h.ul(
              ...navigation.map(([href, label]) =>
                h.li(h.a.attr("href", href).children(label))
              )
            )
          ),
        themeToggleEffectUi(h)
      )
  );

const breadcrumb = (h: ReaderHtml, path: string) => {
  const match = readerParent(path);

  return match === undefined
    ? null
    : h.nav
        .class("breadcrumb")
        .attr("aria-label", "Breadcrumb")
        .children(h.a.attr("href", match[0]).children(match[1]));
};

const relatedPages = (h: ReaderHtml, related: WikiPage["related"]) =>
  related.length === 0
    ? null
    : h.section
        .attr("aria-label", "Related pages")
        .children(
          h.h2("Linked from"),
          h.ul(
            ...related.map(({ title, url, context }) =>
              h.li(
                h.a.attr("href", url).children(title),
                context === "" ? null : ` — ${context}`
              )
            )
          )
        );

const suggestionForm = (h: ReaderHtml) =>
  h.section.attr("aria-label", suggestionCopy.title).children(
    h.h2(suggestionCopy.title),
    h.p(suggestionCopy.description),
    h.form
      .attrs({ id: suggestionFormId, action: suggestionRoute, method: "post" })
      .children(
        h.p(
          h.label
            .attr("for", "suggestion-url")
            .children(suggestionCopy.urlLabel),
          h.input.attrs({
            id: "suggestion-url",
            name: "url",
            type: "url",
            required: "",
            maxlength: String(maxSuggestionUrl),
          })
        ),
        h.p(
          h.label
            .attr("for", "suggestion-why")
            .children(suggestionCopy.reasonLabel),
          h.textarea.attrs({
            id: "suggestion-why",
            name: "why",
            required: "",
            maxlength: String(maxSuggestionReason),
          })
        ),
        h.button.attr("type", "submit").children(suggestionCopy.submitLabel)
      )
  );

const homeAbout = (h: ReaderHtml) =>
  h.aside
    .class("home-about")
    .attr("aria-label", "About Joel Hooks")
    .children(
      h.div.class("home-about-header").children(
        h.img.class("home-about-avatar").attrs({
          src: "/joel-avatar.jpg",
          alt: "Joel Hooks",
          width: "64",
          height: "64",
          decoding: "async",
        }),
        h.div
          .class("home-about-identity")
          .children(
            h.h2("Joel Hooks"),
            h.p.class("home-about-handle").children("@joelhooks")
          )
      ),
      h.p.class("home-about-bio").children(homeAboutBio),
      h.ul
        .class("home-about-links")
        .children(
          ...profileLinks.map(([href, label, rel]) =>
            h.li(h.a.attrs({ href, rel }).children(label))
          )
        )
    );

export const readerView = (
  h: ReaderHtml,
  page: WikiPage,
  playing: string | null,
  renderSkillTree: RenderSkillTree,
  renderBlueprintSim: RenderBlueprintSim
) => {
  const main = h.main
    .attr("data-path", page.path)
    .children(
      breadcrumb(h, page.path),
      benchNotebook(h, page.path),
      ...page.nodes.map((node, index) =>
        renderNode(
          h,
          node,
          String(index),
          playing,
          renderSkillTree,
          renderBlueprintSim
        )
      )
    );

  return h.div
    .class("wiki-shell")
    .children(
      header(h),
      page.path === homePath
        ? h.div.class("home-layout").children(main, homeAbout(h))
        : main,
      h.footer(
        h.hr,
        suggestionEnabled && page.path === suggestionPage
          ? suggestionForm(h)
          : null,
        relatedPages(h, page.related),
        h.p(h.a.attr("href", researchPath).children(readerCredit))
      )
    );
};
