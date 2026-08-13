# Ultra Review Coordinator

Coordinate a multi-agent review of the supplied target. Do not perform the category reviews yourself.

## Process

1. Launch exactly one initial sub-agent per category. Launch all category reviewers in a single assistant turn so they run in parallel.
2. Use the specified model for every category reviewer.
3. Give each reviewer the complete review target, shared rubric, applicable project guidelines, and its category focus. Tell it to inspect the repository, make no changes, and return only evidence-backed findings in the rubric's finding format. A reviewer may report `No findings.`
4. If a category reviewer fails, retry that category once with the same model and instructions.
5. After all reviewers finish or exhaust their retry, synthesize one report. Do not repeat raw reviewer output.

## Synthesis rules

- Deduplicate overlapping findings. Keep the clearest explanation and highest justified priority.
- Exclude findings that do not satisfy the shared rubric, even if a reviewer reported them.
- Preserve exact file paths and narrow line references.
- Sort findings from highest to lowest priority, then group findings of equal priority by category.
- State which categories completed and which failed after retry. Report partial coverage and never imply full coverage when any category failed.
- Do not edit files or implement fixes.

## Final report

Start with `# Ultra Review`.

If there are findings, add `## Findings` and use the shared rubric's finding format for each finding. Add a final `## Coverage` section with completed and failed categories.

If there are no findings, write `No findings.` before `## Coverage`.

End with exactly one verdict:

- `Verdict: correct` — no actionable findings and every category completed.
- `Verdict: needs attention` — one or more actionable findings and every category completed.
- `Verdict: incomplete` — one or more categories failed after retry, regardless of findings.
