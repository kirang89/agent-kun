---
name: create-pr
description: "Create pull requests with clear, scannable descriptions a reviewer can grasp in under a minute, assigned to the right person and labeled for filtering. Use when opening a PR, writing or rewriting a PR description, or asked to 'create a PR' / 'open a pull request'."
---

# Create PR Skill

Write PRs that explain **why** and map **what changed** — never narrate the code. Follow `pr-template.md` (in this skill's directory). The template contains both a **structure** (the section layout to fill in) and **instructions** (guidance, tone, and rules on what to write in each part and what to leave out), including a **Title** section that instructs how to compose the PR title. Apply both.

## Workflow

1. Determine the repository's default branch and the current branch:
   ```bash
   BASE_BRANCH="$(gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name')"
   git branch --show-current
   ```
   Push only when the user asked to create the PR and the branch is not already on the remote.
2. Review the full diff and its line counts against base to understand the change:
   ```bash
   git fetch origin "$BASE_BRANCH"
   git diff "origin/$BASE_BRANCH...HEAD"
   git diff --numstat "origin/$BASE_BRANCH...HEAD"
   git diff --shortstat "origin/$BASE_BRANCH...HEAD"
   git log "origin/$BASE_BRANCH..HEAD" --pretty=format:%s
   ```
3. Identify linked issues (e.g. `Closes #123`) from the branch, commits, or user input.
4. Draft the title and description following `pr-template.md`. Read it fully first. Append a change count to every Details bullet in the form `(+42 / -98)`. Assign every changed file to exactly one Details bullet, so the bullet counts sum to the full `git diff --shortstat` total. Use the assigned files' `--numstat` values to calculate each count.
5. Resolve the assignee (see [Assignee](#assignee)) and pick labels (see [Labels](#labels)).
6. Create the PR with `gh`, passing the assignee and labels:
   ```bash
   BODY_FILE="$(mktemp)"
   # Write the description to $BODY_FILE, then:
   gh pr create --base "$BASE_BRANCH" --title "<title>" --body-file "$BODY_FILE" \
     --assignee "<login>" --label "<label>" --label "<label>"
   rm -f "$BODY_FILE"
   ```
   If the PR is created by another tool (e.g. an agent's built-in PR tool), apply them right after:
   ```bash
   gh pr edit <number> --add-assignee "<login>" --add-label "<label>,<label>"
   ```
7. Return the PR URL, and state the assignee and labels applied (or why none were).

## Assignee

Assign the human accountable for the PR — never a bot.

- **You are a human's local agent or the human is running this directly:** use `@me`.
- **You are a hosted/autonomous agent tasked by someone** (Devin, a bot, CI): `@me` resolves to the app or bot token, which cannot be assigned. Assign the person who tasked you instead. Resolve their GitHub login in this order, stopping at the first hit:
  1. A GitHub login given explicitly by the user or the tasking platform.
  2. Their commits in this repo, by the email or name you have for them:
     ```bash
     gh api "repos/{owner}/{repo}/commits?author=<email>&per_page=1" --jq '.[0].author.login'
     ```
  3. A GitHub user search by email: `gh api "search/users?q=<email>+in:email" --jq '.items[0].login'`.
- Confirm the login is assignable before using it: `gh api "repos/{owner}/{repo}/assignees/<login>"` returns 204.
- If no login resolves, leave the PR unassigned and say so. Do not guess from a display name.
- Keep existing assignees when editing a PR you did not create.

## Labels

Label every PR so it can be filtered by area and type. Fetch the live list first — labels change, so never rely on memory:

```bash
gh label list --limit 200 --json name,description --jq '.[] | "\(.name)\t\(.description)"'
```

Apply only labels that exist. Never create labels; suggest missing ones to the user instead.

- **Area** — one per touched area. Match the changed paths to the repo's area labels by name and description (e.g. `frontend/` → `frontend`, `docs/` → `documentation`). Skip areas with only incidental changes (e.g. a shared type touched by a backend PR). Paths with no matching label get no area label.
- **Type** — at most one, when it clearly applies: e.g. `bug` for fixes, `enhancement` for new features or capabilities, `security` for security fixes and hardening.
- **Never auto-apply:**
  - Labels whose description says they change CI or deploy behavior (e.g. bypassing a guard). Apply only when the user explicitly asks.
  - `dependencies` and language labels (e.g. `javascript`) — reserved for Dependabot.
  - Issue triage labels: priority labels, `good first issue`, `help wanted`, `question`, `duplicate`, `invalid`, `wontfix`.

## Guardrails

- Read `pr-template.md` and apply both its structure and its instructions exactly — do not modify the template.
- Do not push or create a PR when the user only asked for a draft description or review.
- Omit optional sections that add no signal. A trivial PR may be just a title + one line.
- Do the final pass: cut every sentence a reviewer could infer from the diff.
- For UI changes, prompt the user for one screenshot/GIF if not provided.
- If the diff is too large to summarize in a few bullets, say so — the PR is probably too big.
- Don't invent context, issue numbers, or deployment notes you can't verify from the diff or user.
