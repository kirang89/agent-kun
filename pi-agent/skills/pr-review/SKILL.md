---
name: pr-review
description: Review a diff, branch or pull request for correctness gaps, test gaps and simplifications, or validate review feedback pasted from other reviewers. Ranks every finding by proof and priority and calls out merge blockers. Use for "review", "any merge blockers?", "validate this feedback", or a PR number.
argument-hint: "[PR number | branch]"
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git log:*), Bash(git show:*), Bash(git status:*), Bash(git merge-base:*), Bash(git fetch:*), Bash(git worktree:*), Bash(gh pr view:*), Bash(gh pr diff:*)
---
# PR review

Find real, provable problems and rank them. The user triages by number, so the report is short, numbered and ordered by importance.

## Rules

1. Read-only until the user replies with item numbers.
2. Every claim comes from code you read or a command you ran. Say what you did not check.
3. Never drop a finding silently. Weak ones go to a lower section with a reason; only duplicates are merged.
4. Judge the change, not the codebase. Label pre-existing issues as such unless the change makes them reachable.
5. A user's question ("why not X?") is a proposal to evaluate, not an order.
6. Plain English: short sentences, no jargon, analogies, praise or filler. Define terms the reader may not know.

## 1. Scope

Target: `$ARGUMENTS`. Pick the scope without asking unless it is truly ambiguous.

- PR number or URL: check it out in a separate worktree.
  ```sh
  git fetch origin pull/<n>/head:review/pr-<n>
  git worktree add "$TMPDIR/review-pr-<n>" review/pr-<n>
  gh pr view <n> --json title,body,baseRefName,headRefOid
  ```
- Branch: review it against its base.
- Nothing: the current branch plus uncommitted changes, against the default branch.

Set `BASE=$(git merge-base HEAD origin/<base>)`.

Validation mode: if the user pasted another reviewer's findings, skip steps 3–4 and treat each finding as an unverified candidate in step 5.

## 2. Context

Write these down before reviewing:

1. **Intent:** what the change should do and what it must not change, from the PR body, commits or user.
2. **Domain facts:** constraints that decide what can happen in practice, each with a source. For example: "only our own client calls this endpoint", "one client version per user", "runs in an isolated sandbox", "rows are written once". Most speculative findings fail against these.
3. **Conventions:** agent instructions (AGENTS.md, CLAUDE.md), and the sibling code and tests the change should match.

## 3. Deterministic checks

Run on `git diff $BASE...HEAD`, plus `git status --porcelain` for local scope. Each hit is a fact: keep it as a hygiene item or note why it is fine.

| # | Check | Hit |
|---|---|---|
| H1 | Stray files | Plans, reports, scratch notes, agent or editor config, temp scripts, logs, screenshots, build output |
| H2 | Formatting-only files | `git diff -w --ignore-blank-lines` is empty for the file, the plain diff is not |
| H3 | Unrelated files | The intent does not explain the file |
| H4 | File size | A file crosses 1000 lines |
| H5 | New dependencies | Not covered by the standard library or an existing dependency; version not pinned |
| H6 | Version or status words | New names containing `v1`/`v2`, `stable`, `legacy`, `new`, `old`, `temp` |
| H7 | Hardcoded values and fallbacks | URL or host literals; a literal default for a missing value; unexplained numbers or strings in logic |
| H8 | Swallowed errors | A handler that does nothing, returns an empty value, or logs and continues. Also a lens A candidate |
| H9 | Leftovers | Focused or skipped tests, debug output, breakpoints, new TODO/FIXME, test-only bypasses in production code |
| H10 | Added comments | List for lens D |
| H11 | Mixed commits | A commit in `git log $BASE..HEAD` that both moves or renames code and changes behaviour |

## 4. Lenses

Read every changed hunk with its callers. Ask only these questions, in this order.

For a large diff (roughly 500+ changed lines), if you can run subagents, give each lens to its own subagent with the intent, domain facts, conventions and diff. Each returns candidates in the step 5 shape. Settle every returned candidate's facts yourself in step 5.

