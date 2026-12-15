declare global {
  interface ImportMetaEnv {
    readonly VITE_SUGGEST_VIDEO?: string;
  }
}

export const suggestionEnabled = import.meta.env.VITE_SUGGEST_VIDEO === "1";

export const suggestionPage = "/patterns";
