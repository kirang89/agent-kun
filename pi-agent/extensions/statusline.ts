/**
 * Clean statusline extension inspired by Amp's minimal design
 *
 * Replaces default footer with essential context:
 * - Active tool/operation
 * - Context usage % (color-coded by threshold)
 * - Current folder name
 * - Model name and thinking effort
 *
 * Colors adapt based on state:
 * - Context: green → yellow → red as usage increases
 * - Operations: accent for active, dim for idle
 * - Location: muted to stay out of the way
 *
 * Toggle with: /statusline
 */

import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

import type { AssistantMessage } from "@mariozechner/pi-ai";
import {
  type ExtensionAPI,
  type ExtensionContext,
  type Theme,
} from "@mariozechner/pi-coding-agent";

import { truncateToWidth, visibleWidth } from "@mariozechner/pi-tui";

const CLEAN_STATUSLINE_DEFAULT_ENABLED = true;
const BRANCH_CACHE_TTL_MS = 1_000;
const HIDDEN_BRANCHES = new Set(["main", "master"]);

type BranchCacheEntry = {
  branch: string | undefined;
  checkedAt: number;
};

const branchCache = new Map<string, BranchCacheEntry>();

function getVisibleGitBranch(cwd: string): string | undefined {
  const now = Date.now();
  const cached = branchCache.get(cwd);
  if (cached && now - cached.checkedAt < BRANCH_CACHE_TTL_MS) {
    return cached.branch;
  }

  const branch = readCurrentGitBranch(cwd);
  const visibleBranch = branch && !HIDDEN_BRANCHES.has(branch) ? branch : undefined;
  branchCache.set(cwd, { branch: visibleBranch, checkedAt: now });
  return visibleBranch;
}

