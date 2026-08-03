# System Explainer (`/system-explainer`)

Pi adapter for the portable `system-explainer` skill.

## Purpose

Build a layered mental model for an unfamiliar project: vocabulary, domain model, system context and boundaries, primary read/write workflows, then repository structure and technology.

The extension only handles Pi UI and invocation plumbing. Investigation and output rules live in:

```text
~/.pi/agent/skills/system-explainer/
```

Generation runs in the current Pi session; it does not launch a subagent.

## Usage

Interactive wizard:

```text
/system-explainer
```

Direct invocation:

```text
/system-explainer . markdown
/system-explainer . html
/system-explainer https://github.com/owner/repo markdown
/system-explainer https://github.com/owner/repo html
```

The GitHub source must be a plain HTTPS repository URL. Branch, tag, file, PR, issue, SSH, and non-GitHub URLs are rejected.

## Storage

```text
~/.pi/agent/system-explainers/<repo-name>/
├── source/   # retained clone, or symlink to the current project
└── wiki/     # README.md or index.html entry point
```

A rerun replaces the existing project directory. Project names use only the repository basename, so same-name projects overwrite each other by design.

## Safety

The skill treats source as read-only, untrusted evidence. It does not install dependencies or execute repository builds, tests, scripts, generators, migrations, or applications. It never reads `.env` files.

HTML output vendors an exact-pinned Mermaid browser build into the generated wiki for offline viewing.

## Reload

After editing or installing:

```text
/reload
```
