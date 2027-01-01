import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FRESH_MS, Meter, MIN_GAP_MS } from "../meter.ts";
import { parseClaude, parseOpenCodeGo } from "../parse.ts";
import { readUsage, serviceOf, type UsageAnswer } from "../services.ts";
import { shortClock } from "../time.ts";
import { elapsedPercent, railWindows } from "../view.ts";

const BODY = {
	five_hour: { utilization: 28, resets_at: "2030-01-01T23:40:00Z" },
	seven_day: { utilization: 6.2, resets_at: "2030-01-05T16:00:00+00:00" },
	seven_day_sonnet: { utilization: 0, resets_at: null },
	seven_day_opus: null,
	something_new: { utilization: 3 },
	extra_usage: { is_enabled: false, utilization: null },
};

const ok = (body: unknown = BODY): UsageAnswer => ({ status: 200, retryAfter: null, body });

// The shapes Jack's pi `/usage` command reads, captured from the live services.
const GO = {
	usage: {
		rolling: { status: "ok", percent: 9, resetsAt: "2030-01-01T14:31:43.000Z" },
		monthly: { status: "limited", percent: 98, resetsAt: "2030-01-08T11:35:40.000Z" },
	},
};

const LIMITS = {
	five_hour: { utilization: 7, resets_at: "2030-01-01T13:00:00+00:00" },
	limits: [
		{ kind: "session", percent: 7, resets_at: "2030-01-01T13:00:00+00:00", scope: null },
		{ kind: "weekly_all", percent: 4, resets_at: "2030-01-05T05:00:00+00:00", scope: null },
		{ kind: "weekly_scoped", percent: 1, resets_at: null, scope: { model: { display_name: "Fable" } } },
	],
	spend: { used: { amount_minor: 250, currency: "USD", exponent: 2 }, enabled: true },
};

describe("parsing", () => {
	it("reads every window with a utilization, the 5-hour and weekly first", () => {
		const { windows } = parseClaude(BODY);
		assert.deepEqual(
			windows.map((w) => [w.id, w.usedPercent, w.seconds]),
			[
				["five_hour", 28, 18_000],
				["seven_day", 6.2, 604_800],
				["seven_day_sonnet", 0, 604_800],
				["something_new", 3, null],
			],
		);
		assert.equal(windows[0]!.resetsAt, Date.parse("2030-01-01T23:40:00Z"));
		assert.equal(windows[2]!.resetsAt, null);
		assert.equal(windows[3]!.label, "something new");
	});

	it("reads Anthropic's limits list, naming a scoped model, each window once, and extra usage", () => {
		const { windows, notes } = parseClaude(LIMITS);
		assert.deepEqual(
			windows.map((w) => [w.id, w.label, w.usedPercent]),
			[
				["five_hour", "5-hour window", 7],
				["seven_day", "Week, all models", 4],
				["seven_day_fable", "Week, Fable", 1],
			],
		);
		assert.deepEqual(notes, ["Extra usage spent: 2.50 USD"]);
	});

	it("reads OpenCode Go's windows and says which is limited", () => {
		const { windows, notes } = parseOpenCodeGo(GO);
		assert.deepEqual(
			windows.map((w) => [w.id, w.usedPercent]),
			[
				["go_rolling", 9],
				["go_monthly", 98],
			],
		);
		assert.deepEqual(notes, ["Month: limited"]);
	});

	it("finds none in another shape", () => {
		for (const body of [null, "x", [], {}, { error: "nope" }]) {
			assert.deepEqual(parseClaude(body).windows, []);
			assert.deepEqual(parseOpenCodeGo(body).windows, []);
		}
	});

	it("says how far through a window we are", () => {
		const [five] = parseClaude(BODY).windows;
		assert.equal(elapsedPercent(five!, five!.resetsAt! - 3_600_000), 80);
	});
});

describe("the rail's row", () => {
	it("says a reset as short as it can, with the day unless it is today", () => {
		const now = new Date(2030, 0, 4, 13, 0).getTime();
		const at = (day: number, hour: number, minute = 0, second = 0) =>
			shortClock(new Date(2030, 0, day, hour, minute, second).getTime(), now, "en-AU");
		assert.deepEqual([at(4, 16), at(4, 15, 59, 59), at(4, 16, 30), at(7, 16)], ["4pm", "4pm", "4:30pm", "Mon 4pm"]);
		assert.equal(at(11, 22, 35), "11 Jan");
		assert.equal(shortClock(new Date(2030, 0, 4, 16).getTime(), now, "de-DE"), "16:00");
	});

	it("shows Claude's 5 hours and week, else OpenCode Go's", () => {
		const login = { provider: "p", name: "n", notes: [], readAt: null, problem: null };
		const go = { ...login, service: "opencodeGo" as const, windows: parseOpenCodeGo(GO).windows };
		const claude = { ...login, service: "claude" as const, windows: parseClaude(LIMITS).windows };
		const ids = (...logins: Parameters<typeof railWindows>[0]) => railWindows(logins).map(({ id }) => id);
		assert.deepEqual(ids(go, claude), ["five_hour", "seven_day"]);
		assert.deepEqual(ids(go), ["go_rolling"]);
		assert.deepEqual(ids(), []);
	});
});

