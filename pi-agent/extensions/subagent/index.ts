/**
 * launch_subagent — Spawn an isolated pi process with real-time streaming.
 *
 * Replaced the tmux/polling backend with direct spawn + --mode json.
 * Every assistant message and tool result is surfaced via onUpdate so the
 * TUI shows live progress instead of a blank wall.
 */

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Message } from "@earendil-works/pi-ai";
import { type ExtensionAPI, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Spacer, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_SUBAGENT_MODEL = "openai-codex/gpt-5.6-luna:medium";
const MAX_TITLE_LENGTH = 80;
const COLLAPSED_ITEM_COUNT = 10;

// ---------------------------------------------------------------------------
// Helpers — title
// ---------------------------------------------------------------------------

function formatTitle(title: string): string {
  const normalized = title.replace(/\s+/g, " ").trim() || "Untitled task";
  return normalized.length > MAX_TITLE_LENGTH
    ? `${normalized.slice(0, MAX_TITLE_LENGTH - 3)}...`
    : normalized;
}

function deriveTitle(prompt: string): string {
  const firstLine = prompt.split("\n").find((line) => line.trim()) || "Untitled task";
  return formatTitle(firstLine);
}

// ---------------------------------------------------------------------------
// Helpers — formatting
// ---------------------------------------------------------------------------

function formatTokens(count: number): string {
  if (count < 1000) return count.toString();
  if (count < 10000) return `${(count / 1000).toFixed(1)}k`;
  if (count < 1000000) return `${Math.round(count / 1000)}k`;
  return `${(count / 1000000).toFixed(1)}M`;
}

function formatUsageStats(
  usage: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    cost: number;
    contextTokens?: number;
    turns?: number;
  },
  model?: string,
): string {
  const parts: string[] = [];
  if (usage.turns) parts.push(`${usage.turns} turn${usage.turns > 1 ? "s" : ""}`);
  if (usage.input) parts.push(`↑${formatTokens(usage.input)}`);
  if (usage.output) parts.push(`↓${formatTokens(usage.output)}`);
  if (usage.cacheRead) parts.push(`R${formatTokens(usage.cacheRead)}`);
  if (usage.cacheWrite) parts.push(`W${formatTokens(usage.cacheWrite)}`);
  if (usage.cost) parts.push(`$${usage.cost.toFixed(4)}`);
  if (usage.contextTokens && usage.contextTokens > 0) {
    parts.push(`ctx:${formatTokens(usage.contextTokens)}`);
  }
  if (model) parts.push(model);
  return parts.join(" ");
}

function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${minutes}m ${secs}s`;
}

function formatToolCall(
  toolName: string,
  args: Record<string, unknown>,
  themeFg: (color: any, text: string) => string,
): string {
  const shortenPath = (p: string) => {
    const home = os.homedir();
    return p.startsWith(home) ? `~${p.slice(home.length)}` : p;
  };

  switch (toolName) {
    case "bash": {
      const command = (args.command as string) || "...";
      const preview = command.length > 60 ? `${command.slice(0, 60)}...` : command;
      return themeFg("muted", "$ ") + themeFg("toolOutput", preview);
    }
    case "read": {
      const rawPath = (args.file_path || args.path || "...") as string;
      const filePath = shortenPath(rawPath);
      const offset = args.offset as number | undefined;
      const limit = args.limit as number | undefined;
      let text = themeFg("accent", filePath);
      if (offset !== undefined || limit !== undefined) {
        const startLine = offset ?? 1;
        const endLine = limit !== undefined ? startLine + limit - 1 : "";
        text += themeFg("warning", `:${startLine}${endLine ? `-${endLine}` : ""}`);
      }
      return themeFg("muted", "read ") + text;
    }
    case "write": {
      const rawPath = (args.file_path || args.path || "...") as string;
      const filePath = shortenPath(rawPath);
      const content = (args.content || "") as string;
      const lines = content.split("\n").length;
      let text = themeFg("muted", "write ") + themeFg("accent", filePath);
      if (lines > 1) text += themeFg("dim", ` (${lines} lines)`);
      return text;
    }
    case "edit": {
      const rawPath = (args.file_path || args.path || "...") as string;
      return themeFg("muted", "edit ") + themeFg("accent", shortenPath(rawPath));
    }
    default: {
      const argsStr = JSON.stringify(args);
      const preview = argsStr.length > 50 ? `${argsStr.slice(0, 50)}...` : argsStr;
      return themeFg("accent", toolName) + themeFg("dim", ` ${preview}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers — pi invocation
