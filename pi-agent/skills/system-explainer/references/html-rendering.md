# HTML Rendering

HTML output is a small offline documentation site with a “technical field guide” aesthetic: editorial typography, restrained blueprint colors, evidence-rich tables, and generous reading space. It must remain useful without a web server.

## Prepare local assets

From the skill directory, run the bundled helper with the output assets directory:

```text
scripts/prepare-html-assets.sh <absolute-project-root>/wiki/assets
```

The helper copies the pinned stylesheet and downloads Mermaid 11.16.0 from an exact URL, verifying its SHA-256 checksum. This is agent tooling, not repository code execution.

If asset preparation fails, stop and suggest Markdown. Do not emit HTML with a CDN URL or a missing Mermaid runtime.

## Page shell

Every HTML file must be a complete document containing:

- `<!doctype html>` and `lang="en"`
- UTF-8 and responsive viewport metadata
- A specific page title ending with the repository name
- A short local navigation header
- A semantic `<main>` article
- Previous/next layer navigation
- Local stylesheet and Mermaid script references

Root-page asset paths:

```text
assets/styles.css
assets/mermaid.min.js
```

Workflow-page asset paths:

```text
../assets/styles.css
../assets/mermaid.min.js
```

Use matching relative depth for internal navigation and source evidence links.

## Mermaid

Represent each diagram as:

```html
<pre class="mermaid">
flowchart LR
  ...
</pre>
```

Load the local script near the end of `<body>`, then initialize it with:

```html
<script src="assets/mermaid.min.js"></script>
<script>
  mermaid.initialize({
    startOnLoad: true,
    securityLevel: "strict",
    theme: "base",
    themeVariables: {
      primaryColor: "#e9f0ec",
      primaryTextColor: "#18231f",
      primaryBorderColor: "#557064",
      lineColor: "#5d7068",
      secondaryColor: "#f4ead8",
      tertiaryColor: "#edf2f0",
      fontFamily: "Avenir Next, Segoe UI, sans-serif"
    }
  });
</script>
```

Adjust the script path for nested workflow pages. Do not use Mermaid `click` directives, external assets, animation, or relaxed security.

## Semantic content patterns

Use the bundled CSS classes consistently:

- `.site-header` for compact global navigation
- `.page` for the main article
- `.eyebrow` for the layer label
- `.lede` for the opening plain-language summary
- `.reading-path` for the progressive TOC
- `.callout` and `.callout.inference` for important notes/inferences
- `.evidence-table` for architecture/repository evidence
- `.page-nav` for previous/next links
- `.term-list` for glossary definitions

Use semantic headings, `<nav aria-label>`, `<table>`, `<dl>`, and `<code>` for identifiers/paths. Project source must never be embedded in `<pre>` or `<code>` blocks as snippets; links are enough.

## Accessibility and portability

- Preserve a logical heading order.
- Give every navigation block an accessible label.
- Ensure links make sense out of context.
- Include visible keyboard focus styles.
- Do not rely on hover for information.
- Do not use external fonts, images, scripts, stylesheets, or URLs.
- Do not add motion.
- Keep tables horizontally scrollable on narrow screens.
- Ensure the page remains readable if Mermaid rendering fails; surrounding prose must still explain the view.

## Format purity

HTML mode produces only `.html` content pages plus `assets/styles.css` and `assets/mermaid.min.js`. Do not leave `.md` files or temporary Mermaid downloads in `wiki/`.
