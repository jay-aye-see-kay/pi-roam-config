// What the page reads: each subscription login's windows (Claude, OpenCode Go), as its service last
// reported them.
import {
	arr,
	bool,
	EpochMs,
	method,
	nul,
	num,
	obj,
	oneOf,
	Server,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { usagePlugin } from "./plugin.ts";

/** One of Anthropic's limit windows: the 5-hour one, the weekly one, a model's own. */
export const UsageWindow = obj({
	id: str(),
	label: str(),
	usedPercent: num(),
	resetsAt: union([EpochMs, nul()]),
	/** The window's length in seconds (`null`: not known). */
	seconds: union([num(), nul()]),
});
export type UsageWindow = Static<typeof UsageWindow>;

/** Why the last read failed. The last good windows stay beside it. */
export const UsageProblem = obj({
	kind: oneOf("signInAgain", "unauthorized", "forbidden", "rateLimited", "unreachable", "unexpected", "login"),
	/** Plain words, never anything the service or the login sent beyond a status and an error type. */
	detail: str(),
	at: EpochMs,
	/** Not tried again before this (`null`: any time). */
	retryAt: union([EpochMs, nul()]),
});
export type UsageProblem = Static<typeof UsageProblem>;

/** One subscription login's usage. */
export const LoginUsage = obj({
	provider: str(),
	name: str(),
	service: oneOf("claude", "opencodeGo"),
	windows: arr(UsageWindow),
	/** Lines beside the windows: extra usage spent, a window the service marks as limited. */
	notes: arr(str()),
	/** When `windows` were read (`null`: never yet). */
	readAt: union([EpochMs, nul()]),
	problem: union([UsageProblem, nul()]),
});
export type LoginUsage = Static<typeof LoginUsage>;

export const UsageReport = obj({
	logins: arr(LoginUsage),
	/** Looking up the logins failed: `logins` are the ones shown before. */
	failed: bool(),
});
export type UsageReport = Static<typeof UsageReport>;

/** The meter, for owners only. `refresh` asks the service again unless it was asked a moment ago or said to wait. */
export const UsageMeter = usagePlugin.remote("meter", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { report: union([UsageReport, nul()]) },
	methods: { refresh: method(obj({}), UsageReport) },
});
