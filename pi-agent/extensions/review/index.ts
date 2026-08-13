import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { registerReviewExtension } from "./core.ts";

export {
  composeReviewPrompt,
  findReviewSessionState,
  loadReviewRubric,
  registerReviewExtension,
} from "./core.ts";
export type { ReviewExtensionConfig, ReviewPromptContext } from "./core.ts";

export default async function reviewExtension(pi: ExtensionAPI) {
  await registerReviewExtension(pi, {
    commandName: "review",
    commandDescription:
      "Review code changes (PR, uncommitted, branch, commit, or custom)",
    branchLabel: "code-review",
    ownsReviewLifecycle: true,
  });
}
