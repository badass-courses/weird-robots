import { blueprintSimEffectUi } from "../../features/blueprint-sim-effect-ui.js";
import { readerComponent } from "./component.js";

export const BlueprintsPage = readerComponent({
  renderBlueprintSim: (h, id, sim) => blueprintSimEffectUi(h, id, sim),
});
