import { promises as fs } from "node:fs";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import {
  composeReviewPrompt,
  registerReviewExtension,
  type ReviewPromptContext,
} from "../review/core.ts";

export const REVIEW_ULTRA_MODEL = "openai-codex/gpt-5.6-sol:medium";

export type ReviewCategory = {
  name: string;
  focus: string;
};

export const REVIEW_ULTRA_CATEGORIES: readonly ReviewCategory[] = [
  {
    name: "Correctness & regressions",
    focus:
      "Find incorrect behavior, broken invariants, unintended state transitions, and regressions in callers or workflows affected by the change. Trace behavior beyond the immediate diff when needed.",
  },
  {
    name: "Compatibility & contracts",
    focus:
      "Review interfaces, schemas, configuration, serialized formats, migrations, and observable behavior for backward-compatibility breaks or undocumented contract changes.",
  },
  {
    name: "Design clarity & abstractions",
    focus:
      "Review names, control flow, contracts, coupling, module seams, and abstractions for concrete maintenance or correctness risks. Flag leaky, shallow, duplicated, or misuse-prone interfaces.",
  },
  {
    name: "Dependencies & architecture",
    focus:
      "Review new packages and module dependencies for necessity, version pinning, risk, cycles, boundary violations, inappropriate layer coupling, and erosion of the established architecture.",
  },
  {
    name: "Reliability & boundaries",
    focus:
      "Review input validation, error handling, cleanup, retries, timeouts, partial success, resource ownership, and failure observability at system boundaries and critical workflows.",
  },
  {
    name: "Tests & test coherence",
    focus:
      "Review whether tests cover changed behavior, regressions, failure paths, and boundaries through public interfaces. Find weak, contradictory, tautological, stale, or implementation-coupled tests.",
  },
  {
    name: "Edge cases & concurrency",
    focus:
      "Review empty, missing, malformed, duplicate, maximum-size, and boundary inputs plus order dependence, retries, partial failures, races, atomicity, and concurrent state transitions.",
  },
  {
    name: "Security & privacy",
    focus:
      "Review trust boundaries, identity, authorization, least privilege, injection paths, secrets, sensitive data, secure failure, and confidentiality and integrity across storage, transport, logs, and output.",
  },
  {
    name: "Performance & resources",
    focus:
      "Review algorithmic regressions, repeated work, unbounded growth, excessive I/O, memory retention, resource leaks, hot-path costs, and behavior under realistic load or large inputs.",
  },
  {
    name: "Documentation & operability",
    focus:
      "Review user and operator documentation, migrations, configuration, diagnostics, logging, rollout safety, recovery, monitoring, and changes that increase production or on-call risk.",
  },
] as const;

const COORDINATOR_URL = new URL("./coordinator.md", import.meta.url);
const RUBRIC_URL = new URL("./rubric.md", import.meta.url);

export async function loadUltraReviewRubric(): Promise<string> {
  const rubric = (await fs.readFile(RUBRIC_URL, "utf8")).trim();
  if (!rubric) {
    throw new Error(`Ultra review rubric is empty: ${RUBRIC_URL.pathname}`);
  }
  return rubric;
}

export async function loadUltraReviewInstructions(): Promise<string> {
  const instructions = (await fs.readFile(COORDINATOR_URL, "utf8")).trim();
  if (!instructions) {
    throw new Error(
      `Ultra review instructions are empty: ${COORDINATOR_URL.pathname}`,
    );
  }
  return instructions;
}

export type UltraReviewPromptInput = ReviewPromptContext & {
  coordinatorInstructions: string;
};

export function composeUltraReviewPrompt({
  targetPrompt,
  projectGuidelines,
  reviewRubric,
  coordinatorInstructions,
}: UltraReviewPromptInput): string {
  const sharedReviewContext = composeReviewPrompt(
    targetPrompt,
    projectGuidelines,
    reviewRubric,
  );
  const categories = REVIEW_ULTRA_CATEGORIES.map(
    (category, index) =>
      `${index + 1}. **${category.name}**\n   ${category.focus}`,
  ).join("\n");

  return `${sharedReviewContext}\n\n---\n\n${coordinatorInstructions}\n\n## Category reviewers\n\nUse \`${REVIEW_ULTRA_MODEL}\` for every reviewer.\n\n${categories}`;
}

export default async function reviewUltraExtension(pi: ExtensionAPI) {
  const coordinatorInstructions = await loadUltraReviewInstructions();

  await registerReviewExtension(pi, {
    commandName: "review-ultra",
    commandDescription:
      "Review code changes in parallel across ten specialist categories",
    branchLabel: "code-review-ultra",
    ownsReviewLifecycle: false,
    loadRubric: loadUltraReviewRubric,
    composePrompt: (context) =>
      composeUltraReviewPrompt({
        ...context,
        coordinatorInstructions,
      }),
  });
}
