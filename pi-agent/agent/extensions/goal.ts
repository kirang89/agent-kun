/**
 * Goal Extension
 *
 * Session-scoped autonomous /goal loop. /goal <text> starts work immediately and
 * keeps sending bounded continuation prompts until the agent calls goal_update
 * complete, the user pauses/clears it, or the iteration budget is reached.
 *
 * Manual validation:
 * 1. /reload
 * 2. /goal create four /tmp/pi_goal_{1..4}.txt files, one per response, then call goal_update complete
 * 3. Verify the first turn starts immediately without another prompt
 * 4. Verify follow-up turns continue automatically until goal_update complete
 * 5. /goal pause during an active run; verify no next continuation is accepted
 * 6. /goal resume; verify the loop continues, preserving budget unless budget was reached
 * 7. /goal turns 2 with a goal that needs more iterations; verify budgetReached pauses the loop
 * 8. Send a user message during an active loop; verify it preempts, then the loop continues afterward
 * 9. /goal clear; verify footer clears, goal_update disables, and stale queued continuations no-op
 * 10. Quit/resume same session; verify restored active goal is paused until /goal resume
 * 11. /goal with verify:/constraints:/boundaries:/stop when: lines; verify /goal status and prompts include contract
 */

import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext, SessionStartEvent } from "@earendil-works/pi-coding-agent";
import { StringEnum } from "@earendil-works/pi-ai";
import { Type } from "typebox";

type GoalStatus = "active" | "paused" | "cleared" | "completed" | "budgetReached";
type GoalContractField = "outcome" | "verification" | "constraints" | "boundaries" | "stopWhen";

interface GoalContract {
	outcome?: string;
	verification?: string;
	constraints?: string;
	boundaries?: string;
	stopWhen?: string;
}

interface GoalState {
	status: GoalStatus;
	text?: string;
	contract?: GoalContract;
	startedAt?: number;
	updatedAt: number;
	lastReason?: string;
	maxTurns: number;
	turnsUsed: number;
	loopGeneration: number;
}

interface ParsedGoalInput {
	text: string;
	contract?: GoalContract;
}

const GOAL_STATE_TYPE = "goal-state";
const GOAL_TOOL_NAME = "goal_update";
const DEFAULT_MAX_TURNS = 10;
const LOOP_MARKER_PREFIX = "<!-- pi-goal-loop:";
const LOOP_MARKER_SUFFIX = " -->";

const CLEAR_ALIASES = new Set(["clear", "stop", "off", "reset", "none", "cancel"]);

const goalUpdateSchema = Type.Object({
	action: StringEnum(["set", "refine", "complete", "clear"] as const),
	text: Type.Optional(Type.String({ description: "Replacement goal text for set/refine actions." })),
	reason: Type.Optional(Type.String({ description: "Brief reason for completing or clearing the goal." })),
});

