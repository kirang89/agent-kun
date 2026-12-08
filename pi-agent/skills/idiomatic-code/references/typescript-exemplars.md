# TypeScript Exemplars

Use these examples to calibrate what good interface design looks like in a TypeScript stack.
Do not treat them as templates to copy verbatim.

## Primary Anchor: Shared Contracts In A Shared Package

Why it matters:

- Canonical cross-package types live in one place.
- Constants and literal unions make call sites readable.
- Consumers import one stable contract instead of re-declaring shapes.

What makes this a strong positive example:

- domain names like `Namespace`, `Visibility`, and `PartType`
- type plus constant pairs that improve call-site clarity
- explicit package boundary for shared contracts

What to avoid:

- exporting vague names like `Data`, `Payload`, or `Context`
- copying the same contract into API, CLI, and frontend
- forcing consumers to remember raw string literals when a named constant exists

## Positive Example: Convex Public Functions

What makes this a good example:

- one exported function per job
- `args` and `returns` next to the handler
- typed `null` or explicit object return shapes for normal outcomes
- clear names like `getProfile`, `listMembers`, and `getMemberCount`

What to avoid:

- one mutation or query with an `action` field
- return shapes discoverable only from the function body
- generic names like `handle`, `execute`, or `save`

## Positive Example: Server Actions As Edge Wrappers

What makes this a good example:

- `"use server"` stays at the boundary
- `FormData` parsing is transport glue, not the business API
- domain logic lives in a plain function with an explicit input type

What to avoid:

- making the server action the only place where the real contract exists
- passing `FormData` or `Request` through multiple layers
- coupling domain naming to framework vocabulary

## Positive Example: Small Tagged Unions

What makes this a good example:

- callers can branch on `ok` or a discriminant without guessing
- expected failures are visible in the type
- success and failure names stay domain-specific

What to avoid:

- returning `undefined` for expected failures
- throwing generic errors for control flow
- using a result wrapper when absence or success-only behavior is simpler

## Contrast Smells

### Generic Verb Surface

Smell:

- exported names like `execute`, `process`, `handle`, `saveThing`
- one function switching on `mode`, `action`, or booleans

Better direction:

- split by domain action
- rename by caller intent

### Transport-Leaking Surface

Smell:

- exported business functions accept `FormData`, `Request`, or framework event objects
- the only documented contract is implicit in HTML form fields or route params

Better direction:

- define a typed domain input first
- keep parsing and boundary glue in the wrapper

### Shared-Type Drift

Smell:

- similar but not identical interfaces repeated across packages
- frontend and API disagree on field names or unions

Better direction:

- move the contract into a shared package
- keep generated or derived types close to the source of truth

### Flag-Heavy Options Bags

Smell:

- one input object mixes ids, behavior switches, and transport metadata
- callers must read the implementation to know which fields matter together

Better direction:

- separate distinct jobs
- keep only true optional modifiers in options

## TypeScript Heuristics

If you are rewriting a TypeScript API, prefer this order of choices:

1. plain named function
2. small object of named functions
3. narrow builder only when it materially improves correctness

For cross-package work:

1. define the shared or public contract first
2. keep framework glue at the edge
3. add precise return typing where the frontend or another package consumes it
4. reach for clever inference only when it does not make the call site harder to read
