# API Surface

Use this reference when shaping a public interface, not just refactoring internal implementation.

## Surface Checklist

Before rewriting anything, identify:

- the exported nouns
- the exported verbs
- the input shape
- the output shape
- default behavior
- expected failures
- side effects
- the one most common call site

If any of these are hard to describe in one short sentence, the surface is probably too complicated.

## Design Targets

### Shared Types

Prefer the repo's shared package when a contract crosses package boundaries.
Export the type and the constants that make call sites readable.

Examples:

- `Visibility` plus `VisibilityValue`
- `NamespaceType` plus `Namespace`
- `PartType` plus `Part`

### Backend Endpoints

Prefer one exported function per job:

- `getProfile`
- `listMembers`
- `dismiss`

Keep the input type, return type, and handler together.
If the frontend depends on the return shape, declare it explicitly.

### Server Actions

Prefer a plain domain function under the action wrapper.
The action should parse transport-specific input and delegate.

Examples:

- action: `submitProjectSettings(formData)`
- domain function: `updateProject(input)`

### Module Helpers

Prefer named functions when the job can be described in one verb:

- `shareDocument`
- `syncNotes`
- `revokeApiKey`

Use a small object of named functions only when the consumer truly needs a family of related operations.

### Types And Options

Keep input types close to the function they describe.
Prefer option names that explain behavior directly:

- `notify`
- `includeMessages`
- `timeoutMs`
- `visibility`

Avoid names that require implementation knowledge:

- `config`
- `payload`
- `contextId`
- `mode`

### Errors

Public APIs must make failure behavior visible.

Use:

- tagged unions for expected failures in TypeScript
- typed `null` when “not found” is a natural outcome
- short JSDoc that names expected failures

## Decision Rules

Choose the narrowest public shape that satisfies the common case:

1. one named function
2. small object of named functions
3. stateful object only when state is a real part of the contract

Move to the next option only when the simpler one stops being clear.

## Review Questions

Ask these before finalizing:

1. Can a caller guess the right entry point from the name alone?
2. Is there one obvious common path?
3. Are optional knobs clearly named?
4. Is failure behavior visible?
5. Does this framework wrapper expose transport details that should stay at the edge?
6. Would the interface still make sense in a code sample with no prose around it?
