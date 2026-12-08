# Implement from the contract

Use acceptance scenarios to drive behavior without turning every scenario into a unit test. A smaller model may execute this phase only when the contract is already approved. If implementation reveals an ambiguous outcome, missing invariant, or uncovered failure/recovery branch, stop and ask the user to switch to Fable or Sol for contract revision.

## 1. Select the proving test

Choose the smallest automated test that proves the selected scenario at the lowest stable boundary. Preserve the full acceptance contract as the outside-in checklist.

Prefer behavior tests over structural assertions. Follow repository cleanup rules for every created file, database, process, timer and environment change.

**Complete when:** the test names the user-visible behavior and would fail if that behavior regressed.

## 2. Establish red

Add the test and run it before changing implementation. Confirm the failure is caused by the missing/wrong behavior, not setup, stale fixtures or an unrelated error.

**Complete when:** the expected assertion fails for the reason described by the scenario.

## 3. Reach green narrowly

Follow the actual behavior path and make the smallest coherent change that satisfies the scenario. Reuse existing product contracts and boundaries. Keep unrelated refactors, features and compatibility schemes outside this change.

**Complete when:** the proving test passes and the implementation does not create a second behavior path.

## 4. Refactor under green

Refactor only duplication or naming exposed by the change. Keep tests green after each refactor step.

**Complete when:** the behavior is easy to explain in product terms and no speculative abstraction remains.

## 5. Prove outside-in

Run the scenario through the real CLI, UI, TUI or public API using the verification procedure in [`verify.md`](verify.md). Then run relevant regressions, especially preserved and compatibility scenarios.

**Complete when:** automated evidence is green, the user-facing scenario passes, side effects are verified, cleanup is complete, and skipped scenarios are explicit.
