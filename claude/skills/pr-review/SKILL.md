---
name: pr-review
description: Review a diff, branch or pull request for correctness gaps, test gaps and simplifications, or validate feedback from other reviewers. Ranks findings by proof and priority and calls out merge blockers. Use for "review", "any merge blockers?", "validate this feedback", or a PR number.
argument-hint: "[PR number | branch]"
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git log:*), Bash(git show:*), Bash(git status:*), Bash(git merge-base:*), Bash(git fetch:*), Bash(git worktree:*), Bash(gh pr view:*), Bash(gh pr diff:*)
---
# PR review

Find provable problems in a change and rank them. The user triages by number, so keep the report short, numbered and ordered by importance.

## Rules

1. Read-only until the user replies with item numbers.
2. Every claim comes from code you read or a command you ran. Say what you did not check.
3. Never drop a finding silently. Weak ones go to a lower section with a reason.
4. Judge the change, not the codebase. Pre-existing issues go to section 4 unless the change makes them reachable.
5. A user's question ("why not X?") is a proposal to evaluate, not an order.
6. Plain English: short sentences, no jargon, analogies, praise or filler.

## 1. Scope

Target: `$ARGUMENTS`. Ask only if the scope is truly ambiguous.

- PR number or URL: check it out in a separate worktree.
  ```sh
  git fetch origin pull/<n>/head:review/pr-<n>
  git worktree add "$TMPDIR/review-pr-<n>" review/pr-<n>
  gh pr view <n> --json title,body,baseRefName,headRefOid
  ```
- Branch: against its base.
- Nothing: the current branch plus uncommitted changes, against the default branch.

Set `BASE=$(git merge-base HEAD origin/<base>)`.

Validation mode: if the user pasted another reviewer's findings, skip steps 3–4 and treat each as an unverified finding in step 5.

## 2. Context

Write these down first:

1. **Intent:** what the change should do and must not change, from the PR body, commits or user.
2. **Domain facts:** constraints that decide what can happen in practice, each with a source. For example: "only our own client calls this endpoint", "one client version per user", "rows are written once". Most speculative findings fail against these.
3. **Conventions:** agent instructions (AGENTS.md, CLAUDE.md) and the sibling code and tests the change should match.

## 3. Checks

Run on `git diff $BASE...HEAD`, plus `git status --porcelain` for local scope. Keep each hit as a hygiene finding or note why it is fine.

| Check | Hit |
|---|---|
| Stray files | Plans, reports, scratch notes, agent or editor config, temp scripts, logs, screenshots, build output |
| Unrelated files | The intent does not explain the file |
| File size | A file crosses 1000 lines |
| New dependencies | The standard library or an existing dependency already covers it; version not pinned |
| Hardcoded values and fallbacks | URL or host literals; a literal default for a missing value; unexplained numbers or strings in logic |
| Swallowed errors | A handler that does nothing, returns an empty value, or logs and continues |
| Leftovers | Focused or skipped tests, debug output, breakpoints, new TODO/FIXME, test-only bypasses in production code |
| Mixed commits | A commit that both moves or renames code and changes behaviour |

## 4. Lenses

Read every changed hunk with its callers. Ask only these questions.

For a large diff (roughly 500+ changed lines), you may give each lens to a subagent with the intent, domain facts, conventions and diff. Settle the facts of what they return yourself (step 5).

**A. Correctness**
1. Trace each changed path from its callers with realistic input. Can a result be wrong, data be lost, or anything crash?
2. Silent failures:
   - an error turned into an empty result, a default or a log line;
   - a fallback that hides a broken invariant, which should fail loudly;
   - an unknown case ignored instead of rejected.
