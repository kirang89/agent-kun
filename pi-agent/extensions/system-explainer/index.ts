import * as path from "node:path";
import {
	DynamicBorder,
	getAgentDir,
	type ExtensionAPI,
	type ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { Container, type SelectItem, SelectList, Text } from "@earendil-works/pi-tui";

const COMMAND_NAME = "system-explainer";
const USAGE = "/system-explainer [.|https://github.com/owner/repo] [markdown|html]";

type OutputFormat = "markdown" | "html";

type ProjectSource =
	| { kind: "local"; path: string; repoName: string }
	| { kind: "github"; url: string; repoName: string };

type PartialRequest = {
	source?: ProjectSource;
	format?: OutputFormat;
};

type ExplainerRequest = {
	source: ProjectSource;
	format: OutputFormat;
};

type ParsedArgs =
	| { ok: true; request: PartialRequest }
	| { ok: false; error: string };

const SOURCE_ITEMS: SelectItem[] = [
	{
		value: "local",
		label: "Current project",
		description: "Analyze the current working directory (recommended)",
	},
	{
		value: "github",
		label: "GitHub repository",
		description: "Clone and analyze a plain github.com repository URL",
	},
];

const FORMAT_ITEMS: SelectItem[] = [
	{
		value: "markdown",
		label: "Markdown",
		description: "Linked Markdown pages with README.md as the entry point (recommended)",
	},
	{
		value: "html",
		label: "HTML",
		description: "Offline static pages with index.html as the entry point",
	},
];

export default function systemExplainerExtension(pi: ExtensionAPI) {
	pi.registerCommand(COMMAND_NAME, {
		description: "Build a layered mental model for the current project or a GitHub repository",
		getArgumentCompletions: (prefix) => {
			const values = [". markdown", ". html", "https://github.com/owner/repo markdown"];
			const matches = values.filter((value) => value.startsWith(prefix));
			return matches.length > 0 ? matches.map((value) => ({ value, label: value })) : null;
		},
		handler: async (args, ctx) => {
			if (!ctx.isIdle()) {
				ctx.ui.notify("Agent busy. Run /system-explainer when idle.", "warning");
				return;
			}

			const parsed = parseArgs(args, ctx.cwd);
			if (!parsed.ok) {
				ctx.ui.notify(`${parsed.error}\nUsage: ${USAGE}`, "error");
				return;
			}

			const request = await completeRequest(parsed.request, ctx);
			if (!request) return;

			pi.sendUserMessage(buildSkillPrompt(request));
		},
	});
}

function parseArgs(args: string | undefined, cwd: string): ParsedArgs {
	const parts = splitCommandArgs(args ?? "");
	if (parts.length === 0) return { ok: true, request: {} };
	if (parts.length > 2) return { ok: false, error: "Too many arguments." };

	const sourceToken = parts[0];
	if (!sourceToken) return { ok: true, request: {} };
	const source = parseSourceToken(sourceToken, cwd);
	if (!source.ok) return source;

	const formatToken = parts[1];
	if (!formatToken) return { ok: true, request: { source: source.source } };
	if (formatToken !== "markdown" && formatToken !== "html") {
		return { ok: false, error: `Unsupported output format: ${formatToken}` };
	}

	return { ok: true, request: { source: source.source, format: formatToken } };
}

function parseSourceToken(
	token: string,
	cwd: string,
): { ok: true; source: ProjectSource } | { ok: false; error: string } {
	if (token === ".") {
		return {
			ok: true,
			source: { kind: "local", path: cwd, repoName: path.basename(path.resolve(cwd)) },
		};
	}

	const github = parseGitHubRepoUrl(token);
	if (!github) {
		return {
			ok: false,
			error: "Project source must be '.' or a plain https://github.com/owner/repo URL.",
		};
	}
	return { ok: true, source: github };
}

function parseGitHubRepoUrl(value: string): Extract<ProjectSource, { kind: "github" }> | null {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return null;
	}

	if (
		url.protocol !== "https:" ||
		url.hostname !== "github.com" ||
		url.port ||
		url.username ||
		url.password ||
		url.search ||
		url.hash
	) {
		return null;
	}

	const match = url.pathname.match(/^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
	if (!match) return null;

	const owner = match[1];
	const repoSegment = match[2];
	if (!owner || !repoSegment) return null;
	const repoName = repoSegment.replace(/\.git$/, "");
	if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(owner)) return null;
	if (!repoName || repoName === "." || repoName === "..") return null;

	return {
		kind: "github",
		url: `https://github.com/${owner}/${repoName}`,
		repoName,
	};
}

