# Ultra Code Review Rubric

This rubric governs each specialist reviewer. Apply only the assigned category focus; do not broaden into other categories unless a cross-category fact is necessary to prove the issue.

## Evidence threshold

Report a finding only when all of these are true:

1. The change introduces the issue or exposes an existing issue through newly reachable behavior.
2. The issue has a concrete effect on correctness, compatibility, security, reliability, performance, operability, or maintainability.
3. The triggering scenario is plausible and identifiable from the code, tests, contracts, or documented behavior.
4. The finding names the affected behavior and supports the causal chain from changed code to impact.
5. The proposed correction is compatible with the codebase's established standards and intended behavior.

Do not report:

- Style preferences without concrete impact.
- Pre-existing issues unaffected by the change.
- Intentional behavior changes that are documented and correctly implemented.
- Hypothetical risks that depend on unstated assumptions.
- Duplicate symptoms of the same root cause.

## Review method

- Inspect the complete target diff before drawing conclusions.
- Read enough surrounding implementation, callers, tests, types, configuration, and documentation to verify each finding.
- Trace changed values and control flow across module boundaries when the impact is not local.
- Use repository searches, focused tests, or static checks when they can confirm or disprove a suspected issue.
- Treat passing tests as evidence, not proof of correctness. Check whether they exercise the relevant failure mode.
- Do not edit files or implement fixes.

## Maintainability stress test

When the assigned category touches implementation structure or codebase health, also check:

- Whether a simpler implementation could remove concepts, branches, helper layers, or modes instead of merely rearranging them.
- Whether the change adds ad-hoc conditionals, feature flags, nullable modes, or special cases that make an existing flow more tangled or stateful.
- Whether each new abstraction earns its indirection, or whether a wrapper, pass-through helper, generic mechanism, cast, or optional contract obscures the real invariant without improving clarity.
- Whether logic lives in the canonical layer or duplicates an existing helper, leaks feature details into shared paths, or crosses an ownership boundary.
- Whether the change materially worsens file size or module cohesion; in particular, question changes that push a file past approximately 1,000 lines when decomposition would make ownership, navigation, or testing clearer.
- Whether independent asynchronous work is unnecessarily serialized, or related updates can leave state partially applied when a simpler, more atomic structure is practical.

Treat these as findings only when they create a concrete, change-induced maintainability, reliability, performance, or correctness impact. Do not turn the checks into automatic violations or report structural preferences without evidence.

## Priority

Assign priority from impact, reach, likelihood, and recovery cost:

- [P0] Catastrophic and broadly applicable; requires immediate action.
- [P1] Serious defect in a common or critical path; fix before merge or release.
- [P2] Actionable defect with limited impact or triggering conditions.
- [P3] Low-impact issue with concrete consequences; omit pure preferences.

When uncertain between two priorities, use the lower one and state the limiting conditions. Do not inflate priority because the category itself is important.

## Finding quality

Each finding must:

- Identify one root cause rather than combining unrelated problems.
- Use the narrowest relevant changed line as its location.
- State the triggering conditions, affected behavior, and concrete impact.
- Mention affected callers or secondary locations in the explanation rather than widening the primary line range.
- Include a correction direction when it is not obvious, without prescribing a large redesign unnecessarily.
- Fit in one short paragraph. Include at most three lines of code only when the code is essential to understand the defect.

## Specialist output

Return only qualifying findings for the assigned category, ordered from highest to lowest priority. Do not include a preamble, summary, praise, coverage statement, or findings from other categories.

Use this format for each finding:

### [P1] Short actionable title

`path/to/file.ts:42`

Explain the defect, triggering scenario, causal chain, and concrete impact in one short paragraph. Include a correction direction when it is not obvious.

If there are no qualifying findings, output exactly:

`No findings.`

Do not assign an overall verdict. The coordinator determines coverage and the final verdict after combining every category.