3. Error handling repeated around each call, or errors caught only to be logged and re-raised. Handle each error once, where it can be resolved.
4. Partial updates that leave state half-applied. Inputs mutated in place.
5. Shared state: new state that outlives a call and can be changed from more than one place. A check, then a separate action on shared data that can change in between.
6. Resources: whatever acquires a connection, file, lock, subscription or timer releases it on every path, including errors. Anything that grows (logs, rows, caches, queues, retries) has a limit or expiry.
7. Parity with sibling modules, versions or flows that should behave the same.
8. Contracts: does a change to a public API, endpoint, CLI, config or stored schema break something that works today? Does one input carry two meanings?
9. A side concern (telemetry, diagnostics, caching) that slows or breaks the main flow.
10. Works by accident: relies on unguaranteed ordering, timing or undocumented library behaviour.
11. Bug fixes: does it remove the cause or only hide the symptom? Does the same cause exist elsewhere?
12. Security, only at a trust boundary:
    - authorization on every path, including new entry points;
    - untrusted input reaching queries, redirects, outbound requests or a shell;
    - secrets in code or logs;
    - permissions wider than needed, or unsafe defaults;
    - internal details (stack traces, internal ids, other users' data) exposed to callers.

**B. Tests**
1. Each behaviour added or fixed has a test that fails without it; each bug fix has a regression test. Edge cases (empty, zero, limit, rejected input) count only when the domain facts make them practical.
2. Flag tests that:
   - are tautological (restate the code or assert on their own mocks);
   - test behaviour that should not exist;
   - check several behaviours at once;
   - depend on timing or order;
   - copy data instead of using its source;
   - assert on incidental details (exact wording, timestamps, formatting);
   - do not pin the value that matters;
   - have names that do not read as plain prose.
3. A test that needs heavy setup or many fakes points to coupled code. Report it against the code.
4. No tests for prototypes, throwaway scripts or impractical cases.

**C. Simplify**
1. For each new file, export, type, field, column, index, flag, hook, lock, wrapper, alias or dependency, name its caller and the problem it solves.
   - No caller: delete it.
   - Trivial with one caller: inline it.
   - Shared with one user: move it to that user.
2. An abstraction with one implementation: keep the code decoupled, drop the abstraction until a second implementation exists.
3. A second path or fallback branch: can one path serve both?
4. Code that re-implements an existing helper, pattern or result shape: cite the existing one.
5. Extract only when a function is hard to read, logic repeats three or more times, or a domain rule is buried.
6. One decision, one place: a rule, format, value list or limit written into places that must change together (code and schema, reader and writer, code and docs). Name where it should live.
7. Shallow pieces: an interface about as complex as what it hides, a function that only forwards, or a parameter passed through layers that do not use it.
8. Decisions pushed onto callers: an option the caller cannot set well or the code could work out, or common calls forced to pass what only rare ones need.
9. Never propose new frameworks, migrations that cost more than they gain, or large restructures. Give at most one structural idea, under "Manually review".

**D. Naming and layout**
1. Names say what the thing does or holds, in the product's terms. Flag:
   - vendor or implementation terms;
   - version or status words;
   - units the code does not enforce;
   - prefixes the module already gives;
   - two names for one concept;
   - breaks from repo convention.

   Offer 2–3 alternatives and recommend one. If no precise name fits, or the description needs "and" or "or", the thing likely does two jobs: report that as a structure finding.
2. Placement:
   - validation at the outermost boundary, plumbing at the edge;
   - generic code holds no vendor logic and no branches for one caller;
   - each component enforces its own rules, rather than callers reading its state, deciding, and writing back;
   - file order follows the language convention.
3. Shapes:
   - a yes/no parameter that switches behaviour: split it or name the option;
   - several yes/no fields tracking one process: one status value;
   - unnamed grouped values: a named shape.

   Prefer shapes that cannot represent invalid states.
4. Comments:
   - remove narration; keep reasons, caveats and contracts;
   - a non-obvious reason stated only in the PR or commit belongs at the code;
   - interface comments say what callers need, not how it works.

## 5. Findings

For each finding, note: the claim in one sentence, `path:line`, the quoted code, the trigger, what goes wrong, the domain facts it relies on, the simplest fix and its size, and the cheapest spike that would settle it. Leave out what you don't know.

Settle three facts with commands, not judgment:

1. **Evidence:** a search finds the quoted code at that location.
2. **Introduced:** in the diff; made reachable by the diff (name the changed line); or pre-existing (same behaviour on `BASE`).
3. **Proof:** reproduced (record the command), traced (entry point → … → line), or inferred.

Reproduce when cheap: a failing test, a scratch repo in `$TMPDIR`, real local data or the local stack. A repro on invented data does not count.

Merge findings with one root cause and list the other locations.

## 6. Triage

Put each finding in one section:

1. **Validated issues:** reproduced or traced.
2. **Needs a targeted test or spike:** would matter if real, but unproven.
3. **Good to have:** tests, simplification, naming, hygiene and other low-impact improvements.
4. **Not enough evidence or not practical:** tagged `no-evidence`, `deliberate`, `pre-existing`, `unlikely` or `no-impact`.

Attach a missing regression test to its section 1 bug.

Give each finding a priority, P0 to P3, by how bad it would be, how likely it is given the domain facts, and whether it breaks something that works today. A P0 in section 1 is a merge blocker. A P0 in section 2 is a potential blocker; name the spike that settles it. Nothing in section 4 blocks a merge.

List sections 1 → 4, highest priority first, numbered 1…n across the report.

## 7. Report

Skip empty sections.

```
Review: <scope> @ <short sha> · <n> files
Intent: <one sentence>
Verdict: <k> merge blocker(s) · <m> potential blocker(s) to test | no merge blockers

1. Validated issues
1. [P0 · blocker] <claim> (path:line)
   Problem: <one or two plain sentences>
   Example: <trigger → what goes wrong>
   Fix: <simplest fix> (<trivial|small|large>)
   Proof: <reproduced: command | traced: entry → … → line> · <introduced | made reachable> · likelihood <common|uncommon|rare>

2. Needs a targeted test or spike
4. [P0 · potential blocker] <claim> (path:line)
   Problem / Example / Fix as above
   To validate: <spike, and which result confirms or rules it out>

3. Good to have
6. [P2] <claim> (path:line): <one-line fix>

4. Not enough evidence or not practical
9. [P1 · unlikely] <claim> (path:line): <why, e.g. "needs two client versions; domain fact: one version per user">

Manually review: <at most 3 places that would be costly to change later>
Reply by number, e.g. "fix 1, 2. test 4. defer 6. explain 9."
```

In validation mode, give each item `Verdict: Confirmed | Partly | Not a bug | Intended`. `Not a bug` and `Intended` go to section 4.