describe("Meter", () => {
	function setup() {
		let now = 1_000_000;
		let answer: UsageAnswer | Error = ok();
		let reads = 0;
		const meter = new Meter(() => now);
		const read = (force = false) =>
			meter.usage(
				{ provider: "p", name: "Claude", service: "claude" },
				async () => {
					reads++;
					if (answer instanceof Error) throw answer;
					return answer;
				},
				force,
			);
		return {
			read,
			reads: () => reads,
			pass: (ms: number) => {
				now += ms;
			},
			answer: (next: UsageAnswer | Error) => {
				answer = next;
			},
		};
	}

	it("caches, and a person's Refresh asks again after a moment only", async () => {
		const m = setup();
		await Promise.all([m.read(), m.read()]);
		await m.read(true);
		assert.equal(m.reads(), 1);
		m.pass(MIN_GAP_MS);
		await m.read();
		assert.equal(m.reads(), 1);
		await m.read(true);
		assert.equal(m.reads(), 2);
		m.pass(FRESH_MS);
		await m.read();
		assert.equal(m.reads(), 3);
	});

	it("keeps the last good windows through a 401, showing only the status and error type", async () => {
		const m = setup();
		const good = await m.read();
		m.answer({ status: 401, retryAfter: null, body: { error: { type: "authentication_error", message: "SECRET" } } });
		m.pass(FRESH_MS);
		const bad = await m.read();
		assert.deepEqual(bad.windows, good.windows);
		assert.equal(bad.readAt, good.readAt);
		assert.equal(bad.problem?.kind, "unauthorized");
		assert.match(bad.problem!.detail, /401 authentication_error/);
		assert.doesNotMatch(JSON.stringify(bad), /SECRET/);
	});

	it("waits as long as a 429 says, even on Refresh", async () => {
		const m = setup();
		m.answer({ status: 429, retryAfter: "600", body: null });
		const limited = await m.read();
		assert.equal(limited.problem?.kind, "rateLimited");
		assert.equal(limited.readAt, null);
		m.pass(599_000);
		await m.read(true);
		assert.equal(m.reads(), 1);
		m.pass(1_000);
		m.answer(ok());
		assert.equal((await m.read(true)).problem, null);
	});

	it("names the fields of an answer it does not know, and nothing of a thrown error", async () => {
		const m = setup();
		m.answer(ok({ limits: "SECRET" }));
		const odd = await m.read();
		assert.equal(odd.problem?.kind, "unexpected");
		assert.match(odd.problem!.detail, /fields limits/);
		m.answer(new Error("Headers.append: Bearer SECRET is invalid"));
		m.pass(FRESH_MS);
		assert.doesNotMatch(JSON.stringify(await m.read()), /SECRET/);
	});
});

describe("readUsage", () => {
	it("sends each secret to its own service only, refusing redirects, and keeps it out of errors", async () => {
		for (const [service, host] of [
			["claude", "api.anthropic.com"],
			["opencodeGo", "opencode.ai"],
		] as const) {
			const answer = await readUsage(service, "TOKEN", async (url, init) => {
				assert.equal(new URL(String(url)).host, host);
				assert.equal(init?.redirect, "error");
				assert.equal(new Headers(init?.headers).get("authorization"), "Bearer TOKEN");
				return new Response(JSON.stringify(BODY));
			});
			assert.equal(answer.status, 200);
		}
		await assert.rejects(
			readUsage("claude", "TOKEN", async () => {
				throw new TypeError("bad header Bearer TOKEN");
			}),
			(error: Error) => !error.message.includes("TOKEN"),
		);
	});

	it("reads subscriptions only: a Claude sign-in, an OpenCode Go key", () => {
		assert.equal(serviceOf("anthropic", "oauth"), "claude");
		assert.equal(serviceOf("opencode-go", "api_key"), "opencodeGo");
		assert.equal(serviceOf("anthropic", "api_key"), undefined);
		assert.equal(serviceOf("opencode", "api_key"), undefined);
	});
});