export default function goalExtension(pi: ExtensionAPI): void {
	let state: GoalState = inactiveState("cleared");
	let goalToolRegistered = false;
	let activeGoalRunInProgress = false;

	function inactiveState(status: Exclude<GoalStatus, "active" | "paused" | "budgetReached">): GoalState {
		return {
			status,
			updatedAt: Date.now(),
			maxTurns: DEFAULT_MAX_TURNS,
			turnsUsed: 0,
			loopGeneration: 0,
		};
	}

	function hasGoalText(current: GoalState): boolean {
		return typeof current.text === "string" && current.text.trim().length > 0;
	}

	function isActiveGoal(current: GoalState): boolean {
		return current.status === "active" && hasGoalText(current);
	}

	function isRecoverableGoal(current: GoalState): boolean {
		return (current.status === "active" || current.status === "paused" || current.status === "budgetReached") && hasGoalText(current);
	}

	function normalizeGoalText(text: string): string {
		const trimmed = text.trim();
		if (trimmed.length === 0) throw new Error("Goal cannot be empty.");
		return trimmed;
	}

	function getTurnSummary(current: GoalState): string {
		return `${current.turnsUsed}/${current.maxTurns}`;
	}

	function nextGeneration(): number {
		return state.loopGeneration + 1;
	}

	function activeToolsWithoutGoalTool(): string[] {
		return pi.getActiveTools().filter((name) => name !== GOAL_TOOL_NAME);
	}

	function enableGoalTool(): void {
		ensureGoalToolRegistered();
		const activeTools = pi.getActiveTools();
		if (!activeTools.includes(GOAL_TOOL_NAME)) {
			pi.setActiveTools([...activeTools, GOAL_TOOL_NAME]);
		}
	}

	function disableGoalTool(): void {
		const activeTools = pi.getActiveTools();
		if (activeTools.includes(GOAL_TOOL_NAME)) {
			pi.setActiveTools(activeToolsWithoutGoalTool());
		}
	}

	function syncGoalTool(): void {
		if (isActiveGoal(state)) {
			enableGoalTool();
		} else {
			disableGoalTool();
		}
	}

	function updateStatus(ctx: ExtensionContext): void {
		if (isActiveGoal(state)) {
			ctx.ui.setStatus("goal", `🎯 ${getTurnSummary(state)}`);
			return;
		}

		if (state.status === "paused" && state.text) {
			ctx.ui.setStatus("goal", `🎯 paused ${getTurnSummary(state)}`);
			return;
		}

		if (state.status === "budgetReached" && state.text) {
			ctx.ui.setStatus("goal", `🎯 budget ${getTurnSummary(state)}`);
			return;
		}

		ctx.ui.setStatus("goal", undefined);
	}

	function persistState(nextState: GoalState, ctx?: ExtensionContext): void {
		state = nextState;
		pi.appendEntry<GoalState>(GOAL_STATE_TYPE, state);
		syncGoalTool();
		if (ctx) updateStatus(ctx);
	}

	function setNewGoal(input: string, ctx: ExtensionContext): void {
		const parsed = parseGoalInput(input);
		const now = Date.now();
		persistState(
			{
				status: "active",
				text: parsed.text,
				contract: parsed.contract,
				startedAt: now,
				updatedAt: now,
				lastReason: "Goal started.",
				maxTurns: DEFAULT_MAX_TURNS,
				turnsUsed: 0,
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
	}

	function replaceGoalPreservingBudget(input: string, ctx: ExtensionContext): void {
		const parsed = parseGoalInput(input);
		persistState(
			{
				...state,
				status: "active",
				text: parsed.text,
				contract: parsed.contract,
				updatedAt: Date.now(),
				lastReason: "Goal refined.",
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
	}

	function stopGoal(status: "cleared" | "completed", ctx: ExtensionContext, reason?: string): void {
		persistState(
			{
				status,
				text: state.text,
				contract: state.contract,
				startedAt: state.startedAt,
				updatedAt: Date.now(),
				lastReason: reason ?? (status === "completed" ? "Goal completed." : "Goal cleared."),
				maxTurns: state.maxTurns,
				turnsUsed: state.turnsUsed,
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
	}

	function pauseGoal(ctx: ExtensionContext, reason = "Goal paused."): void {
		if (!isActiveGoal(state)) return;
		persistState(
			{
				...state,
				status: "paused",
				updatedAt: Date.now(),
				lastReason: reason,
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
	}

	function resumeGoal(ctx: ExtensionContext): void {
		if (!isRecoverableGoal(state)) throw new Error("No paused or budget-reached goal to resume.");
		const resetBudget = state.status === "budgetReached";
		persistState(
			{
				...state,
				status: "active",
				turnsUsed: resetBudget ? 0 : state.turnsUsed,
				updatedAt: Date.now(),
				lastReason: resetBudget ? "Goal resumed with reset budget." : "Goal resumed.",
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
	}

	function setTurnCap(maxTurns: number, ctx: ExtensionContext): void {
		if (!Number.isInteger(maxTurns) || maxTurns < state.turnsUsed + 1) {
			throw new Error(`Turn cap must be an integer greater than turns used (${state.turnsUsed}).`);
		}
		if (!isRecoverableGoal(state)) {
			throw new Error("No goal with text to apply a turn cap to.");
		}

		persistState(
			{
				...state,
				maxTurns,
				updatedAt: Date.now(),
				lastReason: `Goal iteration cap set to ${maxTurns}.`,
			},
			ctx,
		);
	}

	function markBudgetReached(ctx: ExtensionContext): void {
		if (!isActiveGoal(state)) return;

		const reason = `Goal iteration budget reached (${getTurnSummary(state)}).`;
		persistState(
			{
				...state,
				status: "budgetReached",
				updatedAt: Date.now(),
				lastReason: reason,
				loopGeneration: nextGeneration(),
			},
			ctx,
		);
		pi.sendMessage(
			{
				customType: "goal-budget-reached",
				content: `${reason} Use /goal resume to reset the budget and continue, /goal turns N to raise the cap, /goal done, or /goal clear.`,
				display: true,
			},
			{ deliverAs: "followUp", triggerTurn: false },
		);
	}

	function inform(ctx: ExtensionContext, message: string, type: "info" | "warning" | "error" = "info"): void {
		if (ctx.hasUI) {
			ctx.ui.notify(message, type);
			return;
		}
		console.log(message);
	}

	function formatGoalHelp(): string {
		return `Autonomous /goal format:

/goal <goal headline>
verify: <specific proof that done is true>
constraints: <what must not change or regress>
boundaries: <files/dirs/tools/systems in scope>
stop when: <condition where Pi should stop and clear/ask>

Commands:
- /goal help — show this format guide
- /goal status — show state, turns, contract, and last reason
- /goal pause — pause the active loop without clearing the goal
- /goal resume — resume a paused goal; resets turns only after budget reached
- /goal turns N — set the iteration budget for the current goal
- /goal done — mark the goal completed manually
- /goal clear — clear the goal and stop the loop
- /goal stop|off|reset|none|cancel — aliases for /goal clear`;
	}

	function formatGoalDetails(current: GoalState): string {
		const lines: string[] = [];
		lines.push(`Status: ${current.status}`);
		lines.push(`Iterations: ${getTurnSummary(current)}`);
		if (current.startedAt) lines.push(`Started: ${new Date(current.startedAt).toLocaleString()} (${formatAge(Date.now() - current.startedAt)} ago)`);
		lines.push(`Updated: ${new Date(current.updatedAt).toLocaleString()} (${formatAge(Date.now() - current.updatedAt)} ago)`);
		if (current.lastReason) lines.push(`Last reason: ${current.lastReason}`);
		if (current.text) lines.push(`\nGoal:\n${current.text}`);
		const contract = formatContract(current.contract);
		if (contract) lines.push(`\nCompletion contract:\n${contract}`);
		if (isActiveGoal(current)) lines.push("\nNext: loop will continue automatically after each response until goal_update complete, pause/clear, or budget reached.");
		else if (current.status === "paused") lines.push("\nNext: use /goal resume to continue manually.");
		else if (current.status === "budgetReached") lines.push("\nNext: use /goal resume to reset the budget, or /goal turns N to raise the cap.");
		else if (!current.text) return "No active goal.";
		return lines.join("\n");
	}

	function formatAge(milliseconds: number): string {
		const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
		const minutes = Math.floor(totalSeconds / 60);
		const seconds = totalSeconds % 60;
		if (minutes < 1) return `${seconds}s`;
		const hours = Math.floor(minutes / 60);
		if (hours < 1) return `${minutes}m ${seconds}s`;
		return `${hours}h ${minutes % 60}m`;
	}

	async function promptForGoal(ctx: ExtensionCommandContext, prefill = ""): Promise<void> {
		if (!ctx.hasUI) {
			inform(ctx, "Use /goal <text> to start an autonomous goal loop.");
			return;
		}

		const text = await ctx.ui.editor("What is the goal?", prefill);
		if (!text?.trim()) return;
		startNewGoal(text, ctx);
	}

	async function promptForTurnCap(ctx: ExtensionCommandContext): Promise<void> {
		if (!isRecoverableGoal(state)) {
			inform(ctx, "No goal with text to apply a turn cap to.", "warning");
			return;
		}

		if (!ctx.hasUI) {
			inform(ctx, `Iterations used: ${getTurnSummary(state)}. Use /goal turns N to change the cap.`);
			return;
		}

		const input = await ctx.ui.input("Goal iteration cap", `Current: ${getTurnSummary(state)}`);
		if (!input?.trim()) return;
		handleTurnsCommand(input.trim(), ctx);
	}

	function handleTurnsCommand(args: string, ctx: ExtensionContext): void {
		if (!isRecoverableGoal(state)) {
			inform(ctx, "No goal with text to apply a turn cap to.", "warning");
			return;
		}

		if (args.trim().length === 0) {
			inform(ctx, `Iterations used: ${getTurnSummary(state)}`);
			return;
		}

		const parsed = Number(args.trim());
		try {
			setTurnCap(parsed, ctx);
			inform(ctx, `Goal iteration cap set to ${state.maxTurns}. Iterations used: ${state.turnsUsed}.`);
		} catch (error) {
			inform(ctx, error instanceof Error ? error.message : String(error), "error");
		}
	}

	async function showGoalMenu(ctx: ExtensionCommandContext): Promise<void> {
		const options = ["Show goal", "Help", state.status === "active" ? "Pause goal" : "Resume goal", "Edit and restart", "Set turn cap", "Mark done", "Clear goal"];
		const choice = await ctx.ui.select("Goal", options);
		if (!choice) return;

		if (choice === "Show goal") {
			inform(ctx, formatGoalDetails(state));
			return;
		}
		if (choice === "Help") {
			inform(ctx, formatGoalHelp());
			return;
		}
		if (choice === "Edit and restart") {
			await promptForGoal(ctx, state.text ?? "");
			return;
		}
		if (choice === "Set turn cap") {
			await promptForTurnCap(ctx);
			return;
		}
		if (choice === "Pause goal") {
			pauseGoal(ctx);
			inform(ctx, "Goal paused.");
			return;
		}
		if (choice === "Resume goal") {
			handleResume(ctx);
			return;
		}
		if (choice === "Mark done") {
			stopGoal("completed", ctx, "Goal marked completed manually.");
			inform(ctx, "Goal marked completed.");
			return;
		}
		if (choice === "Clear goal") {
			stopGoal("cleared", ctx, "Goal cleared manually.");
			inform(ctx, "Goal cleared.");
		}
	}

	function startNewGoal(text: string, ctx: ExtensionContext): void {
		if (!ctx.isIdle()) {
			inform(ctx, "Cannot set a new /goal while the agent is running. Use /goal pause or /goal clear, or wait for idle.", "warning");
			return;
		}

		try {
			setNewGoal(text, ctx);
			inform(ctx, `Goal set (${state.maxTurns}-iteration budget). Starting autonomous loop.`);
			queueGoalPrompt("start");
		} catch (error) {
			inform(ctx, error instanceof Error ? error.message : String(error), "error");
		}
	}

	function handleResume(ctx: ExtensionContext): void {
		try {
			resumeGoal(ctx);
			inform(ctx, `Goal resumed (${getTurnSummary(state)} iterations).`);
			if (ctx.isIdle()) queueGoalPrompt("continue");
		} catch (error) {
			inform(ctx, error instanceof Error ? error.message : String(error), "error");
		}
	}

	function getGoalArgumentCompletions(argumentPrefix: string) {
		const prefix = argumentPrefix.trimStart().toLowerCase();
		const items = [
			{ value: "help", label: "help", description: "Show goal format, examples, and commands" },
			{ value: "status", label: "status", description: "Show state, turns, contract, and last reason" },
			{ value: "pause", label: "pause", description: "Pause active loop; keep goal" },
			{ value: "resume", label: "resume", description: "Resume paused/budgeted goal" },
			{ value: "turns 10", label: "turns 10", description: "Set iteration budget" },
			{ value: "done", label: "done", description: "Mark goal completed manually" },
			{ value: "clear", label: "clear", description: "Clear goal" },
			{ value: "cancel", label: "cancel", description: "Alias for clear" },
			{
				value: "<goal>\nverify: <proof>\nconstraints: <limits>\nboundaries: <scope>\nstop when: <blocker>",
				label: "new goal template",
				description: "Start an autonomous loop with a completion contract",
			},
		];
		return items.filter((item) => item.value.toLowerCase().startsWith(prefix) || item.label.toLowerCase().includes(prefix));
	}

	function queueGoalPrompt(kind: "start" | "continue"): void {
		if (!isActiveGoal(state)) return;
		pi.sendUserMessage(withLoopMarker(buildGoalPrompt(kind), state.loopGeneration), { deliverAs: "followUp" });
	}

	function withLoopMarker(prompt: string, generation: number): string {
		return `${LOOP_MARKER_PREFIX}${generation}${LOOP_MARKER_SUFFIX}\n${prompt}`;
	}

	function parseLoopMessage(text: string): { generation: number; body: string } | undefined {
		if (!text.startsWith(LOOP_MARKER_PREFIX)) return undefined;
		const markerEnd = text.indexOf(LOOP_MARKER_SUFFIX);
		if (markerEnd === -1) return undefined;
		const generationText = text.slice(LOOP_MARKER_PREFIX.length, markerEnd);
		const generation = Number(generationText);
		if (!Number.isInteger(generation)) return undefined;
		return { generation, body: text.slice(markerEnd + LOOP_MARKER_SUFFIX.length).trimStart() };
	}

	function buildGoalPrompt(kind: "start" | "continue"): string {
		const heading = kind === "start" ? "Start working toward this autonomous /goal." : "Continue working toward this autonomous /goal.";
		const contract = formatContractPrompt(state.contract);
		return `${heading}

Goal:
${state.text}
${contract ? `\n${contract}\n` : ""}
Iteration budget: ${state.turnsUsed}/${state.maxTurns} iterations used.

Instructions:
- Take the next concrete step toward the goal now.
- Do not stop merely because there is more work; the /goal loop will continue automatically.
- When the goal is fully complete, call goal_update with action "complete" and include concrete evidence in the reason.
- goal_update complete is the only automatic completion signal; if you do not call it, the loop continues until paused, cleared, or budget reaches ${state.maxTurns}.
- If a completion contract is present, only call goal_update complete when the outcome is satisfied and the verification criterion has concrete evidence in the conversation.
- Respect any constraints and boundaries in the completion contract.
- If the stop_when condition happens, or the goal is impossible, obsolete, or unsafe, explain why and call goal_update with action "clear".
- Keep final responses concise: report progress, blockers, or completion evidence.`;
	}

	function parseGoalInput(input: string): ParsedGoalInput {
		const contract: GoalContract = {};
		const goalLines: string[] = [];

		for (const line of input.split(/\r?\n/)) {
			const parsed = parseContractLine(line);
			if (!parsed) {
				goalLines.push(line);
				continue;
			}
			appendContractField(contract, parsed.field, parsed.value);
		}

		const text = normalizeGoalText(goalLines.join("\n").trim() || contract.outcome || input);
		return { text, contract: hasContract(contract) ? contract : undefined };
	}

	function parseContractLine(line: string): { field: GoalContractField; value: string } | undefined {
		const match = line.match(/^\s*([^:]{1,40}):\s*(.+?)\s*$/);
		if (!match) return undefined;
		const field = contractFieldForPrefix(match[1]);
		if (!field) return undefined;
		return { field, value: match[2] };
	}

	function contractFieldForPrefix(prefix: string): GoalContractField | undefined {
		const normalized = prefix.trim().toLowerCase().replace(/[ _-]+/g, " ");
		if (normalized === "outcome" || normalized === "goal" || normalized === "done") return "outcome";
		if (normalized === "verify" || normalized === "verified by" || normalized === "verification" || normalized === "check" || normalized === "proof") return "verification";
		if (normalized === "constraints" || normalized === "constraint" || normalized === "preserve" || normalized === "must not") return "constraints";
		if (normalized === "boundaries" || normalized === "boundary" || normalized === "scope" || normalized === "in scope") return "boundaries";
		if (normalized === "stop when" || normalized === "blocked" || normalized === "stop") return "stopWhen";
		return undefined;
	}

	function appendContractField(contract: GoalContract, field: GoalContractField, value: string): void {
		const current = contract[field];
		contract[field] = current ? `${current}\n${value}` : value;
	}

	function hasContract(contract: GoalContract): boolean {
		return Boolean(contract.outcome || contract.verification || contract.constraints || contract.boundaries || contract.stopWhen);
	}

	function formatContractPrompt(contract: GoalContract | undefined): string {
		const formatted = formatContract(contract);
		return formatted ? `Completion contract:\n${formatted}` : "";
	}

	function formatContract(contract: GoalContract | undefined): string {
		if (!contract || !hasContract(contract)) return "";
		const lines: string[] = [];
		if (contract.outcome) lines.push(`- Outcome: ${contract.outcome}`);
		if (contract.verification) lines.push(`- Verification: ${contract.verification}`);
		if (contract.constraints) lines.push(`- Constraints: ${contract.constraints}`);
		if (contract.boundaries) lines.push(`- Boundaries: ${contract.boundaries}`);
		if (contract.stopWhen) lines.push(`- Stop when: ${contract.stopWhen}`);
		return lines.join("\n");
	}

	function restoreState(event: SessionStartEvent, ctx: ExtensionContext): void {
		state = inactiveState("cleared");
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type !== "custom" || entry.customType !== GOAL_STATE_TYPE) continue;
			const restored = normalizeRestoredState(entry.data);
			if (restored) state = restored;
		}

		// Restored active loops require an explicit /goal resume so resume/startup never surprises the user with unattended work.
		if (isActiveGoal(state) && event.reason !== "reload") {
			state = {
				...state,
				status: "paused",
				updatedAt: Date.now(),
				lastReason: "Restored from session; use /goal resume to continue.",
				loopGeneration: state.loopGeneration + 1,
			};
			pi.appendEntry<GoalState>(GOAL_STATE_TYPE, state);
			inform(ctx, "Restored active /goal as paused. Use /goal resume to continue.");
		}

		if (isActiveGoal(state) && state.turnsUsed >= state.maxTurns) {
			state = { ...state, status: "budgetReached", updatedAt: Date.now(), lastReason: `Goal iteration budget reached (${getTurnSummary(state)}).`, loopGeneration: state.loopGeneration + 1 };
			pi.appendEntry<GoalState>(GOAL_STATE_TYPE, state);
		}

		syncGoalTool();
		updateStatus(ctx);
	}

	function normalizeRestoredState(data: unknown): GoalState | undefined {
		if (!data || typeof data !== "object") return undefined;
		const candidate = data as Partial<GoalState> & { status?: string };
		const maxTurns = Number.isInteger(candidate.maxTurns) && candidate.maxTurns > 0 ? candidate.maxTurns : DEFAULT_MAX_TURNS;
		const turnsUsed = Number.isInteger(candidate.turnsUsed) && candidate.turnsUsed >= 0 ? candidate.turnsUsed : 0;
		const updatedAt = typeof candidate.updatedAt === "number" ? candidate.updatedAt : Date.now();
		const startedAt = typeof candidate.startedAt === "number" ? candidate.startedAt : updatedAt;
		const text = typeof candidate.text === "string" && candidate.text.trim().length > 0 ? candidate.text.trim() : undefined;
		const contract = normalizeRestoredContract(candidate.contract);
		const lastReason = typeof candidate.lastReason === "string" && candidate.lastReason.trim().length > 0 ? candidate.lastReason.trim() : undefined;
		const loopGeneration = Number.isInteger(candidate.loopGeneration) && candidate.loopGeneration >= 0 ? candidate.loopGeneration : 0;
		const status = normalizeRestoredStatus(candidate.status);

		if ((status === "active" || status === "paused" || status === "budgetReached") && !text) {
			return inactiveState("cleared");
		}

		return {
			status,
			text,
			contract,
			startedAt,
			updatedAt,
			lastReason,
			maxTurns,
			turnsUsed,
			loopGeneration,
		};
	}

	function normalizeRestoredContract(value: unknown): GoalContract | undefined {
		if (!value || typeof value !== "object") return undefined;
		const candidate = value as Partial<Record<GoalContractField, unknown>>;
		const contract: GoalContract = {};
		for (const field of ["outcome", "verification", "constraints", "boundaries", "stopWhen"] as const) {
			const fieldValue = candidate[field];
			if (typeof fieldValue === "string" && fieldValue.trim().length > 0) contract[field] = fieldValue.trim();
		}
		return hasContract(contract) ? contract : undefined;
	}

	function normalizeRestoredStatus(status: string | undefined): GoalStatus {
		if (status === "active" || status === "paused" || status === "cleared" || status === "completed" || status === "budgetReached") {
			return status;
		}
		if (status === "wip") return "active";
		if (status === "maxTurnsReached") return "budgetReached";
		return "cleared";
	}

	function ensureGoalToolRegistered(): void {
		if (goalToolRegistered) return;
		goalToolRegistered = true;

		pi.registerTool({
			name: GOAL_TOOL_NAME,
			label: "Goal Update",
			description: "Refine, complete, or clear the current autonomous /goal loop.",
			promptSnippet: "Refine, complete, or clear the active autonomous /goal loop",
			promptGuidelines: [
				"Use goal_update complete as soon as the active /goal is fully satisfied; include concrete evidence in the reason. Without this tool call, the /goal loop will continue until paused, cleared, or budget-limited.",
				"Use goal_update refine only when the user's active /goal clearly changes direction. Use goal_update clear only after explaining that the goal is impossible, obsolete, unsafe, or reached a stop_when condition.",
				"Do not use goal_update to create the first goal; the user must opt in with /goal first.",
			],
			parameters: goalUpdateSchema,
			async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
				if (!isActiveGoal(state)) {
					throw new Error("No active /goal to update. The user must set one with /goal first.");
				}

				if (params.action === "set" || params.action === "refine") {
					if (!params.text?.trim()) throw new Error(`goal_update ${params.action} requires text.`);
					replaceGoalPreservingBudget(params.text, ctx);
					return {
						content: [{ type: "text", text: `Goal ${params.action === "set" ? "updated" : "refined"}.` }],
						details: { state },
					};
				}

				if (params.action === "complete") {
					stopGoal("completed", ctx, params.reason ?? "Goal completed.");
					return {
						content: [{ type: "text", text: params.reason ? `Goal completed: ${params.reason}` : "Goal completed." }],
						details: { state },
					};
				}

				if (params.action === "clear") {
					stopGoal("cleared", ctx, params.reason ?? "Goal cleared.");
					return {
						content: [{ type: "text", text: params.reason ? `Goal cleared: ${params.reason}` : "Goal cleared." }],
						details: { state },
					};
				}

				throw new Error(`Unsupported goal_update action: ${params.action}`);
			},
		});
	}

	ensureGoalToolRegistered();

	pi.registerCommand("goal", {
		description: "Autonomous goal loop; use /goal help for format",
		getArgumentCompletions: getGoalArgumentCompletions,
		handler: async (args, ctx) => {
			const trimmed = args.trim();

			if (trimmed.length === 0) {
				if (isRecoverableGoal(state)) {
					if (!ctx.hasUI) {
						inform(ctx, formatGoalDetails(state));
						return;
					}
					await showGoalMenu(ctx);
					return;
				}
				await promptForGoal(ctx);
				return;
			}

			const [command = "", ...restParts] = trimmed.split(/\s+/);
			const rest = restParts.join(" ");

			if (command === "set" || command === "run") {
				startNewGoal(rest, ctx);
				return;
			}

			if (command === "show" || command === "status") {
				inform(ctx, formatGoalDetails(state));
				return;
			}

			if (command === "help") {
				inform(ctx, formatGoalHelp());
				return;
			}

			if (command === "edit") {
				await promptForGoal(ctx, state.text ?? "");
				return;
			}

			if (command === "pause") {
				if (!isActiveGoal(state)) {
					inform(ctx, "No active goal to pause.", "warning");
					return;
				}
				pauseGoal(ctx);
				inform(ctx, "Goal paused.");
				return;
			}

			if (command === "resume") {
				handleResume(ctx);
				return;
			}

			if (CLEAR_ALIASES.has(command)) {
				stopGoal("cleared", ctx, `Goal cleared via /goal ${command}.`);
				inform(ctx, "Goal cleared.");
				return;
			}

			if (command === "done") {
				stopGoal("completed", ctx, "Goal marked completed manually.");
				inform(ctx, "Goal marked completed.");
				return;
			}

			if (command === "turns") {
				handleTurnsCommand(rest, ctx);
				return;
			}

			startNewGoal(trimmed, ctx);
		},
	});

	pi.on("session_start", async (event, ctx) => {
		restoreState(event, ctx);
	});

	pi.on("input", async (event) => {
		const loopMessage = parseLoopMessage(event.text);
		if (!loopMessage) return { action: "continue" };

		if (event.source !== "extension" || !isActiveGoal(state) || loopMessage.generation !== state.loopGeneration) {
			return { action: "handled" };
		}

		return { action: "transform", text: loopMessage.body, images: event.images };
	});

	pi.on("before_agent_start", async (event) => {
		if (!isActiveGoal(state)) return undefined;

		activeGoalRunInProgress = true;
		const contract = formatContractPrompt(state.contract);
		return {
			systemPrompt:
				event.systemPrompt +
				`

ACTIVE AUTONOMOUS SESSION GOAL (/goal):
${state.text}
${contract ? `\n${contract}` : ""}

You are inside a bounded autonomous /goal loop:
- Make concrete progress toward the active goal each time you respond.
- Do not ask whether to continue merely because work remains; the extension will continue automatically.
- If a user message preempts the loop, handle that message while still respecting the active goal when compatible.
- When the goal is fully complete, call goal_update with action "complete" and include concrete evidence in the reason. This is the only automatic completion signal.
- If a completion contract is present, use it to decide when complete is valid: satisfy the outcome, produce verification evidence, respect constraints/boundaries, and stop/clear if stop_when occurs.
- If the goal is impossible, obsolete, or unsafe, explain why and call goal_update with action "clear".
- System, developer, and explicit user instructions remain higher priority than the goal.
`,
		};
	});

	pi.on("agent_end", async (_event, ctx) => {
		if (!activeGoalRunInProgress) return;
		activeGoalRunInProgress = false;
		if (!hasGoalText(state)) return;

		persistState(
			{
				...state,
				turnsUsed: state.turnsUsed + 1,
				updatedAt: Date.now(),
				lastReason: isActiveGoal(state) ? "Agent turn ended; goal still active." : state.lastReason,
			},
			ctx,
		);

		if (!isActiveGoal(state)) return;

		if (state.turnsUsed >= state.maxTurns) {
			markBudgetReached(ctx);
			return;
		}

		if (ctx.hasPendingMessages()) return;
		queueGoalPrompt("continue");
	});
}
