// The server side: the devices, the service worker's file, and the watch that sends.
import {
	allow,
	type Context,
	constant,
	contribute,
	defineFacet,
	deny,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	reportError,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { Http, PersonsRemoved, ServerRuntime, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { MyDevices, type Subscription } from "./contract.ts";
import type { Notice } from "./news.ts";
import { notifyPlugin } from "./plugin.ts";
import { hasValidKeys, isPushService, send, type VapidKey } from "./push.ts";
import { SERVICE_WORKER } from "./service-worker.ts";
import { NotifyStore, serveStore } from "./store.ts";
import { RecentSessions, watchPerson } from "./watch.ts";

/** The push service says the browser's subscription is over. */
const GONE = new Set([404, 410]);

export default defineFacet((host) => {
	serveStore(host);
	serveSelections(host, [RecentSessions]);

	host.serve(
		MyDevices,
		(_params, principal, _admitted, self) => {
			const { person } = principal as Extract<PiRoamPrincipal, { kind: "person" }>;
			const store = self.get(NotifyStore, {});
			return {
				count: self.derive([store.owners], ([owners]) => owners.filter((owner) => owner.person === person).length),
				key: async (_args, ctx) => (await store.key({}, ctx)).publicKey,
				has: async ({ endpoint }, ctx) =>
					(await store.ofPerson({ person }, ctx)).some((device) => device.endpoint === endpoint),
				add: async (subscription, ctx) => {
					if (!isPushService(subscription.endpoint) || !hasValidKeys(subscription))
						throw invalid("args", "notify: not a push subscription of a known push service");
					return store.add({ person, subscription }, ctx);
				},
				remove: ({ endpoint }, ctx) => store.remove({ person, endpoint }, ctx),
				removeAll: async (_args, ctx) => {
					await store.forget({ persons: [person] }, ctx);
					return null;
				},
				test: async ({ endpoint }, ctx) => {
					const device = (await store.ofPerson({ person }, ctx)).find((found) => found.endpoint === endpoint);
					if (device === undefined) throw invalid("args", "notify: this device is not set up");
					const notice = { title: "Pi Roam", body: "Notifications work on this device", tag: "test" };
					return post(notice, device, await store.key({}, ctx), person, store, ctx);
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("notify: only a person has devices")),
		},
	);

	contribute(host, notifyPlugin.id("service-worker"), (self) => {
		const bytes = new TextEncoder().encode(SERVICE_WORKER);
		self.contribute(Http, {
			routes: {
				// Public, as Pi Roam's own is: it holds nothing private. An attachment: shown inline, a route's file gets a
				// `sandbox` CSP, under which a worker can't run.
				[`GET ${notifyPlugin.route("sw.js")}`]: {
					public: true,
					handler: async () => ({
						kind: "bytes",
						mime: "text/javascript; charset=utf-8",
						size: bytes.length,
						read: async (offset, length) => bytes.subarray(offset, offset + length),
						download: "sw.js",
						headers: { "Cache-Control": "no-cache" },
					}),
				},
			},
		});
	});

	contribute(host, notifyPlugin.id("watch"), (self) => {
		const store = self.get(NotifyStore, {});
		const runtime = self.registry(ServerRuntime);
		self.contribute(
			PersonsRemoved,
			async (persons, ctx) => void (await store.forget({ persons: [...persons] }, ctx)),
		);
		self.onLive(async (ctx) => {
			const watched = new Map<PersonId, () => void>();
			const follow = (owners: readonly { readonly person: PersonId }[]) => {
				const people = new Set(owners.map(({ person }) => person));
				for (const [person, stop] of watched) {
					if (people.has(person)) continue;
					stop();
					watched.delete(person);
				}
				for (const person of people) {
					if (watched.has(person)) continue;
					const { context, cancel } = withCancel(ctx);
					watched.set(person, cancel);
					const tell = async (notice: Notice, tellCtx: Context) => {
						const key = await store.key({}, ctx);
						const devices = await store.ofPerson({ person }, ctx);
						await Promise.all(devices.map((device) => post(notice, device, key, person, store, tellCtx)));
					};
					void watchPerson(runtime.value.host, person, tell, context).catch((error: unknown) => {
						if (context.abortSignal?.aborted !== true) reportError("notify: the watch ended", error, ctx);
					});
				}
			};
			const owners = await store.owners.watch(ctx);
			follow(owners.value);
			owners.start(async (call) => {
				if (call.kind !== "failed") follow(call.value);
			});
		});
	});
});

/** Sends `notice` to one device, and forgets a device whose subscription is over. */
async function post(
	notice: Omit<Notice, "workspace"> & { readonly workspace?: string },
	device: Subscription,
	key: VapidKey,
	person: PersonId,
	store: { remove(args: { person: PersonId; endpoint: string }, ctx: Context): Promise<null> },
	ctx: Context,
): Promise<number> {
	const status = await send(JSON.stringify(notice), device, key);
	if (GONE.has(status)) await store.remove({ person, endpoint: device.endpoint }, ctx);
	else if (status < 200 || status >= 300)
		// The host alone: the rest of the address lets anyone who has this Pi's key push to the device.
		reportError(`notify: ${new URL(device.endpoint).hostname} answered ${status}`, undefined, ctx);
	return status;
}
