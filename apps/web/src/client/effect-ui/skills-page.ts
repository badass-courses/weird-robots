import { readerComponent } from "./component.js";
import { SkillTree } from "./skills.js";

export const SkillsPage = readerComponent({
  renderSkillTree: (h, id) => SkillTree(h, { key: id }),
});
