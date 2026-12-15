declare module "cloudflare:workers" {
  export const env: {
    // oxlint-disable-next-line typescript/consistent-type-imports -- Keep this a script-level ambient module declaration; a regular import turns it into an augmentation.
    readonly FATEDB?: import("alchemy-fatedb/client").FateDBServiceBinding;
    // oxlint-disable-next-line typescript/consistent-type-imports -- Keep this a script-level ambient module declaration; a regular import turns it into an augmentation.
    readonly SUGGESTIONS?: import("./suggestion-intake.js").SuggestionDatabase;
  };
}
