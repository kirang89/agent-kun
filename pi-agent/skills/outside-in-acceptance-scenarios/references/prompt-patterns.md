# Outside-in prompt patterns

Name the reason, product sources, phase and boundary. Run contract-design prompts on Fable or Sol. Verification and implementation prompts may run on a smaller model after the contract is approved.

## Model handoff

```text
Use Fable or Sol to define and approve the product invariants, meaningful failure/recovery
branches, and Given/When/Then coverage for [capability]. Save the coherent contract to [path].
Then hand the approved contract to a smaller model for [verification/implementation].
The execution model must stop and return to Fable or Sol if it finds an ambiguous outcome,
missing invariant, or unmodeled failure branch.
```

## Specify only

```text
I am defining [capability] so product, implementation and review share one observable contract.
Use [product discussion and docs] as the source of intent.

Write product invariants, then a behaviorally complete set of plain Given/When/Then scenarios.
Cover meaningful journeys, inputs/state, likely human or agent mistakes, recovery,
preserved behavior and compatibility. Treat [PRs/components] as one user capability.
List missing product decisions as open questions.

Deliver the contract only. [Do not inspect code, if that is the intended boundary.]
```

## Save the contract

```text
Create the outside-in contract for [capability] from [sources] and write the complete,
coherent specification to [path]. Replace contradicted scenarios rather than appending
another version. Stop after the specification.
```

## Verify only

```text
Verify [spec path] through the real [CLI/UI/TUI/public API] in [environment].
Run every scenario one by one. Record exact setup and commands/interactions, expected and
observed results, pass/fail/blocked status, side-effect evidence and cleanup.
Use disposable product-specific isolation and preserve real user state.
Report gaps by invariant. Do not fix failures in this phase.
```

## Implement

```text
Implement the behavior in [spec path]. For each selected scenario, add the smallest
behavior test, prove it fails for the expected reason, make the narrowest change, and keep
it green while refactoring only what the change exposes. Rerun the real outside-in scenario
and relevant preserved/compatibility regressions. Report current-run evidence and skipped proof.
```
