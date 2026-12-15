import { suggestVideoTool } from "@rat-stack/site/suggestion-tool";

export const projectSuggestionForm = (form: HTMLFormElement) =>
  suggestVideoTool(({ url, why }) => {
    const link = form.elements.namedItem("url");
    const reason = form.elements.namedItem("why");

    if (
      !form.isConnected ||
      !(link instanceof HTMLInputElement) ||
      !(reason instanceof HTMLTextAreaElement)
    ) {
      return false;
    }

    link.value = url;
    reason.value = why;
    link.focus();

    return true;
  });