async function completeRequest(initial: PartialRequest, ctx: ExtensionContext): Promise<ExplainerRequest | null> {
	if (initial.source && initial.format) {
		return { source: initial.source, format: initial.format };
	}
	if (ctx.mode !== "tui") {
		ctx.ui.notify(`Missing arguments. Usage: ${USAGE}`, "error");
		return null;
	}

	let source = initial.source;
	while (true) {
		if (!source) {
			source = await selectSource(ctx);
			if (!source) {
				ctx.ui.notify("System explainer cancelled", "info");
				return null;
			}
		}

		const format = initial.format ?? (await showSelect(ctx, "Select output format", FORMAT_ITEMS));
		if (format === "markdown" || format === "html") return { source, format };

		// Escape from format selection returns to source selection.
		source = undefined;
	}
}

async function selectSource(ctx: ExtensionContext): Promise<ProjectSource | null> {
	while (true) {
		const selected = await showSelect(ctx, "Select project source", SOURCE_ITEMS);
		if (!selected) return null;

		if (selected === "local") {
			return {
				kind: "local",
				path: ctx.cwd,
				repoName: path.basename(path.resolve(ctx.cwd)),
			};
		}

		const input = await ctx.ui.input("GitHub repository URL", "https://github.com/owner/repo");
		if (input === undefined) continue;

		const github = parseGitHubRepoUrl(input.trim());
		if (github) return github;
		ctx.ui.notify("Enter a plain https://github.com/owner/repo URL.", "error");
	}
}

async function showSelect(
	ctx: ExtensionContext,
	title: string,
	items: SelectItem[],
): Promise<string | null> {
	return ctx.ui.custom<string | null>((tui, theme, _keybindings, done) => {
		const container = new Container();
		container.addChild(new DynamicBorder((text: string) => theme.fg("accent", text)));
		container.addChild(new Text(theme.fg("accent", theme.bold(title))));

		const selectList = new SelectList(items, Math.min(items.length, 10), {
			selectedPrefix: (text) => theme.fg("accent", text),
			selectedText: (text) => theme.fg("accent", text),
			description: (text) => theme.fg("muted", text),
			scrollInfo: (text) => theme.fg("dim", text),
			noMatch: (text) => theme.fg("warning", text),
		});
		selectList.onSelect = (item) => done(item.value);
		selectList.onCancel = () => done(null);
		container.addChild(selectList);

		container.addChild(new Text(theme.fg("dim", "↑↓ navigate • enter select • esc go back")));
		container.addChild(new DynamicBorder((text: string) => theme.fg("accent", text)));

		return {
			render: (width: number) => container.render(width),
			invalidate: () => container.invalidate(),
			handleInput: (data: string) => {
				selectList.handleInput(data);
				tui.requestRender();
			},
		};
	});
}

function splitCommandArgs(input: string): string[] {
	const parts: string[] = [];
	let current = "";

	for (const character of input.trim()) {
		if (character === " " || character === "\t" || character === "\n") {
			if (current) {
				parts.push(current);
				current = "";
			}
			continue;
		}
		current += character;
	}

	if (current) parts.push(current);
	return parts;
}

function buildSkillPrompt(request: ExplainerRequest): string {
	const inputs = {
		source: request.source,
		format: request.format,
		agentRoot: getAgentDir(),
	};

	return `/skill:system-explainer

Build the system explainer now in this current session. The adapter has already collected the required inputs; do not ask for them again.

<system-explainer-inputs>
${JSON.stringify(inputs, null, 2)}
</system-explainer-inputs>`;
}
