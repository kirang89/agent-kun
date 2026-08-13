import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const REWRITE_PROMPT = `Rewrite your immediately preceding response using the plain-prose skill. Preserve its meaning, facts, and any necessary file paths, commands, or next steps. Return only the rewritten response.`;

export default function writeWellExtension(pi: ExtensionAPI) {
  pi.registerCommand("write-well", {
    description: "Rewrite the last response using the plain-prose skill",
    handler: async (_args, ctx) => {
      if (!ctx.isIdle()) {
        ctx.ui.notify("Wait for the current response to finish before using /write-well.", "warning");
        return;
      }

      pi.sendUserMessage(REWRITE_PROMPT);
    },
  });
}
