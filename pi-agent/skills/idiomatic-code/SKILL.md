---
name: idiomatic-code
description: Designs and rewrites public TypeScript interfaces, shared types, backend endpoints, server actions, and library APIs so they are idiomatic, explicit, and easy to consume. Use when asked to make an API or interface clearer, improve naming, reduce flags or generic execute/handle entry points, make server/client or transport boundaries obvious, or turn clever abstractions into plain functions or small objects.
---

# Idiomatic Code

Prefer public surfaces that are obvious at first read.
Optimize for call-site clarity, explicit contracts, and names that match the caller's mental model.

## Use This Skill For

- Public TypeScript API and interface design
- Shared contracts in a shared package
- Backend endpoint and RPC surfaces
- Next.js server actions and form boundaries
- Naming functions, types, modules, and options
- Contract-focused comments and JSDoc

Do not use this skill for generic cleanup, formatting, lint-only refactors, or performance-only work.

## Load Only What You Need

| Situation | Read |
| --- | --- |
| TypeScript interfaces, shared types, or library APIs | `references/principles.md`, `references/api-surface.md`, `references/typescript-exemplars.md`, `references/transformed-examples.md` |
| Backend endpoints or typed frontend consumers | `references/principles.md`, `references/api-surface.md`, `references/typescript-exemplars.md`, `references/transformed-examples.md` |
| Server actions, `FormData`, or server/client boundary cleanup | `references/api-surface.md`, `references/typescript-exemplars.md`, `references/transformed-examples.md` |
| "Show me a concrete rewrite" | `references/common-use-cases.md`, `references/transformed-examples.md` |
| "Why does this still feel confusing?" | `references/troubleshooting-workarounds.md`, `references/principles.md` |
| "Should this skill trigger here?" | `references/trigger-sets.md`, `references/principles.md` |

## Core Standard

The consumer experience is the design surface.

Start at the lowest reusable layer first: shared types and API contracts before frontend call sites.
When multiple designs work, choose the one that makes the exported name, input shape, return value, and failure behavior easiest to predict without reading the implementation.

## Working Method

1. Start from the exported surface.
   List the nouns, verbs, inputs, outputs, defaults, failures, and comments a caller sees first.
2. Reduce concept count.
   Remove wrappers, builders, flags, and indirection that do not buy clear caller value.
3. Rename for domain meaning.
   Prefer names like `listMembers`, `renameNamespace`, or `getMemberCount` over `execute`, `handle`, or `process`.
4. Make behavior explicit.
   Show required inputs, optional inputs, side effects, nullability, and expected failures in the interface itself.
5. Keep framework machinery at the edge.
   Parse `FormData`, HTTP requests, framework context objects, and CLI flags at boundaries. Call plain domain functions underneath.
6. Rewrite comments and JSDoc last.
   Keep comments that explain why the code exists, the rationale for a choice, or constraints the code cannot reveal. Remove comments that restate what is visible from names, types, or control flow.
7. Let context carry meaning.
   Inside a focused module, prefer concise local names over 4–5 word symbols that repeat the file or domain context. Keep longer names only when they improve call-site clarity across module boundaries.

## Design Rules

| Prefer | Avoid |
| --- | --- |
| One obvious exported entry point per job | One `execute`, `handle`, or `save` that switches behavior |
| One shared package for cross-package contracts | Re-declaring the same shared shape in API, CLI, and frontend |
| Domain names at the call site | Generic names like `manager`, `service`, `utils`, or `data` |
| Options that add data, not semantics | Boolean flags or `mode` fields that change the job |
| Small tagged unions or typed `null` when absence is normal | Ambiguous `undefined`, hidden throws, or ad hoc error strings |
| Explicit input and return types on exported endpoints | Results whose shape is only discoverable in the body |
| Plain functions under server actions and route handlers | Framework wrappers that define the core interface |

## Stack-Specific Guidance

- Put contracts consumed by more than one package in the repo's shared package.
- Prefer constants and literal unions that read well at call sites.
- For public endpoints, declare return types (or validators, if the framework has them) so frontend types stay precise.
- When a server action exists only to parse a request and call business logic, keep the business logic in a plain module function.
- Keep shared type names concrete: `Namespace`, `DocumentMetadata`, `VisibilityValue`, not `Data`, `Payload`, or `Context`.

## Output Expectations

When rewriting code:

1. Produce the clearer interface first.
2. Preserve behavior unless the user asked for a semantic change.
3. If the public surface changed, give a short rationale focused on naming, shape, and failure behavior.
4. Include rewritten comments or JSDoc when they are part of the task.

When reviewing code:

1. Focus findings on interface clarity, naming, concept count, and contract documentation.
2. Do not spend the review on formatting nits.
3. Call out when the abstraction is more complex than its use case requires.

## Boundaries

- Preserve strong local conventions when they already make the public surface clear.
- Do not introduce new frameworks, result helpers, or schema libraries just because an example uses them.
- Do not replace a familiar pattern if the migration cost outweighs the clarity gain.
- If internals are intentionally complex behind a stable interface, simplify the public contract first unless the user asked for deeper refactoring.
