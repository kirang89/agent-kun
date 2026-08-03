/**
 * Prompt template for /simplify.
 *
 * Builds the user message injected into the session that instructs the LLM
 * to audit a diff and produce a prioritised report of simplification opportunities.
 */

const HEADER = (label: string) =>
  `/simplify ${label}

Audit the diff below and produce a prioritised report of simplification opportunities.`;

const PRINCIPLES = [
  "**Clarity** — make intent obvious at the call site without reading the implementation:",
  "  - Rename to match the caller's mental model of the domain",
  "  - Flatten deep nesting (invert conditionals, use early returns, extract helpers)",
  "  - Reduce concept count: cut wrappers, builders, flags, and indirection that don't earn clear caller value",
  "  - Extract logic repeated 3+ times into a well-named function",
  "  - Keep comments that explain rationale, business rules, or non-obvious intent; strip the rest",
  "**Balance** — make exported surfaces predictable and functions single-purpose:",
  "  - Every public function: name, inputs, return value, failure behaviour — all predictable without reading the body",
  "  - Prefer clarity over brevity; one concern per function",
  "  - When designs tie on clarity, pick the one with the simpler contract",
  "**Design** (reinforcing AGENTS.md / CLAUDE.md below):",
  "  - Validate inputs at boundaries; throw early with a clear message",
  "  - Prefer pure functions; pass state explicitly",
  "  - Catch only where you can recover meaningfully",
  "  - Keep framework and plumbing at the edge; separate I/O, logic, and presentation",
  "  - Use types that rule out invalid states; keep functions small",
];

const BOUNDARIES = [
  "**Boundaries** — do not suggest changes that:",
  "  - Break strong local conventions that already make the public surface clear",
  "  - Introduce new frameworks, result helpers, or schema libraries the project doesn't already use",
  "  - Replace a familiar pattern where the migration cost outweighs the clarity gain",
  "  - Dig into intentionally complex internals behind a stable interface — simplify the public contract instead",
];

const PROCESS = [
  "**Process**:",
  "1. Read each changed file",
  "2. Identify concrete improvements using the principles above",
  "3. Score each finding by impact (1 = cosmetic, 5 = structural win)",
  "4. Produce a prioritised report (highest impact first). For each finding include:",
  "   - File and line range",
  "   - What's wrong (one sentence)",
  "   - Suggested fix (before/after snippet)",
  "   - Impact score (1–5) with a one-sentence rationale",
  "5. Flag anything needing broader changes for a separate follow-up",
  "Audit only — do not modify any code.",
];

export function buildSimplifyPrompt(
  diff: string,
  standards: string | null,
  label: string,
): string {
  const sections: string[] = [
    HEADER(label),
    PRINCIPLES.join("\n"),
    BOUNDARIES.join("\n"),
    PROCESS.join("\n"),
  ];

  if (standards) {
    sections.push(
      `**Project standards** (from AGENTS.md / CLAUDE.md):\n\`\`\`\n${standards}\n\`\`\``,
    );
  }

  sections.push(
    `**Diff to review** (${label}):\n\`\`\`diff\n${diff}\n\`\`\``,
  );

  return sections.join("\n\n");
}
