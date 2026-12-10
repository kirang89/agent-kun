---
name: outside-in-acceptance-scenarios
description: Specify, verify, or implement product behavior through invariants and plain Given-When-Then scenarios. Use for acceptance criteria, product scenarios, pre-implementation behavior tests, outside-in verification, and test-first implementation from an established product contract.
---

# Outside-in acceptance scenarios

An outside-in **contract** contains:

1. product invariants — guarantees that remain true across flows;
2. Given/When/Then scenarios — observable examples that demonstrate those guarantees.

The contract describes the whole user capability, not its PRs, services, components or functions.

## Choose the model before the phase

Contract design is high-leverage product reasoning. Use **Fable or Sol** to establish or revise invariants, explore distinct failure/recovery paths, resolve ambiguity, and decide scenario coverage. A smaller model may verify or implement an already approved contract.

When the request includes contract design and the current model is not Fable or Sol—or the model is unknown—stop before exploring sources and ask:

> This phase decides the product invariants and failure/recovery coverage. Please switch to Fable or Sol for contract design. Once the contract is approved, a smaller model can execute verification or implementation. Would you like to switch models or continue here?

Wait for the user's choice. Do not silently let a smaller model create the contract. If execution exposes a missing invariant, ambiguous outcome, or unmodeled failure branch, pause execution and prompt for Fable or Sol to revise the contract rather than deciding product behavior locally.

## Choose one phase

| User request | Read | Deliver |
|---|---|---|
| “Write invariants/scenarios/acceptance criteria” | [`references/specify.md`](references/specify.md) | Contract only |
| “Test/verify this from outside” | [`references/verify.md`](references/verify.md) | Evidence ledger and product gaps |
| “Implement/fix against these scenarios” | [`references/implement.md`](references/implement.md) | Red-green change and outside-in proof |
| “How should I prompt this?” | [`references/prompt-patterns.md`](references/prompt-patterns.md) | Phase-specific prompt |

Stay in the requested phase. A product discussion or question produces an assessment. Specification does not inspect implementation when product sources are sufficient or the user excludes code. Verification records failures without repairing them. Implementation begins only when requested.

## Contract rules

- Start from product discussion, user messages, requirements and product docs.
- Treat stacked PRs and component boundaries as one user journey.
- State observable outcomes in product language.
- Cover meaningful behavior, not combinatorial substitutions of equivalent values.
- Include existing behavior and compatibility as scenarios, not footnotes.
- Record a missing product decision as an open question rather than inventing behavior.
- When decisions change, revise the complete contract so one coherent version remains.

## Scenario form

```markdown
## <User flow>

### <Behavioral title>
Given <visible state plus relevant saved/remote state>
When <one user or agent action, or one external transition>
Then <observable result>
And <state, persistence, permission, or recovery consequence>
But <important behavior preserved>
```

Use only the clauses the behavior needs. Keep one transition per scenario. Internal functions, tables, modules, mocks and architecture do not belong in the contract.

## Completion

### Specification

Complete when every invariant is demonstrated by at least one scenario, every meaningful user flow and failure/recovery branch is represented, preserved behavior is explicit, and unresolved decisions are listed.

### Verification

Complete when every scenario has exact setup/actions, expected and observed results, `pass`/`fail`/`blocked` status, cleanup, and evidence from the real user-facing boundary.

### Implementation

Complete when the selected scenario went red for the expected reason, the smallest behavior change made it green, relevant regressions pass, and the scenario succeeds again through the user-facing boundary.

## Report

Lead with the phase outcome. State incomplete coverage, blocked scenarios, failures and skipped proof plainly. Tool intent or a planned command is not evidence.
