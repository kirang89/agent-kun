# Output Contract

Generate a layered wiki for an engineer who is new to both the repository and its domain. Assume they can read source and Mermaid, but introduce every domain and architecture concept in plain language.

## Universal rules

- Generate only the selected format.
- Use relative links exclusively: internal wiki links, source links, styles, and scripts.
- Do not include external links.
- Do not include project code snippets anywhere. Mermaid definitions are diagrams, not project-code snippets.
- Do not attach links or evidence annotations to diagram nodes or edges.
- Pair each diagram with short prose explaining what it shows and why it matters.
- Start each page with a plain-language summary and end with a link to the next layer.
- Keep each concept page focused enough for roughly 5–10 minutes of reading.
- Prefer links to source over implementation detail.
- Existing documentation never overrides implementation.
- Do not mention documentation drift.

Root wiki pages link into source with `../source/<path>`. Add line ranges when they make a definition or boundary easier to open; path-only links are fine for folders and broad entry points.

Workflow pages are nested under `04-workflows/` and must never link to source. They may link back to the glossary/domain pages with `../...` paths.

## Markdown tree

```text
wiki/
├── README.md
├── 01-glossary.md
├── 02-domain-model.md
├── 03-system-architecture.md
├── 04-workflows/
│   ├── README.md
│   └── <workflow-slug>.md
└── 05-repository-map.md
```

Use fenced `mermaid` blocks for diagrams.

## HTML tree

```text
wiki/
├── index.html
├── 01-glossary.html
├── 02-domain-model.html
├── 03-system-architecture.html
├── 04-workflows/
│   ├── index.html
│   └── <workflow-slug>.html
├── 05-repository-map.html
└── assets/
    ├── styles.css
    └── mermaid.min.js
```

Follow [HTML rendering](html-rendering.md). Do not leave Markdown intermediate files in the final HTML wiki.

## Entry point

Target about ten minutes of reading. Include:

- A direct one-paragraph answer to “What is this system?”
- Who uses it
- The main ways data enters and leaves
- The central domain ideas, introduced briefly
- A “How to read this explainer” progression
- A linked table of contents

Keep implementation names, folder tours, and detailed dependencies out of the opening explanation. Do not duplicate the full diagrams from later pages.

## 1. Glossary

Capture all domain vocabulary discovered across the codebase, not only terms used by other wiki pages:

- Business/domain concepts
- Actors and roles
- Lifecycle states
- Project-specific acronyms
- Terms with special meaning inside this system
- Aliases or competing names for the same concept

Exclude generic programming and framework terms unless this project gives them domain-specific meaning.

For each term, provide a concise plain-language definition. Group related terms when this improves scanning. Explicitly cross-reference aliases. Do not turn the glossary into a class, route, event, or schema inventory.

## 2. Domain model

Explain:

- Core actors and domain concepts
- Relationships and ownership
- Important lifecycle/state transitions
- Business rules or invariants that shape behavior
- Where authoritative data models are implemented, using relative evidence links

Exclude exhaustive database schemas, class inventories, framework abstractions, and incidental implementation details.

Include one high-level Mermaid flowchart showing concepts and labeled relationships. Use ordinary domain names, not source type names, unless they are identical. Keep one abstraction level.

## 3. System architecture

Use ELI15 language. Reveal the system in progressive perspectives rather than one master diagram.

### Perspective A: system context

Create a Mermaid flowchart with:

- The whole system as one central node
- External people, systems, and environments around it
- Labeled inputs, outputs, and triggers
- No internal components
- Plain-language names

Aim for no more than about 12 external entities and comfortably fewer than 20 connections. If more exist, show the ones needed for the primary mental model and explain that the view is intentionally scoped.

### Perspective B: internal domain boundaries

Create a separate Mermaid flowchart with:

- Internal domain-level boundaries at one abstraction level
- Stateful stores only where they clarify ownership or data flow
- Every edge labeled with a verb and communication mechanism
- Trust boundaries when materially important
- No source links inside the diagram

Immediately after the diagram, include a compact communication-boundary table. For each important boundary state:

- Sender and receiver
- What moves across it
- Mechanism: API, database, queue, stream, event, file, log, scheduled job, or another concrete interface
- Synchronous/asynchronous nature when relevant
- Relative implementation evidence

### Systems behavior

Explain only evidenced, important behavior:

- **Where state accumulates:** databases, queues, caches, files
- **How data moves:** requests, events, streams, jobs
- **What controls movement:** rules, schedulers, limits, approvals
- **Feedback and delays:** retries, backpressure, autoscaling, eventual consistency, human intervention
- **System goal:** what behavior the architecture is designed to produce

Do not force every heading when a concept is absent or immaterial.

### Security and trust boundaries

Keep this inside the architecture page, not a separate security document. Cover only what implementation supports:

- Authentication and authorization boundaries
- Public versus internal interfaces
- Tenant/account isolation
- Sensitive-data storage and transport at a conceptual level
- Relative links to identity, policy enforcement, and sensitive-data boundary implementations

Never expose secrets or describe this as an audit.

### Infrastructure depth

Include independently running services/processes, managed external systems, databases, queues, caches, object stores, files, workers, and major trust/network boundaries only when they alter the mental model.

Exclude cloud inventory, CI/CD mechanics, replica counts, and environment-specific topology unless central to behavior.

## 4. User-facing workflows

Cover the selected primary read/write workflows. Collapse related workflows or split pages according to readability. Split a page when it would exceed three sequence diagrams.

Each workflow explains:

- User goal
- Trigger
- Data entering the system
- Major conceptual participants
- Data/state changes
- Result leaving the system or becoming visible
- Important async delay or failure/retry behavior only when essential

Use Mermaid `sequenceDiagram` diagrams to preserve ordering and round trips.

Workflow restrictions:

- No source links
- No project code snippets
- No implementation names
- No technical acronyms or framework jargon
- No repository paths
- Plain language first

An exact domain term is allowed when necessary. Introduce it in ordinary language and link it to the internal glossary entry.

The workflows index describes the covered read/write surface and links to every workflow page.

## 5. Repository map

Only now connect the conceptual model to implementation. Include:

- A linked table of major folders/packages and the domain concern each encapsulates
- Important entry points and interface/data boundaries when useful for a quick dive
- One high-level Mermaid package/module dependency flowchart
- A technology-stack table grounded in manifests/configuration

The dependency graph must group at package/module or major folder level, not classes/files. Label dependencies and keep one abstraction level. Split perspectives if one graph becomes a master diagram.

Do not include:

- An exhaustive directory tree
- A code-level import graph
- A class inventory
- A “Where to look when…” task guide
- Generic framework explanations

## Uncertainty

For material inferred claims, use a visibly labeled **Inference** note containing concise reasoning and relative evidence links. Never use confidence percentages.

Add **Unknowns** only when missing information materially blocks the reader's mental model. Omit it otherwise.
