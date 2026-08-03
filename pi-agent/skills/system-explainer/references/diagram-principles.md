# Diagram Principles

These rules adapt Donella Meadows' systems thinking, Ilograph's architecture-diagram guidance, and system context diagrams for generated software explainers.

## Multiple perspectives, never a master diagram

Every diagram has one declared concern and one abstraction level.

Use separate views for:

- Outside-in context
- Internal domain boundaries
- User-visible behavior over time
- Package/module dependencies

If a diagram mixes service-to-service relationships with function-to-table details, split it. If it combines runtime, deployment, data, workflow, and repository structure, split it.

## Begin outside the system

The context diagram establishes scope:

- One central node represents the whole system.
- Surrounding nodes are external people, systems, or environments.
- Relationships are labeled inputs, outputs, triggers, or constraints.
- Internal services, modules, databases, and folders do not appear.
- Use language a new engineer can understand before learning project vocabulary.

Prefer about 12 or fewer external entities and fewer than 20 connections. Scope to the primary mental model if needed.

## One abstraction level

Nodes connected in one view should be peers:

- Domain to domain
- Service to service
- Package to package
- Actor/system to whole system

Do not connect a low-level function directly to a high-level platform or domain unless the mismatch itself is the subject of a separate zoomed view.

## Label every edge

An unlabeled arrow hides the relationship the reader needs.

Use a concise verb phrase. In architecture views, include the mechanism:

- `requests account details · HTTPS API`
- `publishes payment accepted · event stream`
- `stores order state · PostgreSQL`
- `reads import file · filesystem`
- `schedules reconciliation · cron job`

Sequence messages must likewise state what happens, not just a method name.

## Keep composition truthful

Mermaid subgraphs visually imply grouping or containment. Use them only when the grouping is real and relevant: domain ownership, runtime/deployment containment, or an explicitly named trust boundary.

Do not place nodes inside a box merely for layout. If a visual grouping is not real containment, avoid it or label it clearly as a conceptual grouping.

## Avoid disconnected nodes and fan traps

Every displayed node must participate in the diagram's concern. Move contextual but unrelated nodes to prose or another view.

A broker, queue, or event bus must not erase which relationships matter. Label topics/events and producer/consumer intent so the diagram does not collapse into meaningless fans of arrows.

## Use sequence diagrams for behavior

Primary workflows often contain round trips, orchestration, asynchronous handoffs, approvals, or retries. Use `sequenceDiagram` so order and return paths remain visible.

Avoid conveyor-belt diagrams that imply data only moves forward when the implementation contains requests, callbacks, polling, retries, or acknowledgments.

Split a long happy path from materially different retry/failure behavior rather than crowding one sequence.

## Explain dynamic behavior

Software systems accumulate state and regulate flows. When material and evidenced, show or explain:

- State that accumulates in databases, queues, caches, or files
- Requests/events/jobs that change that state
- Rules, limits, approvals, or schedules controlling movement
- Feedback loops such as retries, backpressure, scaling, or operator response
- Delays such as eventual consistency, batching, or human approval

Do not add feedback loops or delays merely to make a simple system look sophisticated.

## Pair diagrams with prose

A diagram shows what relates or what happens; prose explains why it matters. Each diagram needs:

- One-sentence purpose
- Plain-language walkthrough
- Important scope/omissions only when needed to prevent misunderstanding

Do not turn the prose into a node-by-node transcription.

## Mermaid conventions

- Use stable, simple node IDs and human-readable labels.
- Prefer left-to-right flowcharts for data movement and top-down for hierarchy.
- Keep labels concise enough to render cleanly.
- Avoid decorative styling that competes with semantics.
- Do not embed links, click handlers, code paths, evidence badges, or animations.
- Do not use icons whose meaning depends on specialist knowledge.
- Use ordinary names in context/workflow diagrams and concrete project names in implementation-facing boundary/dependency diagrams.

## Design basis

These sources guide the skill, not generated project output:

- Donella Meadows, “Leverage Points: Places to Intervene in a System”
- Donella Meadows, “Dancing With Systems”
- Donella Meadows, *Thinking in Systems* excerpt (“Bathtubs 101”)
- Ilograph, “7 Common Mistakes in Architecture Diagrams”
- Ilograph, “7 More Common Mistakes in Architecture Diagrams”
- “System context diagram” overview and cited systems-engineering definition

Generated wikis use relative project links only and must not include these external references.
