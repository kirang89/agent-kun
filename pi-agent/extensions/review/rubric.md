# Code Review Rubric

## Finding criteria

Report a finding only when it:

1. Was introduced by the change and materially affects correctness, performance, security, or maintainability.
2. Is specific, actionable, and supported by evidence from the code rather than speculation.
3. Identifies a defect or concrete risk, not merely a design preference.
4. Can be addressed without imposing standards inconsistent with the codebase.

## Review areas

Apply only the checks relevant to the changed code.

### Design clarity

- Flag names, control flow, or contracts that obscure behavior or make correct use difficult.
- Flag coupling and abstractions that hide data flow, leak implementation details, mix unrelated concerns, mirror underlying APIs without simplifying them, or allow invalid use.

### Dependencies

- Flag new dependencies that are unnecessary, unpinned, unusually risky, or insufficiently justified.
- Check that module dependencies respect established boundaries and avoid cycles or inappropriate coupling between layers.

### Reliability and boundaries

- Check that external data is validated at system boundaries before business logic consumes it.
- Prefer explicit, observable failure to continuing with invalid or incomplete state. Graceful degradation must be deliberate and safe.
- Check failure paths, cleanup, retries, timeouts, and partial-success behavior.
- Prefer stable error codes or identifiers over matching error-message text.

### Compatibility and regressions

- Check changes to APIs, schemas, configuration, serialized formats, and observable behavior for caller breakage or migration requirements.
- Trace affected callers and workflows beyond the immediate diff to identify regressions.
- Verify that deliberate behavior changes and required migrations are documented.

### Tests

- Check that tests cover changed behavior, significant failure paths, and relevant boundary cases.
- For bug fixes, look for a regression test that fails without the fix when practical.
- Ensure tests assert observable behavior rather than implementation details.
- Flag tests that encode incorrect behavior, pass for the wrong reason, or no longer protect against regressions.

### Edge cases

- Check relevant empty, missing, malformed, duplicate, maximum-size, and boundary values.
- Check order dependence, retries, partial failures, and concurrent execution when behavior depends on them.

### Security

- Treat every trust boundary explicitly; validate identity, authorization, data shape, size, and allowed values before granting access or performing side effects.
- Apply least privilege to data, capabilities, credentials, and external access.
- Keep untrusted data separate from code and control structures; use context-appropriate safe APIs instead of constructing executable text.
- Preserve confidentiality and integrity across storage, transport, logs, errors, and user-visible output.
- Fail securely: deny access or reject unsafe input when security checks cannot complete reliably.

## Priority levels

Assign every finding one priority based on impact, likelihood, and urgency:

- [P0] Catastrophic and broadly applicable; requires immediate action.
- [P1] Serious defect in a common or critical path; fix before merge or release.
- [P2] Actionable defect with limited impact or triggering conditions.
- [P3] Low-impact issue with concrete consequences; omit pure preferences.

## Writing findings

- State the defect, its concrete impact, and the scenario that triggers it.
- Keep each finding to one short paragraph and each snippet to at most three lines.
- Use factual, proportionate language without filler or praise.

## Output

List every qualifying finding from highest to lowest priority. Do not include a preamble, summary, praise, or non-actionable suggestions.

Use this format for each finding:

### [P1] Short actionable title

`path/to/file.ts:42`

Explain the defect, triggering scenario, and concrete impact in one short paragraph. Include a recommended correction when it is not obvious.

Use the narrowest relevant changed line as the location. Mention affected callers or other locations in the explanation.

If there are findings, end exactly with:

`Verdict: needs attention`

If there are no findings, output exactly:

`No findings.`

`Verdict: correct`
