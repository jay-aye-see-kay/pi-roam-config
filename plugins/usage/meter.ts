// The cache between the services and whoever reads: one entry per login, the last good windows kept through failures.
// A login is asked at most every FRESH_MS on its own, MIN_GAP_MS on a person's Refresh, and not before the time a
// rate limit named. Nothing is stored: a reload starts empty.

import type { LoginUsage, UsageProblem, UsageWindow } from "./contract.ts";
import { parseClaude, parseOpenCodeGo, shapeOf } from "./parse.ts";
import { SERVICES, type Service, type UsageAnswer } from "./services.ts";

export const FRESH_MS = 3 * 60_000;
export const MIN_GAP_MS = 15_000;
const LIMITED_MS = 5 * 60_000;
const LIMITED_MAX_MS = 60 * 60_000;

/** A read that failed, in words safe to show. */
export class Failure extends Error {
	readonly kind: UsageProblem["kind"];
	constructor(kind: UsageProblem["kind"], detail: string) {
		super(detail);
		this.kind = kind;
	}
}

type Time = NonNullable<LoginUsage["readAt"]>;

type Entry = {
	windows: UsageWindow[];
	notes: string[];
	readAt: Time | null;
	triedAt: number;
	problem: UsageProblem | null;
	running: Promise<void> | undefined;
};

export class Meter {
	readonly #entries = new Map<string, Entry>();
	readonly #now: () => number;

	constructor(now: () => number = Date.now) {
		this.#now = now;
	}

	/** Login `provider`'s usage, asking `read` first when due (`force`: a person's Refresh). */
	async usage(
		{ provider, name, service }: { readonly provider: string; readonly name: string; readonly service: Service },
		read: () => Promise<UsageAnswer>,
		force = false,
	): Promise<LoginUsage> {
		let entry = this.#entries.get(provider);
		if (entry === undefined) {
			entry = {
				windows: [],
				notes: [],
				readAt: null,
				triedAt: Number.NEGATIVE_INFINITY,
				problem: null,
				running: undefined,
			};
			this.#entries.set(provider, entry);
		}
		if (entry.running === undefined && this.#due(entry, force)) {
			const current = entry;
			current.running = this.#read(current, service, read).finally(() => {
				current.running = undefined;
			});
		}
		await entry.running;
		const { windows, notes, readAt, problem } = entry;
		return { provider, name, service, windows, notes, readAt, problem };
	}

	#due(entry: Entry, force: boolean): boolean {
		const now = this.#now();
		const retryAt = entry.problem?.retryAt;
		if (retryAt !== undefined && retryAt !== null && now < retryAt) return false;
		return now - entry.triedAt >= (force ? MIN_GAP_MS : FRESH_MS);
	}

	async #read(entry: Entry, service: Service, read: () => Promise<UsageAnswer>): Promise<void> {
		const { name } = SERVICES[service];
		entry.triedAt = this.#now();
		try {
			const answer = await read();
			const failed = this.#refused(name, answer);
			if (failed !== undefined) {
				entry.problem = failed;
				return;
			}
			const parse = service === "claude" ? parseClaude : parseOpenCodeGo;
			const { windows, notes } = parse(answer.body);
			if (windows.length === 0) {
				throw new Failure(
					"unexpected",
					`${name}'s answer had no usage windows this version knows (${shapeOf(answer.body)}).`,
				);
			}
			entry.windows = windows;
			entry.notes = notes;
			entry.readAt = this.#now() as Time;
			entry.problem = null;
		} catch (error) {
			// Only a Failure's words are shown: any other error's text may hold what a login or request carried.
			const failure = error instanceof Failure ? error : new Failure("unreachable", "The read failed.");
			entry.problem = { kind: failure.kind, detail: failure.message, at: this.#now() as Time, retryAt: null };
		}
	}

	#refused(name: string, { status, retryAfter, body }: UsageAnswer): UsageProblem | undefined {
		if (status >= 200 && status < 300) return undefined;
		const at = this.#now() as Time;
		const type = errorType(body);
		const said = `(${status}${type === undefined ? "" : ` ${type}`})`;
		if (status === 429) {
			const seconds = Number(retryAfter);
			const wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : LIMITED_MS;
			const retryAt = (at + Math.min(LIMITED_MAX_MS, Math.max(LIMITED_MS, wait))) as Time;
			return { kind: "rateLimited", detail: `${name} asked us to wait ${said}.`, at, retryAt };
		}
		if (status === 401) {
			return { kind: "unauthorized", detail: `${name} did not accept the login ${said}.`, at, retryAt: null };
		}
		if (status === 403) {
			return { kind: "forbidden", detail: `This login may not read usage ${said}.`, at, retryAt: null };
		}
		return { kind: "unexpected", detail: `${name} answered with an error ${said}.`, at, retryAt: null };
	}
}

/** The service's error type (`authentication_error`): the only part of an error answer that is shown. */
function errorType(body: unknown): string | undefined {
	const error = (body as { error?: { type?: unknown } } | null)?.error;
	return typeof error?.type === "string" && /^[a-z_]{1,40}$/.test(error.type) ? error.type : undefined;
}