function readCurrentGitBranch(cwd: string): string | undefined {
  try {
    const branch = execFileSync("git", ["branch", "--show-current"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return branch || undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// GitHub PR badge
//
// One async `gh` lookup per session (at startup). Afterwards the PR is
// discovered passively by watching for `gh pr create` tool calls, so steady
// state is zero network calls. The badge is rendered as an OSC 8 hyperlink in
// the footer, right after the context % section.
// ---------------------------------------------------------------------------

type PrInfo = { number: number; url: string; branch: string };

// The only shared state: written by the tool_result handler and the footer
// factory's startup lookup, read by render. null = no PR known.
let currentPr: PrInfo | null = null;

const PR_CREATE_RE = /\bgh\s+pr\s+create\b/;
const PR_URL_RE = /https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/pull\/(\d+)/;

/** Build a clickable OSC 8 hyperlink for a PR badge. */
function prLink(pr: PrInfo): string {
  return `\x1b]8;;${pr.url}\x1b\\PR #${pr.number}\x1b]8;;\x1b\\`;
}

/**
 * Look up the open PR for the current branch via the simplest `gh` command.
 * `gh pr view` auto-detects the repo (from cwd) and the current branch, so no
 * --repo/--head/remote parsing is needed. Returns null for any failure (no gh,
 * not authenticated, not a repo, no PR) or a non-open PR.
 */
async function resolveOpenPr(cwd: string): Promise<{ number: number; url: string } | null> {
  try {
    const { stdout } = await execFileAsync("gh", ["pr", "view", "--json", "number,url,state"], {
      cwd,
      timeout: 5_000, // don't let a hung process linger
    });
    const pr = JSON.parse(stdout) as { number?: number; url?: string; state?: string };
    if (pr.state !== "OPEN" || typeof pr.number !== "number" || !pr.url) return null;
    return { number: pr.number, url: pr.url };
  } catch {
    return null;
  }
}

export default function (pi: ExtensionAPI) {
  let enabled = CLEAN_STATUSLINE_DEFAULT_ENABLED;

  pi.registerCommand("statusline", {
    description: "Toggle clean statusline",
    handler: async (_args, ctx) => {
      enabled = !enabled;

      if (enabled) {
        setupFooter(ctx);
        ctx.ui.setEditorComponent(undefined);
        ctx.ui.notify("Clean statusline enabled", "info");
      } else {
        ctx.ui.setFooter(undefined);
        ctx.ui.setEditorComponent(undefined);
        ctx.ui.notify("Default footer restored", "info");
      }
    },
  });

  // Detect PRs created during the session. We only inspect `gh pr create`
  // commands (not arbitrary output), so an unrelated PR URL elsewhere in bash
  // output never triggers a false badge. The URL is parsed regardless of exit
  // status because when a PR already exists `gh pr create` errors with
  // "...already exists: <url>". This costs zero network calls.
  pi.on("tool_result", async (event, ctx) => {
    if (event.toolName !== "bash") return;
    const command = String((event.input as { command?: string }).command ?? "");
    if (!PR_CREATE_RE.test(command)) return;

    const text = event.content
      .filter((c): c is { type: "text"; text: string } => c.type === "text")
      .map((c) => c.text)
      .join("\n");
    const match = text.match(PR_URL_RE);
    if (!match) return;

    // Use the RAW branch name (not getVisibleGitBranch, which hides main/master)
    // so it matches the footerData.getGitBranch() value the render guard compares.
    const branch = readCurrentGitBranch(ctx.cwd) ?? "";
    currentPr = { number: Number(match[1]), url: match[0], branch };
    // No requestRender needed: the tool result itself triggers a render.
  });

  pi.on("session_start", async (_event, ctx) => {
    if (!enabled) return;
    // Reset session-scoped state so it never bleeds across /new, /resume, or fork.
    currentPr = null;
    ctx.ui.setEditorComponent(undefined);
    setupFooter(ctx);
  });

  // Clear the footer before the old session context becomes stale.
  // Without this, the TUI render timer can fire after shutdown and invoke
  // the captured ctx (e.g. ctx.getContextUsage()), which throws
  // "stale after session replacement or reload". A fresh footer is
  // re-installed by the session_start handler for the replacement session.
  pi.on("session_shutdown", async (_event, ctx) => {
    if (!ctx.hasUI) return;
    ctx.ui.setFooter(undefined);
    ctx.ui.setEditorComponent(undefined);
  });

  function setupFooter(ctx: ExtensionContext) {
    if (!ctx.hasUI) return;

    ctx.ui.setFooter((tui, theme, footerData) => {
      let disposed = false; // factory-local guard for the async startup lookup
      const unsub = footerData.onBranchChange(() => tui.requestRender());

      // One-time startup lookup: find an existing open PR for the current branch.
      // Async + non-blocking; render reads `currentPr` as soon as it resolves.
      const startupBranch = footerData.getGitBranch();
      if (startupBranch && !HIDDEN_BRANCHES.has(startupBranch)) {
        void resolveOpenPr(ctx.cwd).then((pr) => {
          if (disposed) return; // ctx/tui may be stale after shutdown
          if (pr && !currentPr) {
            // Don't clobber a PR already detected from `gh pr create` output.
            currentPr = { ...pr, branch: startupBranch };
            tui.requestRender();
          }
        });
      }

      return {
        dispose: () => {
          disposed = true;
          unsub();
        },
        invalidate() {},
        render(width: number): string[] {
          const leftParts: string[] = [];
          const rightParts: string[] = [];

          // Show extension statuses (e.g. plan mode) set via ctx.ui.setStatus()
          const statuses = footerData.getExtensionStatuses();
          for (const text of statuses.values()) {
            leftParts.push(text);
          }

          const formatTokens = (n: number) => {
            if (n >= 1_000_000) return `${Math.round(n / 1_000_000)}M`;
            if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
            return `${n}`;
          };

          let input = 0;
          let output = 0;
          let cacheRead = 0;
          let cacheWrite = 0;
          let cost = 0;
          let latestCacheHit: number | undefined;

          for (const entry of ctx.sessionManager.getEntries()) {
            let usage: AssistantMessage["usage"] | undefined;
            if (entry.type === "message" && entry.message.role === "assistant") {
              usage = (entry.message as AssistantMessage).usage;
            } else if (
              entry.type === "message" &&
              entry.message.role === "toolResult" &&
              entry.message.usage
            ) {
              usage = entry.message.usage;
            } else if (
              (entry.type === "branch_summary" || entry.type === "compaction") &&
              entry.usage
            ) {
              usage = entry.usage;
            }

            if (!usage) continue;
            input += usage.input;
            output += usage.output;
            cacheRead += usage.cacheRead;
            cacheWrite += usage.cacheWrite;
            cost += usage.cost.total;

            if (entry.type === "message" && entry.message.role === "assistant") {
              const promptTokens = usage.input + usage.cacheRead + usage.cacheWrite;
              if (promptTokens > 0) {
                latestCacheHit = (usage.cacheRead / promptTokens) * 100;
              }
            }
          }

          const usage = ctx.getContextUsage();
          const context = usage && typeof usage.percent === "number"
            ? `${usage.percent.toFixed(1)}% / ${formatTokens(usage.contextWindow)} (auto)`
            : "? / ? (auto)";
          leftParts.push(theme.fg("dim", [
            `TOKENS ↑${formatTokens(input)} ↓${formatTokens(output)}`,
            `CACHE R ${formatTokens(cacheRead)} H ${latestCacheHit?.toFixed(1) ?? "0.0"}%`,
            `COST $${cost.toFixed(3)}`,
            `CTX ${context}`,
          ].join(" · ")));

          // PR badge, right after the context % section. Branch guard avoids
          // showing a stale PR after a mid-session branch switch (no re-lookup).
          // `muted` keeps it subtle; the OSC 8 underline signals it's a link.
          if (currentPr && currentPr.branch === footerData.getGitBranch()) {
            leftParts.push(theme.fg("muted", prLink(currentPr)));
          }

          const provider = ctx.model?.provider;
          const modelId = ctx.model?.id || "no-model";
          const model = provider ? `${provider}/${modelId}` : modelId;
          const thinkingLevel = ctx.model?.reasoning ? pi.getThinkingLevel() : undefined;
          rightParts.push(theme.fg("dim", model));
          if (thinkingLevel) {
            rightParts.push(theme.fg("dim", thinkingLevel));
          }

          const home = process.env.HOME || "";
          const cwd = ctx.cwd;
          const displayPath =
            home && cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd;

          const separator = theme.fg("dim", " · ");
          // Keep footer flush: Pi already applies viewport padding, so adding
          // outer spaces here makes the statusline drift from surrounding text.
          const sidePadding = 0;
          const paddingWidth = sidePadding * 2;
          const sidePad = " ".repeat(sidePadding);

          const joinParts = (parts: string[]) => parts.join(separator);
          const totalWidth = (l: string[], r: string[]) =>
            visibleWidth(joinParts(l)) + visibleWidth(joinParts(r)) + paddingWidth;

          // Progressive truncation to fit the token row within the width:
          // 1. Try full content
          // 2. Truncate the model name
          // 3. Drop the right side entirely

          let activeLeft = [...leftParts];
          let activeRight = [...rightParts];

          const modelIdx = activeRight.length - 1;

          // Minimum gap between left and right
          const minGap = 1;

          const fits = (l: string[], r: string[]) =>
            totalWidth(l, r) + minGap <= width;

          if (!fits(activeLeft, activeRight) && modelIdx >= 0) {
            // Step 1: Truncate model name
            const available =
              width -
              visibleWidth(joinParts(activeLeft)) -
              paddingWidth -
              minGap;

            if (available > 8) {
              activeRight = [truncateToWidth(activeRight[modelIdx], available)];
            } else {
              // Step 2: Drop right side entirely
              activeRight = [];
            }
          }

          if (!fits(activeLeft, activeRight)) {
            // Final fallback: truncate the token summary to fit
            activeRight = [];
            activeLeft = [
              truncateToWidth(joinParts(activeLeft), width - paddingWidth),
            ];
          }

          const left = joinParts(activeLeft);
          const right = joinParts(activeRight);
          const gap = " ".repeat(
            Math.max(
              minGap,
              width - visibleWidth(left) - visibleWidth(right) - paddingWidth
            )
          );

          const tokenLine = truncateToWidth(
            `${sidePad}${left}${gap}${right}${sidePad}`,
            width
          );
          const branch = footerData.getGitBranch();
          const folderLabel = theme.fg("syntaxFunction", displayPath);
          const branchLabel = branch ? theme.fg("accent", ` · ${branch}`) : "";
          const folderLine = truncateToWidth(
            `${sidePad}${folderLabel}${branchLabel}${sidePad}`,
            width
          );

          return [folderLine, tokenLine];
        },
      };
    });
  }
}