// ---------------------------------------------------------------------------

function getPiInvocation(args: string[]): { command: string; args: string[] } {
  const currentScript = process.argv[1];
  const isBunVirtualScript = currentScript?.startsWith("/$bunfs/root/");
  if (currentScript && !isBunVirtualScript && fs.existsSync(currentScript)) {
    return { command: process.execPath, args: [currentScript, ...args] };
  }

  const execName = path.basename(process.execPath).toLowerCase();
  const isGenericRuntime = /^(node|bun)(\.exe)?$/.test(execName);
  if (!isGenericRuntime) {
    return { command: process.execPath, args };
  }

  return { command: "pi", args };
}

// ---------------------------------------------------------------------------
// Helpers — message extraction
// ---------------------------------------------------------------------------

function getFinalOutput(messages: Message[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === "assistant") {
      for (const part of msg.content) {
        if (part.type === "text") return part.text;
      }
    }
  }
  return "";
}

type DisplayItem =
  | { type: "text"; text: string }
  | { type: "toolCall"; name: string; args: Record<string, any> };

function getDisplayItems(messages: Message[]): DisplayItem[] {
  const items: DisplayItem[] = [];
  for (const msg of messages) {
    if (msg.role === "assistant") {
      for (const part of msg.content) {
        if (part.type === "text") items.push({ type: "text", text: part.text });
        else if (part.type === "toolCall")
          items.push({ type: "toolCall", name: part.name, args: part.arguments });
      }
    }
  }
  return items;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UsageStats {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
  contextTokens: number;
  turns: number;
}

interface SubagentDetails {
  title: string;
  prompt: string;
  model?: string;
  exitCode: number;
  messages: Message[];
  stderr: string;
  usage: UsageStats;
  stopReason?: string;
  errorMessage?: string;
  duration: number;
  aborted: boolean;
}

function isFailedResult(r: SubagentDetails): boolean {
  return r.exitCode !== 0 || r.stopReason === "error" || r.stopReason === "aborted" || r.aborted;
}

// ---------------------------------------------------------------------------
// Extension
// ---------------------------------------------------------------------------

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setWidget("subagent-list", undefined);
  });

  pi.registerTool({
    name: "launch_subagent",
    label: "Launch Sub-agent",
    description:
      "Launch a sub-agent pi process in a background tmux session with clean conversation context. " +
      "Use for parallel research, isolated exploration, or context-heavy tasks. " +
      "Include all necessary context in the prompt — the sub-agent has no access to this conversation.",
    promptSnippet: "Launch a sub-agent in a background tmux session for isolated work",
    promptGuidelines: [
      "Use launch_subagent for parallel work: spawn one sub-agent per concern.",
      "Always summarize sub-agent results for the user — do not show raw stdout verbatim unless asked.",
      "Include all relevant file paths, code context, and explicit instructions in the sub-agent prompt.",
      "Give every launch_subagent call a concise title describing the delegated task.",
      "Prefer spawning independent sub-agents in a single turn so pi runs them in parallel.",
    ],
    parameters: Type.Object({
      title: Type.String({
        minLength: 1,
        maxLength: MAX_TITLE_LENGTH,
        description: "Concise title for the delegated task, shown in the conversation.",
      }),
      prompt: Type.String({
        description: "Complete prompt with all context the sub-agent needs.",
      }),
      model: Type.Optional(
        Type.String({
          description:
            "Model in provider/id format. " +
            "Defaults to PI_SUBAGENT_MODEL, then openai-codex/gpt-5.6-luna with medium reasoning.",
        }),
      ),
      timeout: Type.Optional(
        Type.Number({ description: "Timeout in seconds. Default: 1200 (20 min)." }),
      ),
    }),
    prepareArguments(args) {
      if (!args || typeof args !== "object") return args;
      const input = args as { title?: unknown; prompt?: unknown };
      if (typeof input.title === "string") return { ...input, title: formatTitle(input.title) };
      if (typeof input.prompt !== "string") return args;
      return { ...input, title: deriveTitle(input.prompt) };
    },

    // -----------------------------------------------------------------------
    // Execute
    // -----------------------------------------------------------------------

    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      const model = params.model || process.env.PI_SUBAGENT_MODEL || DEFAULT_SUBAGENT_MODEL;
      const timeoutSec = params.timeout ?? 1200;
      const startTime = Date.now();

      // Build the empty result that we'll fill in as messages arrive.
      let result: SubagentDetails = {
        title: params.title,
        prompt: params.prompt,
        model,
        exitCode: -1,
        messages: [],
        stderr: "",
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, contextTokens: 0, turns: 0 },
        duration: 0,
        aborted: false,
      };

      const emitUpdate = () => {
        onUpdate?.({
          content: [{ type: "text", text: getFinalOutput(result.messages) || "(running...)" }],
          details: { ...result },
        });
      };

      // Build pi invocation
      const args: string[] = [
        "--mode", "json",
        "-p",
        "--no-session",
        "--exclude-tools", "launch_subagent",
      ];
      if (model) args.push("--model", model);
      // Prompt goes as positional arg
      args.push(params.prompt);

      const exitCode = await new Promise<number>((resolve) => {
        const invocation = getPiInvocation(args);
        const proc = spawn(invocation.command, invocation.args, {
          cwd: ctx.cwd,
          shell: false,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let buffer = "";

        const processLine = (line: string) => {
          if (!line.trim()) return;
          let event: any;
          try {
            event = JSON.parse(line);
          } catch {
            return; // skip incomplete / non-JSON lines
          }

          if (event.type === "message_end" && event.message) {
            const msg = event.message as Message;
            result.messages.push(msg);

            if (msg.role === "assistant") {
              result.usage.turns++;
              const usage = msg.usage;
              if (usage) {
                result.usage.input += usage.input || 0;
                result.usage.output += usage.output || 0;
                result.usage.cacheRead += usage.cacheRead || 0;
                result.usage.cacheWrite += usage.cacheWrite || 0;
                result.usage.cost += usage.cost?.total || 0;
                result.usage.contextTokens = (usage as any).contextTokens ?? 0;
              }
              if (!result.model && msg.model) result.model = msg.model;
              if (msg.stopReason) result.stopReason = msg.stopReason;
              if (msg.errorMessage) result.errorMessage = msg.errorMessage;
            }
            emitUpdate();
          }

          if (event.type === "tool_result_end" && event.message) {
            result.messages.push(event.message as Message);
            emitUpdate();
          }
        };

        proc.stdout.on("data", (data: Buffer) => {
          buffer += data.toString();
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) processLine(line);
        });

        proc.stderr.on("data", (data: Buffer) => {
          result.stderr += data.toString();
        });

        // Timeout guard
        const timeoutHandle = setTimeout(() => {
          proc.kill("SIGTERM");
          setTimeout(() => { if (!proc.killed) proc.kill("SIGKILL"); }, 5000);
        }, timeoutSec * 1000);

        let resolved = false;
        const finish = (code: number) => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timeoutHandle);
          // Flush remaining buffer
          if (buffer.trim()) processLine(buffer);
          resolve(code);
        };

        proc.on("close", (code) => finish(code ?? 0));
        proc.on("error", () => finish(1));

        // Abort signal
        if (signal) {
          const killProc = () => {
            result.aborted = true;
            proc.kill("SIGTERM");
            setTimeout(() => { if (!proc.killed) proc.kill("SIGKILL"); }, 5000);
          };
          if (signal.aborted) {
            killProc();
          } else {
            signal.addEventListener("abort", killProc, { once: true });
          }
        }
      });

      result.exitCode = exitCode;
      result.duration = Date.now() - startTime;

      const failed = isFailedResult(result);

      return {
        content: [
          {
            type: "text",
            text: failed
              ? `Sub-agent failed: ${result.errorMessage || result.stderr || getFinalOutput(result.messages) || "no output"}`
              : getFinalOutput(result.messages) || "(no output)",
          },
        ],
        details: result,
        isError: failed,
      };
    },

    // -----------------------------------------------------------------------
    // Render — call (before execution)
    // -----------------------------------------------------------------------

    renderCall(args, theme) {
      const title = args.title
        ? formatTitle(args.title)
        : deriveTitle(args.prompt || "Untitled task");
      const modelName = args.model || process.env.PI_SUBAGENT_MODEL || DEFAULT_SUBAGENT_MODEL;
      return new Text(
        theme.fg("toolTitle", theme.bold("subagent: ")) +
          theme.fg("accent", title) +
          theme.fg("dim", `  [${modelName}]`),
        0,
        0,
      );
    },

    // -----------------------------------------------------------------------
    // Render — result (after execution)
    // -----------------------------------------------------------------------

    renderResult(result, { expanded }, theme, _context) {
      const details = result.details as SubagentDetails | undefined;
      if (!details || details.exitCode === -1) {
        const text = result.content[0];
        return new Text(text?.type === "text" ? text.text : "(running...)", 0, 0);
      }

      const mdTheme = getMarkdownTheme();
      const failed = isFailedResult(details);
      const icon = failed ? theme.fg("error", "✗") : theme.fg("success", "✓");
      const displayItems = getDisplayItems(details.messages);
      const finalOutput = getFinalOutput(details.messages);

      // ── Expanded view ────────────────────────────────────────────────

      if (expanded) {
        const container = new Container();

        // Header
        let header = `${icon} ${theme.fg("toolTitle", theme.bold(details.title))}`;
        if (details.model) header += theme.fg("dim", `  [${details.model}]`);
        if (failed && details.stopReason)
          header += ` ${theme.fg("error", `[${details.stopReason}]`)}`;
        header += theme.fg("dim", `  ${formatDuration(details.duration)}`);
        container.addChild(new Text(header, 0, 0));

        if (failed && details.errorMessage)
          container.addChild(new Text(theme.fg("error", `Error: ${details.errorMessage}`), 0, 0));
        if (details.stderr.trim())
          container.addChild(new Text(theme.fg("muted", details.stderr.trim()), 0, 0));

        // Task
        container.addChild(new Spacer(1));
        container.addChild(new Text(theme.fg("muted", "─── Task ───"), 0, 0));
        container.addChild(new Text(theme.fg("dim", details.prompt), 0, 0));

        // Output
        if (displayItems.length > 0 || finalOutput) {
          container.addChild(new Spacer(1));
          container.addChild(new Text(theme.fg("muted", "─── Output ───"), 0, 0));

          for (const item of displayItems) {
            if (item.type === "toolCall") {
              container.addChild(
                new Text(
                  theme.fg("muted", "→ ") +
                    formatToolCall(item.name, item.args, theme.fg.bind(theme)),
                  0,
                  0,
                ),
              );
            }
          }

          if (finalOutput) {
            container.addChild(new Spacer(1));
            container.addChild(new Markdown(finalOutput.trim(), 0, 0, mdTheme));
          }
        }

        // Stats
        const usageStr = formatUsageStats(details.usage, details.model);
        if (usageStr) {
          container.addChild(new Spacer(1));
          container.addChild(new Text(theme.fg("dim", usageStr), 0, 0));
        }

        return container;
      }

      // ── Collapsed view ───────────────────────────────────────────────

      let text = `${icon} ${theme.fg("toolTitle", theme.bold(details.title))}`;
      if (details.model) text += theme.fg("dim", `  [${details.model}]`);
      if (failed && details.stopReason)
        text += ` ${theme.fg("error", `[${details.stopReason}]`)}`;
      text += theme.fg("dim", `  ${formatDuration(details.duration)}`);

      if (failed && details.errorMessage)
        text += `\n${theme.fg("error", `Error: ${details.errorMessage}`)}`;

      if (displayItems.length === 0 && !finalOutput) {
        text += `\n${theme.fg("muted", "(no output)")}`;
      } else {
        // Show last N items
        const shown = displayItems.slice(-COLLAPSED_ITEM_COUNT);
        const skipped = displayItems.length > COLLAPSED_ITEM_COUNT
          ? displayItems.length - COLLAPSED_ITEM_COUNT
          : 0;

        if (skipped > 0)
          text += `\n${theme.fg("muted", `... ${skipped} earlier items`)}`;

        for (const item of shown) {
          if (item.type === "text") {
            const preview = item.text.split("\n").slice(0, 2).join("\n");
            text += `\n${theme.fg("toolOutput", preview)}`;
          } else {
            text += `\n${theme.fg("muted", "→ ")}${formatToolCall(item.name, item.args, theme.fg.bind(theme))}`;
          }
        }

        if (displayItems.length > COLLAPSED_ITEM_COUNT)
          text += `\n${theme.fg("muted", "(Ctrl+O to expand)")}`;
      }

      const usageStr = formatUsageStats(details.usage);
      if (usageStr) text += `\n${theme.fg("dim", usageStr)}`;

      return new Text(text, 0, 0);
    },
  });
}
