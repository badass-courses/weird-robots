import { documentTitle, socialOrigin } from "../../../site/src/social.js";

export const homePath = "/";

export const researchPath = "/maker";

export const navigation = [
  ["/projects", "Projects"],
  ["/projects/ideas", "Ideas"],
  ["/skills", "Skills"],
  ["/gear", "Gear"],
  ["/machines", "Machines"],
  ["/shops", "Shops"],
  [researchPath, "Research"],
  ["/playbook", "Playbook"],
  ["/watch", "Watch"],
] as const;

const parents = [
  ["/projects/parol6", "PAROL6"],
  ["/projects/eyeball", "Animatronic eyeball"],
  ["/projects/ratcam", "Ratcam"],
  ["/projects/ideas", "Idea board"],
  ["/projects", "Projects"],
  ["/gear", "Gear"],
  ["/machines", "Machines"],
  ["/shops", "Shops"],
  ["/glossary", "Glossary"],
  ["/channels", "channels"],
  ["/patterns", "patterns"],
] as const;

export const readerParent = (path: string) =>
  parents.find(([href]) => path.startsWith(`${href}/`));

export const readerDocumentFields = (path: string, title: string) => ({
  title: documentTitle(path, title),
  canonical: `${socialOrigin}${path}`,
});

export const readerCredit = "A workshop notebook by Joel Hooks.";
