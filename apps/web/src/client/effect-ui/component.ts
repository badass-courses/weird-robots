import { Html } from "@effect/ui/html";
import { Schema } from "effect";

import { Page } from "../../../../site/src/page.js";
import { readerView } from "../../features/reader-effect-ui.js";
import type {
  RenderBlueprintSim,
  RenderSkillTree,
} from "../../features/reader-effect-ui.js";
import { PlayVideoMessage } from "../../features/video-player-effect-ui.js";

export interface ReaderRenderers {
  readonly renderBlueprintSim?: RenderBlueprintSim;
  readonly renderSkillTree?: RenderSkillTree;
}

const missingSkillTree: RenderSkillTree = () => {
  throw new Error("The skill tree needs the skills reader entry");
};

const missingBlueprintSim: RenderBlueprintSim = () => {
  throw new Error("The blueprint simulator needs the blueprints reader entry");
};

export const readerComponent = ({
  renderBlueprintSim = missingBlueprintSim,
  renderSkillTree = missingSkillTree,
}: ReaderRenderers) =>
  Html.component({
    name: "ReaderPage",
    props: Page,
    model: Schema.NullOr(Schema.String),
    message: PlayVideoMessage,
  }).make({
    init: () => null,
    update: (_, { id }) => id,
    view: (h, playing) =>
      readerView(h, h.props, playing, renderSkillTree, renderBlueprintSim),
  });

export const ReaderPage = readerComponent({});
