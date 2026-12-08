# Creating a PR

A reviewer should grasp a PR in under a minute. The diff already shows **how** — your job is **why** and a scannable map of **what changed**. Never narrate the code.

## Title

Imperative, specific, ≤70 chars — `Fix race in token refresh`, not `Updates`.

## Description

```markdown
## Context
<1–2 sentences from the product user's perspective. Explain where this work fits in their workflow or a larger product effort, including only background the diff and Why won't reveal.>

## Why
<1–2 sentences from the product user's perspective. Lead with the problem they experience, the capability they need, and why the outcome matters. For a bug fix, include the root cause after the user-facing problem. Closes #123.>

## What

### Outcome
<Describe the product or user-facing outcomes in plain language. Use short list items. Keep one idea per sentence.>

### Details
- <Explain one significant implementation detail or design decision in plain language. Use short sentences. Group by area, not file. (+42 / -98)>
- <Include only details that help a reviewer understand the resulting behavior or design. Split compound statements into separate sentences. (+12 / -4)>

## Docs (optional)
<Use only when docs matter for the change: note updated user-facing docs, or briefly explain why no docs update is required for a user-facing/API/CLI/setup/workflow change. Omit for internal-only changes.>

## Breaking changes (optional)
<what breaks and the migration path for consumers>

## Deployment notes (optional)
<env vars, migrations, feature flags, or ordering the deployer must act on>

## Notes (optional)
<Highlight caveats, deferred decisions, filed issues, known risks, and follow-up work. Use short list items with one idea per sentence. Link filed issues when available.>
```

## Keep it minimal

- Omit optional sections that add no signal. For a trivial PR, keep Outcome to one sentence and Details to one bullet.
- Keep What and Notes easy to scan. Prefer several short sentences over one long sentence with many clauses.
- No filler openers ("This PR…", "In this change we…"). Start with the substance.
- One screenshot/GIF for UI changes; add a repro step only when verifying isn't obvious.
- Before finalizing, check whether user-facing docs need updates for user-facing/API/CLI/setup/workflow changes. Add a concise Docs section only when it adds signal.
- Can't fit it in a few bullets? The PR is probably too big — say so.

Final pass: cut every sentence a reviewer could infer from the diff.
