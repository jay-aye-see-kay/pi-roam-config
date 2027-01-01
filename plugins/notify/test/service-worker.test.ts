// The service worker's script, run with a stand-in for the browser around it: what it shows, and what a press opens.
import assert from "node:assert/strict";
import { it } from "node:test";
import { runInNewContext } from "node:vm";
import { OPEN_MESSAGE, SERVICE_WORKER } from "../service-worker.ts";

type Page = { focused: boolean; got: unknown[]; postMessage(message: unknown): void; focus(): Promise<void> };
type Handler = (event: object) => void;

const page = (focused: boolean): Page => {
	const got: unknown[] = [];
	return { focused, got, postMessage: (message) => void got.push(message), focus: async () => void got.push("focus") };
};

function worker(pages: Page[]) {
	const handlers = new Map<string, Handler>();
	const shown: [string, Record<string, unknown>][] = [];
	const opened: string[] = [];
	const self = {
		addEventListener: (name: string, handler: Handler) => handlers.set(name, handler),
		registration: {
			showNotification: async (title: string, options: Record<string, unknown>) => void shown.push([title, options]),
		},
		clients: { matchAll: async () => pages, openWindow: async (url: string) => void opened.push(url) },
	};
	runInNewContext(SERVICE_WORKER, { self, encodeURIComponent });
	const fire = async (name: string, event: object) => {
		const waits: Promise<unknown>[] = [];
		handlers.get(name)!({ ...event, waitUntil: (wait: Promise<unknown>) => waits.push(wait) });
		await Promise.all(waits);
	};
	return { shown, opened, fire };
}

const press = { notification: { close: () => {}, data: { workspace: "s1" } } };

it("shows what a push says, and something for one it can't read", async () => {
	const { shown, fire } = worker([]);
	const notice = { title: "Errands", body: "Pi has answered", tag: "session:s1", workspace: "s1" };
	await fire("push", { data: { json: () => notice } });
	await fire("push", { data: null });
	assert.deepEqual(
		shown.map(([title, { body }]) => [title, body]),
		[
			["Errands", "Pi has answered"],
			["Pi Roam", ""],
		],
	);
});

it("opens the session in the page in front, or in a new one without any", async () => {
	const [behind, front] = [page(false), page(true)];
	await worker([behind, front]).fire("notificationclick", press);
	assert.equal(JSON.stringify(front.got), JSON.stringify([{ type: OPEN_MESSAGE, workspace: "s1" }, "focus"]));
	assert.deepEqual(behind.got, []);
	const none = worker([]);
	await none.fire("notificationclick", press);
	assert.deepEqual(none.opened, ["/at/w/s1"]);
});
