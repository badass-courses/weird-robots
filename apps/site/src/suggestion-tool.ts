import { implement } from "@rat-stack/capability/implement";
import { toWebMcp } from "@rat-stack/capability/to-web-mcp";
import {
  SuggestionFormUnavailable,
  suggestVideoContract,
} from "@rat-stack/core/contracts";
import type { VideoSuggestion } from "@rat-stack/core/contracts";
import { Effect } from "effect";

export const suggestVideoTool = (
  fillDraft: (draft: typeof VideoSuggestion.Type) => boolean
) =>
  toWebMcp(
    implement(suggestVideoContract, ({ url, why }) =>
      Effect.suspend(() =>
        fillDraft({ url: url.trim(), why: why.trim() })
          ? Effect.succeed({
              submitted: false as const,
              message:
                "Draft filled. Review the form and press Submit yourself.",
            })
          : Effect.fail(
              new SuggestionFormUnavailable({
                message: "Open the video suggestion form on the patterns page.",
              })
            )
      )
    )
  );
