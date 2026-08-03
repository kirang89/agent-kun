---
name: subagent
description: Launch isolated sub-agents for parallel work, research, exploration, and context-heavy tasks. Use when the user asks to research multiple topics, explore alternatives, or delegate work that benefits from clean conversation context.
---

# Sub-agent

The `launch_subagent` tool spawns an independent pi agent in a background tmux session. The sub-agent gets a fresh conversation with the same tools, working directory, and environment — but no access to the main conversation history. You control exactly what context and instructions it receives.

## When to Use

- **Parallel research** — user asks about multiple independent topics (e.g., "research auth patterns and database patterns")
- **Exploration** — user wants to explore an idea, library, or approach without cluttering the main conversation
- **Isolated analysis** — audit, review, or analyze code where a clean perspective is valuable
- **Context-heavy tasks** — tasks that would bloat the main conversation with verbose intermediate steps
- **User explicitly asks** — "spawn a sub-agent to...", "in a sub-agent, ..."

## How to Use

### Calling the Tool

```
launch_subagent({
  title: "Concise delegated task title",
  prompt: "Complete instructions with ALL context the sub-agent needs...",
  model: "anthropic/claude-sonnet-4-20250514",  // optional; see default resolution below
  timeout: 300,  // optional seconds, defaults to 1200 (20 min)
})
```

### Prompt Crafting

The sub-agent has NO access to the main conversation. Every prompt must be self-contained:

- **Use a concise title** — this is displayed as `subagent: <title>` in the conversation
- **Include file paths** — the sub-agent can read files from the same working directory
- **Include code snippets** — if relevant code was discussed earlier, paste it in the prompt
- **Be explicit** — "Read src/auth.ts and analyze the token validation logic for security issues"
- **Don't ask clarifying questions** — the sub-agent can't interact with the user. Make your best judgment.
- **Request a deliverable** — "Write your findings to /tmp/subagent-research.md" or return them in your response

### Parallel Execution

Pi executes tool calls in parallel by default. Launch multiple sub-agents in a single turn:

```
launch_subagent({title: "OAuth best practices", prompt: "Research OAuth 2.0 best practices in 2026...", model: "..."})
launch_subagent({title: "WebAuthn patterns", prompt: "Research WebAuthn implementation patterns...", model: "..."})
launch_subagent({title: "Auth security audit", prompt: "Audit src/auth.ts for security issues...", model: "..."})
```

All three will run concurrently in separate tmux sessions.

## After Sub-agents Complete

1. **Read each result** from the returned JSON `stdout` field
2. **Synthesize** findings — cross-reference, identify conflicts, extract key insights
3. **Summarize for the user** — do NOT dump raw sub-agent output. Distill into concise, actionable findings

## Composition Patterns

### Research Pattern
User: "What are the pros and cons of X vs Y?"
→ Spawn one sub-agent per option, then compare and synthesize.

### Audit Pattern
User: "Review this codebase for issues"
→ Spawn sub-agent per module or concern (security, performance, correctness).

### Explore Pattern
User: "Look into this new library/framework"
→ Spawn sub-agent to read docs, try examples, and report back with a summary.

### Background Pattern
User: "While you work on X, also investigate Y"
→ Handle X in the main conversation; spawn a sub-agent for Y in parallel.

## Anti-patterns

- Don't spawn a sub-agent for trivial tasks (reading one file, simple grep)
- Don't dump raw sub-agent stdout to the user — always synthesize
- Don't leave the user waiting with no feedback — multiple calls in one turn keep things moving
- Don't spawn nested sub-agents (sub-agents can't call launch_subagent — recursion is blocked)

## Configuration

The model is resolved in this order:

1. The tool call's `model` parameter
2. The `PI_SUBAGENT_MODEL` environment variable
3. `openai-codex/gpt-5.6-luna` with medium reasoning

Set a different default with the environment variable:

```bash
export PI_SUBAGENT_MODEL="anthropic/claude-sonnet-4-20250514"
```

Override per-call with the `model` parameter. The model format is `provider/id` (or fuzzy match like `claude-sonnet`). Append a thinking level when needed, such as `openai-codex/gpt-5.6-luna:medium`.
