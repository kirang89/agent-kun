/**
 * /simplify — Review a PR or local diff for refactoring opportunities.
 *
 * Gathers a diff (from a PR or local git) + project standards (AGENTS.md, CLAUDE.md),
 * then injects a user message instructing the LLM to audit and report simplifications.
 *
 * Usage:
 *   /simplify                              # pick a diff source interactively
 *   /simplify 55                           # PR number on current repo
 *   /simplify owner/repo#55                # cross-repo PR
 *   /simplify https://github.com/o/r/pull/5 # full PR URL
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSimplifyPrompt } from "./prompt";

// ---- types ----

type DiffSource =
  | { kind: "pr"; owner: string; repo: string; number: number }
  | { kind: "unstaged" }
  | { kind: "staged" }
  | { kind: "branch"; base: string };

type Exec = ExtensionAPI["exec"];

// ---- async git helpers (all I/O goes through pi.exec — never blocks the TUI) ----

async function git(exec: Exec, cwd: string, args: string[]): Promise<string> {
  const r = await exec("git", args, { cwd });
  if (r.code !== 0) {
    throw new Error(r.stderr.trim() || `git ${args.join(" ")} exited ${r.code}`);
  }
  return r.stdout.trim();
}

async function gitOrNull(exec: Exec, cwd: string, args: string[]): Promise<string | null> {
  try { return await git(exec, cwd, args); } catch { return null; }
}

async function isGitRepo(exec: Exec, cwd: string): Promise<boolean> {
  return (await gitOrNull(exec, cwd, ["rev-parse", "--git-dir"])) !== null;
}

async function getDefaultBranch(exec: Exec, cwd: string): Promise<string> {
  const fromRemote = await gitOrNull(exec, cwd, ["symbolic-ref", "refs/remotes/origin/HEAD"]);
  if (fromRemote) {
    const m = fromRemote.match(/refs\/remotes\/origin\/(.+)$/);
    if (m) return m[1];
  }
  if (await gitOrNull(exec, cwd, ["rev-parse", "--verify", "main"])) return "main";
  if (await gitOrNull(exec, cwd, ["rev-parse", "--verify", "master"])) return "master";
  return "main";
}

async function getCurrentBranch(exec: Exec, cwd: string): Promise<string | null> {
  return gitOrNull(exec, cwd, ["branch", "--show-current"]);
}

// ---- diff sources ----

async function fetchPrDiff(
  exec: Exec,
  owner: string,
  repo: string,
  prNumber: number,
): Promise<string> {
  const r = await exec(
    "gh",
    ["pr", "diff", String(prNumber), "--repo", `${owner}/${repo}`, "--color=never"],
    { timeout: 30_000 },
  );
  if (r.code !== 0) {
    throw new Error(r.stderr.trim() || `gh pr diff exited ${r.code}`);
  }
  return r.stdout.trim();
}

function fetchLocalDiff(exec: Exec, cwd: string, source: DiffSource): Promise<string> {
  const baseArgs = ["diff", "--no-ext-diff", "--color=never"];
  switch (source.kind) {
    case "unstaged":
      return git(exec, cwd, baseArgs);
    case "staged":
      return git(exec, cwd, [...baseArgs, "--cached"]);
    case "branch":
      return git(exec, cwd, [...baseArgs, `${source.base}...HEAD`]);
    default:
      throw new Error(`fetchLocalDiff called with ${source.kind}`);
  }
}

function diffLabel(source: DiffSource): string {
  switch (source.kind) {
    case "pr":
      return `PR ${source.owner}/${source.repo}#${source.number}`;
    case "unstaged":
      return "unstaged changes";
    case "staged":
      return "staged changes";
    case "branch":
      return `branch vs ${source.base}`;
  }
}

// ---- PR parsing ----

async function parsePrRef(
  exec: Exec,
  raw: string,
  cwd: string,
): Promise<{ owner: string; repo: string; number: number } | null> {
  const urlMatch = raw.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/,
  );
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2], number: parseInt(urlMatch[3], 10) };
  }

  const crossRef = raw.match(/^([^/]+)\/([^#]+)#(\d+)$/);
  if (crossRef) {
    return { owner: crossRef[1], repo: crossRef[2], number: parseInt(crossRef[3], 10) };
  }

  const num = parseInt(raw, 10);
  if (!isNaN(num) && String(num) === raw.trim()) {
    const resolved = await resolveRepoFromGit(exec, cwd);
    if (resolved) return { ...resolved, number: num };
  }

  return null;
}

async function resolveRepoFromGit(
  exec: Exec,
  cwd: string,
): Promise<{ owner: string; repo: string } | null> {
  const url = await gitOrNull(exec, cwd, ["remote", "get-url", "origin"]);
  if (!url) return null;
  // Handles git@github.com:o/r.git, https://github.com/o/r.git, git+ssh://git@github.com/o/r.git
  const m = url.match(/[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

// ---- gh cli ----

async function hasGh(exec: Exec): Promise<boolean> {
  try {
    return (await exec("gh", ["--version"])).code === 0;
  } catch {
    return false;
  }
}

// ---- project files ----

function gatherStandards(cwd: string): string | null {
  const parts: string[] = [];
  for (const f of ["AGENTS.md", "CLAUDE.md"]) {
    try {
      parts.push(`# ${f}\n${readFileSync(join(cwd, f), "utf8")}`);
    } catch { /* file doesn't exist */ }
  }
  return parts.length > 0 ? parts.join("\n\n") : null;
}

