# Specify an outside-in contract

Use this phase on Fable or Sol. If the model gate in [`../SKILL.md`](../SKILL.md) has not passed, prompt the user before doing the product reasoning below.

## 1. Establish the product source

Collect the settled rationale, constraints and decisions from product discussion, user messages, requirements and product docs. If the user excludes code, preserve that boundary. Code can describe current behavior; it cannot decide intended behavior.

For multiple PRs or services, write one capability statement:

```text
The user can [outcome] while [guarantee or boundary].
```

**Complete when:** every intended behavior maps to a product source, and missing decisions are explicit questions.

## 2. Write invariants

Write a short numbered set of observable guarantees. Include only applicable categories:

- successful outcome;
- understandable failure and recovery;
- permission, privacy or safety boundary;
- saved/default/override/precedence semantics;
- preservation of existing behavior;
- compatibility for existing users or older clients.

An invariant survives many scenarios. “Invalid configuration is easy to identify and fix” is an invariant; one malformed-file example is a scenario.

**Complete when:** the invariants define what must remain true across normal, mistaken and upgraded use.

## 3. Build the coverage map

Select meaningful branches:

| Surface | Questions |
|---|---|
| Journey | setup, onboarding, normal use, repeated use, recovery |
| Actor/entry | human, agent, CLI, UI, public API, hook/background path |
| Input | valid, missing, malformed, stale, inaccessible, conflicting |
| State | new/existing user, authenticated/unauthenticated, saved/default/override, local/remote |
| Precedence | nearest rule, explicit override, fallback, opt-out |
| Compatibility | upgrade, older client, legacy config, unchanged neighboring flow |

Aim for behavioral completeness. Collapse branches that produce the same behavior.

**Complete when:** each distinct product outcome or recovery path has one row; equivalent value substitutions are collapsed.

## 4. Write scenarios

Organize by user flow, not source document or PR. Keep each scenario to one action/transition and observable results. Include likely human and agent mistakes. State how an error explains what happened and how to recover.

Preserved behavior is a scenario:

```text
Given an older client omits the new optional field
When it performs the existing action
Then the existing behavior remains unchanged
```

**Complete when:** every coverage-map row has a scenario and every scenario demonstrates at least one invariant.

## 5. Audit the contract

Check:

- every invariant has a scenario;
- every scenario maps to an invariant;
- normal, failure, recovery and compatibility behavior are present where applicable;
- no scenario depends on implementation vocabulary;
- no stacked PR is presented as a separate user feature;
- open questions are decisions only the product owner can answer.

When saving, write one coherent document. Replace contradicted scenarios when decisions change.