**A. Correctness**
1. Trace each changed path from its callers with realistic input. Can a result be wrong, data be lost, or anything crash?
2. Silent failures:
   - an error turned into an empty result, a default or a log line;
   - a fallback that hides a broken invariant, which should fail loudly instead;
   - an unknown case ignored instead of rejected.
3. Error handling repeated around each call, or errors caught only to be logged and raised again. Handle each error once, where it can be resolved or at one shared boundary.
4. Partial updates that leave state half-applied. Inputs mutated in place.
5. Shared state: new state that outlives one call and can be changed from more than one place. A check, then a separate action on shared data that can change in between.
6. Resources: whatever acquires a connection, file, lock, subscription or timer releases it on every path, including errors. Anything that grows (logs, rows, caches, queues, retries) has a limit or expiry.
7. Parity with sibling modules, versions or flows that should behave the same.
8. Contracts: does a change to a public API, endpoint, CLI, config or stored schema break something that works today? Does one input carry two meanings?
9. A side concern (telemetry, diagnostics, caching) that slows or breaks the main flow.
10. Works by accident: relies on unguaranteed ordering, timing or undocumented library behaviour.
11. Bug fixes: does it remove the cause or only hide the symptom? Does the change explain why the bug happened? Does the same cause exist elsewhere?
12. Security, only at a trust boundary:
    - authorization on every path, including new entry points;
    - untrusted input reaching queries, redirects, outbound requests or a shell;
    - secrets in code or logs;
    - permissions wider than needed, or unsafe defaults;
    - internal details (stack traces, internal ids, other users' data) exposed to callers.

**B. Tests**
1. For each behaviour added or fixed, point to the test that fails without it. A missing test is a finding, and so is a bug fix without a regression test. Edge cases (empty, zero, limit, rejected input) count only when the domain facts make them practical.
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
   - Shared with one user: move it back to that user.
2. An abstraction with one implementation: keep the code decoupled, drop the abstraction until a second implementation exists.
3. A second path or fallback branch: can one path serve both?
4. Code that re-implements an existing helper, pattern or result shape: cite the existing one.
5. Extract only when a function is hard to read, logic repeats three or more times, or a domain rule is buried.
6. Hardcoded values: name them, or derive them from their source.
7. One decision, one place: a rule, format, value list or limit written into places that must change together (code and schema, reader and writer, code and docs). Name where it should live.
8. Shallow pieces: an interface about as complex as what it hides, a function that only forwards, or a parameter passed through layers that do not use it.
9. Decisions pushed onto callers:
   - an option or config value the caller cannot set well, or the code could work out;
   - common calls forced to pass what only rare ones need.
10. Never propose new frameworks, migrations that cost more than they gain, or large restructures. Give at most one structural idea, under "Manually review".

**D. Naming and layout**
1. Names say what the thing does or holds, in the product's terms. Flag:
   - vendor or implementation terms;
   - version or status words;
   - units the code does not enforce;
   - prefixes the module already gives;
   - two names for one concept;
   - breaks from repo convention.

   Offer 2–3 alternatives and recommend one. If no precise name fits, or the description needs "and" or "or", the thing likely does two jobs. Report that as a structure finding.
2. Placement:
   - validation at the outermost boundary, plumbing at the edge;
   - generic code holds no vendor logic and no branches for one caller;
   - each component enforces its own rules: no reading another's state, deciding, and writing it back; no internals handed out for callers to change;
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

## 5. Candidates

Fill what you know; leave the rest empty.

```json
{
  "claim": "one defect, one sentence",
  "lens": "correctness | compat | security | tests | simplify | naming | hygiene | perf | style",
  "location": "path:line",
  "evidence": "verbatim code from that location",
  "trigger": "concrete steps that lead to the problem",
  "impact": "what the user or the system gets wrong",
  "relies_on": ["domain facts used"],
  "fix": "simplest fix",
  "fix_size": "trivial | small | large",
  "spike": "cheapest test or experiment that would prove or disprove it"
}
```

Settle three facts with commands, not judgment:

1. `evidence_found`: a search finds the evidence text at `location`.
2. `introduced`:
   - `diff`: the line is in the diff;
   - `made-reachable`: name the changed line that exposes it;
   - `pre-existing`: the code behaves the same on `BASE`.
3. `proof`:
   - `reproduced`: record the command;
   - `traced`: entry point → … → line;
   - `inferred`: neither.

Reproduce when it is cheap: a failing test, a scratch repo in `$TMPDIR`, real local data or the local stack. A repro on invented data does not count.

Merge candidates with one root cause, and list the other locations.

## 6. Triage

### 6a. Judgments

Answer from the candidate's fields, the intent and the domain facts only. When two levels fit, pick the lower one. Before sorting, write a table with each answer and a one-line reason that cites a field.

| Question | Levels |
|---|---|
| `supported`: does `evidence` do what `claim` says? Judge only the shown code. | yes / no (no also if the needed code is not shown) |
| `likelihood` of `trigger` in real use, given the domain facts | 0 impossible · 1 rare or contrived · 2 uncommon but real · 3 common |
| `impact` if it happens | 0 no observable effect · 1 harder to read, change or test, or slower · 2 limited, recoverable wrong behaviour · 3 data loss, security exposure, crash or broad breakage |
| `deliberate`: do the intent or PR description state it as a choice? | yes / no |
| `breaks_existing`: does something that works today stop working for users, clients, stored data or a public API? | yes / no |

### 6b. Section (first match wins)

| # | Condition | Section |
|---|---|---|
| 1 | `evidence_found` false; or `supported` no; or `deliberate` yes; or `introduced` is `pre-existing`; or lens is `correctness`, `compat`, `security`, `perf` or `style` and either `impact` is 0 or (`likelihood` is 0 and `breaks_existing` is no) | 4. Not enough evidence or not practical |
| 2 | lens is `tests`, `simplify`, `naming`, `hygiene`, `perf` or `style`; or `impact` ≤ 1 | 3. Good to have |
| 3 | `proof` is `reproduced` or `traced` | 1. Validated issues |
| 4 | everything else | 2. Needs a targeted test or spike |

- A missing regression test for a section 1 bug is attached to that bug.
- Hygiene hits from step 3 go to section 3.
- Each section 4 item gets one reason tag: `no-evidence`, `deliberate`, `pre-existing`, `unlikely` or `no-impact`.

### 6c. Priority

From `impact` (I), `likelihood` (L) and `breaks_existing` (B), regardless of section:

| Priority | Condition |
|---|---|
| P0 | (I = 3 and L ≥ 2) or B yes |
| P1 | I ≥ 2 and L ≥ 2 |
| P2 | I ≥ 2, or I ≥ 1 and `fix_size` is not large |
| P3 | everything else |

A P0 in section 1 is a merge blocker. A P0 in section 2 is a potential blocker; name the spike that settles it. Nothing in section 4 blocks a merge.

### 6d. Order

List sections 1 → 4. Within a section, sort by priority, then impact and likelihood (high first), then `fix_size` (trivial first). Number items 1…n across the whole report, so #1 is the most important validated issue.

## 7. Report

Use this shape and skip empty sections.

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

## 8. Replies

- **explain N:** walk through the problem and fix step by step with a concrete example. Show data shapes, or main versus the change, when it helps.
- **test N:** run the spike, move the item to section 1 or 4, and report the result.
- **fix N:** write a failing test first if behaviour changes, make the smallest change, run the tests, and commit only the relevant files, one concern per commit.
- **defer N:** draft an issue with the problem, example and fix. Do not file it unless asked.
- **Every turn:** end with what changed, what is committed and pushed, and the absolute paths of files you wrote. Once the user is done, offer to remove the review worktree.