// ---- interactive picker ----

interface PickerChoice {
  label: string;
  source: DiffSource;
}

async function buildPickerChoices(exec: Exec, cwd: string): Promise<PickerChoice[]> {
  const choices: PickerChoice[] = [];

  if (await isGitRepo(exec, cwd)) {
    choices.push({ label: "Unstaged changes", source: { kind: "unstaged" } });
    choices.push({ label: "Staged changes", source: { kind: "staged" } });

    const [curBranch, base] = await Promise.all([
      getCurrentBranch(exec, cwd),
      getDefaultBranch(exec, cwd),
    ]);
    if (curBranch && curBranch !== base) {
      choices.push({ label: `Branch vs ${base}`, source: { kind: "branch", base } });
    }
  }

  choices.push({ label: "GitHub PR…", source: { kind: "pr", owner: "", repo: "", number: 0 } });
  return choices;
}

// ---- extension ----

export default function simplifyExtension(pi: ExtensionAPI) {
  pi.registerCommand("simplify", {
    description: "Audit a PR or local diff for refactoring opportunities",
    handler: async (args, ctx) => {
      const trimmed = args.trim();

      if (!ctx.isIdle()) {
        ctx.ui.notify("Agent is busy. Wait for it to finish before running /simplify.", "warning");
        return;
      }

      let source: DiffSource;

      // ---- resolve the diff source ----

      if (trimmed) {
        const pr = await parsePrRef(pi.exec, trimmed, ctx.cwd);
        if (pr) {
          source = { kind: "pr", ...pr };
        } else {
          ctx.ui.notify(
            `Could not parse "${trimmed}" as a PR reference. Use a PR number, owner/repo#N, or full URL.`,
            "error",
          );
          return;
        }
      } else {
        // No argument — interactive selection
        if (!ctx.hasUI) {
          ctx.ui.notify("Provide a PR reference: /simplify <pr-number | URL>", "warning");
          return;
        }

        const choices = await buildPickerChoices(pi.exec, ctx.cwd);
        const pick = await ctx.ui.select(
          "What diff should /simplify audit?",
          choices.map((c) => c.label),
        );
        if (!pick) return;

        const choice = choices.find((c) => c.label === pick);
        if (!choice) return;

        if (choice.source.kind === "pr") {
          const prInput = await ctx.ui.input(
            "Enter PR number or URL:",
            "e.g. 55, owner/repo#55, or full URL",
          );
          if (!prInput) return;
          const pr = await parsePrRef(pi.exec, prInput.trim(), ctx.cwd);
          if (!pr) {
            ctx.ui.notify(`Could not parse "${prInput}" as a PR reference.`, "error");
            return;
          }
          source = { kind: "pr", ...pr };
        } else {
          source = choice.source;
        }
      }

      // ---- fetch diff (async — TUI stays responsive) ----

      const label = diffLabel(source);
      ctx.ui.setStatus("simplify", `Fetching ${label}…`);

      let diff: string;
      try {
        if (source.kind === "pr") {
          if (!(await hasGh(pi.exec))) {
            ctx.ui.notify("GitHub CLI (`gh`) is not installed or not authenticated.", "error");
            return;
          }
          diff = await fetchPrDiff(pi.exec, source.owner, source.repo, source.number);
        } else {
          diff = await fetchLocalDiff(pi.exec, ctx.cwd, source);
        }
      } catch (err: any) {
        ctx.ui.notify(`Failed to fetch diff: ${err?.message ?? String(err)}`, "error");
        return;
      } finally {
        ctx.ui.setStatus("simplify", undefined);
      }

      if (!diff) {
        ctx.ui.notify(`No diff found for ${label}.`, "warning");
        return;
      }

      // ---- warn on large diffs ----

      const lineCount = diff.split("\n").length;
      if (lineCount > 2000) {
        ctx.ui.notify(
          `Large diff (${lineCount} lines). The report may be less thorough — consider a narrower diff.`,
          "warning",
        );
      }

      // ---- gather standards & inject ----

      const standards = gatherStandards(ctx.cwd);
      const prompt = buildSimplifyPrompt(diff, standards, label);

      ctx.ui.notify(`Loaded ${label} (${lineCount} lines). Auditing…`, "info");
      pi.sendUserMessage(prompt);
    },
  });
}
