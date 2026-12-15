import type { WebMcpContext } from "@rat-stack/capability/to-web-mcp";
import { suggestionFormId } from "@rat-stack/core/contracts";

import { listMountedBlueprintSims } from "../features/blueprints/live-registry.js";
import { suggestionEnabled } from "../suggestion-config.js";

declare global {
  interface Document {
    readonly modelContext?: WebMcpContext | null;
  }

  interface Navigator {
    readonly modelContext?: WebMcpContext | null;
  }
}

export const startWikiWebMcp = () => {
  const context = document.modelContext ?? navigator.modelContext;

  if (!context || !("registerTool" in context)) {
    return;
  }

  let page = new AbortController();

  // @effect-diagnostics-next-line asyncFunction:off -- Feature-gated browser registration uses native Promises without pulling Effect into the boot path.
  const register = async (controller: AbortController) => {
    try {
      const { registerWebMcp } =
        await import("@rat-stack/capability/to-web-mcp");

      const { wikiToolBindings } = await import("@rat-stack/site/wiki-tools");
      const tools = Object.values(wikiToolBindings);

      if (
        document.querySelector("figure.blueprint-sim") !== null ||
        listMountedBlueprintSims().length > 0
      ) {
        const { blueprintSimWebMcpTools } =
          await import("./blueprint-sim-web-mcp.js");

        tools.push(...blueprintSimWebMcpTools());
      }

      if (suggestionEnabled) {
        const form = document.querySelector(`#${suggestionFormId}`);

        if (form instanceof HTMLFormElement) {
          const { projectSuggestionForm } =
            await import("./suggest-video-tool.js");

          tools.push(projectSuggestionForm(form));
        }
      }

      await registerWebMcp(context, tools, controller.signal);
    } catch {
      controller.abort();
    }
  };

  window.addEventListener("pagehide", () => {
    page.abort();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      page = new AbortController();
      void register(page);
    }
  });

  void register(page);
};
