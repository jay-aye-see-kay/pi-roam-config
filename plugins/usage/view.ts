// Figures derived from a window at a moment, for the page.
import type { LoginUsage, UsageWindow } from "./contract.ts";

const WARN_PERCENT = 70;
const FULL_PERCENT = 90;

/** How far through `window` `now` is, in percent (`null`: its length or reset isn't known). */
export function elapsedPercent(window: UsageWindow, now: number): number | null {
	if (window.resetsAt === null || window.seconds === null) return null;
	const left = window.resetsAt - now;
	return Math.min(100, Math.max(0, Math.round(100 * (1 - left / (window.seconds * 1000)))));
}

/** The colour a used share has. */
export function semanticOf(percent: number): "neutral" | "warning" | "negative" {
	return percent >= FULL_PERCENT ? "negative" : percent >= WARN_PERCENT ? "warning" : "neutral";
}

/** The two windows the rail shows, the short one and the week: Claude's, else OpenCode Go's. */
export function railWindows(logins: readonly LoginUsage[]): readonly UsageWindow[] {
	for (const ids of [
		["five_hour", "seven_day"],
		["go_rolling", "go_weekly"],
	])
		for (const { windows } of logins) {
			const shown = windows.filter(({ id }) => ids.includes(id));
			if (shown.length > 0) return shown;
		}
	return [];
}

/** Whether `window` started over since it was read: its used share is then out of date. */
export function hasReset(window: UsageWindow, now: number): boolean {
	return window.resetsAt !== null && window.resetsAt <= now;
}
