// The services' usage answers, read tolerantly, after the shapes Jack's pi `/usage` command reads. Only percentages,
// reset times, window and model names, and an extra-usage amount are kept.
import type { UsageWindow } from "./contract.ts";

const HOUR = 3600;
const WEEK = 7 * 24 * HOUR;

export type Parsed = { readonly windows: UsageWindow[]; readonly notes: string[] };

const LABELS: Readonly<Record<string, string>> = {
	five_hour: "5-hour window",
	seven_day: "Week, all models",
	seven_day_opus: "Week, Opus",
	seven_day_sonnet: "Week, Sonnet",
	seven_day_oauth_apps: "Week, connected apps",
	extra_usage: "Extra usage",
};

/**
 * Anthropic's answer: its `limits` list (`kind`, `percent`, a scoped model's name), then any top-level entry with a
 * numeric `utilization` (a percentage) that the list didn't have; `spend` when extra usage is on.
 */
export function parseClaude(body: unknown): Parsed {
	const root = record(body);
	const windows = new Map<string, UsageWindow>();
	const add = (id: string, label: string, used: unknown, resets: unknown) => {
		const usedPercent = num(used);
		const key = id.slice(0, 60);
		if (usedPercent === undefined || windows.has(key)) return;
		windows.set(key, {
			id: key,
			label: label.slice(0, 60),
			usedPercent: Math.max(0, usedPercent),
			resetsAt: timeOf(resets),
			seconds: key.startsWith("five_hour") ? 5 * HOUR : key.startsWith("seven_day") ? WEEK : null,
		});
	};
	for (const raw of Array.isArray(root.limits) ? root.limits : []) {
		const limit = record(raw);
		const kind = typeof limit.kind === "string" ? limit.kind : "limit";
		const named = record(record(limit.scope).model).display_name;
		const model = typeof named === "string" ? named : undefined;
		const base = kind === "session" ? "five_hour" : kind.startsWith("weekly") ? "seven_day" : kind;
		const id = model === undefined ? base : `${base}_${model.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
		const label = model === undefined ? (LABELS[base] ?? words(kind)) : `Week, ${model}`;
		add(id, label, limit.percent, limit.resets_at);
	}
	for (const [id, value] of Object.entries(root)) {
		const entry = record(value);
		add(id, LABELS[id] ?? words(id), entry.utilization, entry.resets_at);
	}
	const spend = record(root.spend);
	const used = record(spend.used);
	const amount = num(used.amount_minor);
	const notes: string[] = [];
	if (spend.enabled === true && amount !== undefined) {
		const digits = Math.min(6, Math.max(0, Math.round(num(used.exponent) ?? 2)));
		const currency = typeof used.currency === "string" ? used.currency.slice(0, 8) : "";
		notes.push(`Extra usage spent: ${(amount / 10 ** digits).toFixed(digits)} ${currency}`.trimEnd());
	}
	return { windows: [...windows.values()].sort((a, b) => rank(a.id) - rank(b.id)), notes };
}

const GO_LABELS: Readonly<Record<string, string>> = {
	rolling: "Rolling window",
	weekly: "Week",
	monthly: "Month",
};

/** OpenCode Go's answer: each window's `percent` used, `resetsAt` and `status`. */
export function parseOpenCodeGo(body: unknown): Parsed {
	const root = record(body);
	const listed = record(root.usage);
	const windows: UsageWindow[] = [];
	const notes: string[] = [];
	for (const [name, raw] of Object.entries(Object.keys(listed).length > 0 ? listed : root)) {
		const entry = record(raw);
		const percent = num(entry.percent);
		if (percent === undefined) continue;
		const label = GO_LABELS[name] ?? words(name).slice(0, 60);
		windows.push({
			id: `go_${name}`.slice(0, 60),
			label,
			usedPercent: Math.max(0, percent),
			resetsAt: timeOf(entry.resetsAt ?? entry.resets_at),
			seconds: name === "weekly" ? WEEK : null,
		});
		if (typeof entry.status === "string" && entry.status !== "ok" && /^[a-z_ -]{1,30}$/i.test(entry.status)) {
			notes.push(`${label}: ${words(entry.status)}`);
		}
	}
	return { windows, notes };
}

/** What an unrecognized answer had, for the error: its top-level names only, never a value. */
export function shapeOf(body: unknown): string {
	if (typeof body !== "object" || body === null) return body === null ? "not JSON" : typeof body;
	if (Array.isArray(body)) return "a list";
	const names = Object.keys(body).filter((name) => /^[a-z0-9_]{1,40}$/i.test(name));
	return names.length === 0 ? "no fields" : `fields ${names.slice(0, 12).join(", ")}`;
}

function words(name: string): string {
	return name.replace(/[_-]+/g, " ");
}

function rank(id: string): number {
	return id === "five_hour" ? 0 : id === "seven_day" ? 1 : id === "extra_usage" ? 3 : 2;
}

/** A reset time: an ISO text, or seconds or milliseconds since 1970. */
function timeOf(value: unknown): UsageWindow["resetsAt"] {
	const number = num(value);
	const at =
		typeof value === "string"
			? Date.parse(value)
			: number === undefined
				? Number.NaN
				: number < 1e12
					? number * 1000
					: number;
	return Number.isFinite(at) && at > 0 ? (Math.round(at) as NonNullable<UsageWindow["resetsAt"]>) : null;
}

function num(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}
