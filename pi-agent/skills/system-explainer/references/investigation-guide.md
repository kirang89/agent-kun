# Investigation Guide

Investigate for a mental model, not exhaustive coverage. Work breadth-first, then follow only paths needed to explain domain concepts, boundaries, primary workflows, and repository organization.

## Evidence priority

Use this order when sources disagree:

1. Runtime implementation and configuration
2. Authoritative schemas/models and interface definitions
3. Tests as supporting behavioral examples
4. Existing prose documentation as discovery hints only

Never report documentation drift. Describe implementation.

## Read-only inventory

Start with a compact inventory:

- Top-level files and directories
- Language/package manifests
- Workspace/monorepo manifests
- Build/deployment configuration as text
- Executable/service entry points
- Schema/model directories
- API/transport definitions
- Worker/scheduler/consumer entry points
- Authentication/policy boundaries

Avoid noise:

- `.git/`
- `.env` and `.env.*`
- dependency/vendor directories
- generated/build/output directories
- coverage and cache directories
- binary/media assets
- minified bundles
- runtime logs and data dumps
- the managed `system-explainers/` output when it sits inside a local source tree
- lockfile bodies unless a small targeted portion is needed to establish a pinned technology version

Do not install tools or dependencies to improve discovery. Use the agent's existing read/search/list capabilities and non-executing shell utilities only.

## Build the glossary

Search implementation names, enums, state machines, schemas, routes, policies, and comments for:

- Business/domain concepts
- Actors and roles
- Lifecycle states
- Project-specific acronyms
- Terms with project-specific meaning
- Aliases or competing names

Look across all major domains in a monorepo. Do not reduce scope merely because there are multiple deployable applications.

Exclude generic language/framework terms and incidental identifiers. A domain event/command/workflow name belongs only when it also fits one of the required glossary categories.

Maintain a private term ledger with canonical term, aliases, plain-language definition, and supporting implementation path. The generated glossary need not display evidence for every term.

## Discover the domain model

Find authoritative entities, aggregates, schemas, state types, and invariants. Ask:

- What concepts have durable identity?
- What owns what?
- Which relationships shape behavior?
- Which state transitions matter to users or system behavior?
- Which rules prevent illegal state?
- Which model definitions are authoritative rather than transport/view shapes?

Do not mirror classes or tables one-for-one. Synthesize the smallest model that explains system behavior while linking authoritative model implementations.

## Discover system context

Treat the whole repository as one system, including a monorepo. Identify external:

- Human actors and roles
- Calling applications/clients
- Upstream data providers
- Downstream integrations
- Identity providers
- Operators or scheduled triggers
- External storage/services that are truly outside the system boundary

For each, identify the labeled input, output, trigger, or constraint. Do not expose internals in the context view.

## Discover internal boundaries

Identify domain boundaries from behavior and ownership, not merely folder names. For each boundary establish:

- Responsibility in plain language
- Data/state it owns
- Neighboring boundary
- What crosses the boundary
- Concrete mechanism: API, direct call, database, queue, stream, event, file, log, scheduled job, etc.
- Sync/async behavior
- Implementation evidence
- Trust/auth implications

Distinguish logical domain boundaries from independently running processes. Mention deployment units only when this distinction matters.

## Apply a systems-thinking lens

Look for the software equivalents of accumulated state, movement, control, feedback, and delay:

- Databases, queues, caches, files, ledgers
- Requests, events, streams, batch jobs
- Schedulers, policy rules, approvals, quotas, rate limits
- Retries, backpressure, circuit breakers, autoscaling, monitoring reactions
- Eventual consistency, batching windows, human-in-the-loop delays

Include only evidenced mechanisms that materially improve the mental model. Do not force a systems-thinking taxonomy onto simple code.

## Discover primary workflows

Trace user-facing ingress through observable result for primary reads and writes. Start at real external triggers and follow conceptual participants through boundaries.

A distinct workflow has a materially different user goal, trigger, read/write path, or output. Do not count small route variations as separate workflows.

For each candidate privately record:

- User goal
- Trigger
- Input
- Major conceptual participants
- State read/written
- Output
- Async steps, retries, or feedback that alter the experience

If there are more than six candidates, pause and ask for scope as specified in `SKILL.md` before generating pages.

## Map the repository last

After the conceptual model is stable, map it to:

- Major folders/packages and their domain concerns
- Package/module dependencies
- Service/process entry points
- Interface and data-model locations
- Language, frameworks, stores, messaging, build/runtime technology

Infer package dependencies from manifests, workspace configuration, and targeted imports as text. Do not run dependency graph generators or package-manager commands.

## Private evidence map

Before writing, maintain an internal map of important claims to relative source paths. Prioritize links for:

- Authoritative data models
- API/message/file/database boundaries
- Domain ownership
- Entry points an engineer may want to inspect
- Material inferred conclusions

Generated diagrams never contain these links. Workflow pages never contain source links.
