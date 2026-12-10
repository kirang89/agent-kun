# Principles

Use this rubric to design or rewrite TypeScript code so the interface is obvious before the implementation is inspected.

## Public Surface First

Start with what a consumer reads first:

- exported functions
- backend endpoint and RPC names
- shared type names
- constructor or factory arguments
- option names
- return values
- comments and JSDoc

If the call site is confusing, the design is confusing.

## Naming

Names should tell the caller what the code means, not how it is implemented.

| Prefer | Instead of |
| --- | --- |
| `renameNamespace` | `handleNamespaceUpdate` |
| `listMembers` | `executeMemberFlow` |
| `visibility` | `mode` |
| `namespaceId` | `contextId` |
| `memberCount` | `data` |

Rules:

- Use domain nouns and verbs.
- Make related operations read like a family.
- Avoid `manager`, `service`, `helper`, `util`, `processor`, and `data` unless they are real domain terms.
- Split overloaded functions before inventing generic names.

## Interface Shape

Choose the smallest interface that makes the common case obvious.

Prefer:

- one clear entry point per job
- named objects when a stable shape helps readability
- positional arguments only when there are one or two obvious required inputs
- separate functions when behavior meaningfully changes
- shared contracts in a shared package when multiple packages consume them

Avoid:

- one function with many booleans
- option bags that mix identity, behavior flags, and transport details
- classes with one public method
- builders that only hide required parameters
- redefining the same public type in multiple packages

## Explicit Behavior

The interface should answer these questions without digging through the body:

- What inputs are required?
- What is optional?
- What shape comes back?
- What can fail?
- Which failures are part of normal behavior?
- What side effects happen?

If the answer depends on hidden conventions, make it explicit in code or docs.

## Failure Semantics

Make expected failures visible.

Prefer:

- small tagged unions when failures are normal outcomes
- typed `null` only when absence is a natural result
- narrow error categories over generic strings
- short JSDoc that names expected failures

Avoid:

- `return undefined` with no contract
- throwing generic `Error` for expected control flow
- silently swallowing failures
- making callers infer whether a function throws

## Framework Boundaries

Keep framework-specific modes at the edge.

Prefer:

- plain functions under `"use server"` wrappers
- parsing `FormData` only at the action boundary
- explicit input and return types close to the exported endpoint
- transport-neutral domain functions below route handlers and actions

Avoid:

- making `FormData`, `Request`, or framework context objects the core business API
- hiding the real contract behind server/client mode switches
- mixing framework wiring and domain naming in one exported surface

## Comments And JSDoc

Good contract comments are short and specific.

Use comments and JSDoc to describe:

- return contract
- side effects
- invariants
- expected failures
- why the API is intentionally constrained

Do not use comments and JSDoc to:

- paraphrase the next line
- narrate obvious control flow
- explain internals the caller does not need

## Pressure Test

Before finalizing a rewrite, answer these questions:

1. Could a new caller predict how to use this from the names alone?
2. Is there one obvious path through the public API?
3. Are behavior-changing flags gone or at least clearly named?
4. Does the interface show how failure works?
5. Would the contract still feel clear if the caller never read the implementation body?
6. If this crosses package boundaries, should the contract live in a shared package?
