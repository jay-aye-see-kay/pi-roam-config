// What is worth a notification, decided from one person's sessions and waiting requests. Plain data and times, no I/O.
// An answer waits GRACE_MS and is told only if the person has not seen it by then: the transcript writes their read
// mark as soon as the answer is on a visible screen, so nothing comes for a session they are looking at.

export const GRACE_MS = 8_000;

/** A session as its row shows it to the person. */
export type SessionRow = {
	readonly id: string;
	readonly name: string;
	readonly attention: string;
	/** When its newest final answer was written. */
	readonly answeredAt: number;
	/** The newest answer the person has seen. */
	readonly readAt: number;
};

/** A request waiting for the person. */
export type RequestRow = {
	readonly id: string;
	readonly place: string;
	readonly raisedAt: number;
	/** The workspace a press opens. */
	readonly workspace: string;
};

/** One notification. A later one with the same `tag` replaces it on the device. */
export type Notice = {
	readonly title: string;
	readonly body: string;
	readonly workspace: string;
	readonly tag: string;
};

export class News {
	/** Nothing from before this is news: not what was unread already when the watch began. */
	readonly #since: number;
	#sessions = new Map<string, SessionRow>();
	#requests = new Map<string, RequestRow>();
	/** The newest answer of each session already told, or waiting to be. */
	readonly #answers = new Map<string, number>();
	readonly #asked = new Set<string>();
	/** What waits out its grace: when it is due, and how it reads then (`undefined`: not news any more). */
	readonly #waiting = new Map<string, { due: number; read: () => Notice | "later" | undefined }>();

	constructor(since: number) {
		this.#since = since;
	}

	sessions(rows: readonly SessionRow[], now: number): void {
		const before = this.#sessions;
		this.#sessions = new Map([...before, ...rows.map((row) => [row.id, row] as const)]);
		for (const row of rows) {
			if (row.answeredAt > (this.#answers.get(row.id) ?? this.#since)) {
				this.#answers.set(row.id, row.answeredAt);
				this.#wait(`answer:${row.id}`, now, () => this.#answer(row.id));
			}
			const was = before.get(row.id);
			if (row.attention === "failed" && was !== undefined && was.attention !== "failed")
				this.#wait(`failure:${row.id}`, now, () => this.#failure(row.id));
		}
	}

	/** The requests waiting now, whole. */
	requests(rows: readonly RequestRow[], now: number): void {
		this.#requests = new Map(rows.map((row) => [row.id, row]));
		for (const row of rows) {
			if (row.raisedAt <= this.#since || this.#asked.has(row.id)) continue;
			this.#asked.add(row.id);
			this.#wait(`request:${row.id}`, now, () => this.#request(row.id));
		}
	}

	/** The notifications due at `now`, each once. */
	due(now: number): Notice[] {
		const notices: Notice[] = [];
		for (const [key, { due, read }] of this.#waiting) {
			if (now < due) continue;
			const notice = read();
			if (notice === "later") continue;
			this.#waiting.delete(key);
			if (notice !== undefined) notices.push(notice);
		}
		return notices;
	}

	#wait(key: string, now: number, read: () => Notice | "later" | undefined): void {
		this.#waiting.set(key, { due: now + GRACE_MS, read });
	}

	#answer(id: string): Notice | "later" | undefined {
		const row = this.#sessions.get(id);
		if (row === undefined || row.readAt >= row.answeredAt) return undefined;
		// At work again (a queued message, a subagent's report): told once it rests.
		if (row.attention === "working") return "later";
		// The failure tells it.
		if (row.attention === "failed") return undefined;
		return { title: row.name, body: "Pi has answered", workspace: id, tag: `session:${id}` };
	}

	#failure(id: string): Notice | undefined {
		const row = this.#sessions.get(id);
		if (row?.attention !== "failed") return undefined;
		return { title: row.name, body: "Pi ran into an error", workspace: id, tag: `session:${id}` };
	}

	#request(id: string): Notice | undefined {
		const row = this.#requests.get(id);
		if (row === undefined) return undefined;
		return { title: row.place, body: "Waiting for your answer", workspace: row.workspace, tag: `request:${id}` };
	}
}
