# Verify scenarios from outside

Verification compares the contract with the running product. It does not repair failures unless the user changes phase.

## 1. Prepare the ledger

Create one row per scenario:

| Scenario | Setup/action | Expected | Observed | Status | Evidence | Cleanup |
|---|---|---|---|---|---|---|

Status is `pass`, `fail` or `blocked`.

Choose the real boundary named by the contract: CLI command, TUI interaction, UI flow or public API. Internal function calls and mocks are not outside-in evidence.

**Complete when:** every scenario has a runnable boundary or a named blocker.

## 2. Isolate safely

The **HOME boundary is absolute**: inherit `HOME` unchanged. Never set, redirect, unset, delete or derive cleanup targets from `HOME` during verification.

For automated tests, use the repository's hermetic test setup. For manual outside-in runs, create one unique disposable root and use only the product's supported overrides for config, data and storage directories, such as:

```text
<APP>_CONFIG_DIR=<temp>/config
<APP>_DATA_DIR=<temp>/data
```

Inspect the product's config code for the current supported overrides before running; use those overrides instead of relocating the process home. Keep the real config, data and storage directories untouched.

Write cleanup before execution. Cleanup may remove only the unique disposable root after verifying its resolved path is under the system temporary directory and is not empty, `/`, or a user directory.

Use non-production data unless the user explicitly authorizes production access and the scenario requires it. Treat destructive or irreversible setup as a pause boundary.

**Complete when:** `HOME` is unchanged, every write target resolves under the unique disposable root, cleanup is bounded to that root, and no real user path is read or modified.

## 3. Execute one by one

For each scenario:

1. establish the Given state;
2. record the exact command or interaction;
3. perform the When action;
4. capture visible output and relevant persisted/remote side effect;
5. compare with Then/And/But;
6. assign status;
7. clean up.

A successful command is insufficient when the scenario claims persistence, ownership, remote placement or telemetry. Verify the claimed side effect at its public/observable boundary.

**Complete when:** the ledger row contains current-run evidence for both visible behavior and claimed side effects.

## 4. Report gaps

Group failures by violated invariant, not code owner. Distinguish:

- product behavior gap;
- ambiguous contract;
- environment blocker;
- missing observability;
- regression in preserved behavior.

List exact commands/interactions tested. Planned, interrupted and failed setup steps remain visible in the report.

**Complete when:** every scenario has a status, totals reconcile, all cleanup is done, and the user can reproduce every result.
