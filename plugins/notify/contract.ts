// What the page asks of the server: this person's devices that get notifications.
import { bool, int, method, nul, obj, Server, type Static, str } from "@earendil-works/pi-roam/v1";
import { notifyPlugin } from "./plugin.ts";

/** A browser's push subscription: its address at the browser's push service, and the keys a message is encrypted for. */
export const Subscription = obj({
	endpoint: str({ min: 1, max: 2048 }),
	p256dh: str({ min: 1, max: 200 }),
	auth: str({ min: 1, max: 100 }),
});
export type Subscription = Static<typeof Subscription>;

const Endpoint = obj({ endpoint: str({ min: 1, max: 2048 }) });

/** The caller's own devices: a person never names another. */
export const MyDevices = notifyPlugin.remote("devices", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { count: int() },
	methods: {
		/** The public key a browser subscribes with. */
		key: method(obj({}), str()),
		has: method(Endpoint, bool()),
		add: method(Subscription, nul()),
		remove: method(Endpoint, nul()),
		removeAll: method(obj({}), nul()),
		/** Sends a test to one device; answers what the push service said (`0`: not reached). */
		test: method(Endpoint, int()),
	},
});
