// This browser's side of push: its worker, its permission and its subscription.
import type { Subscription } from "./contract.ts";

const ROOT = "/x/local.notify/";

/** Whether this browser can take notifications here. An iPhone or iPad offers them only to a home screen app. */
export function supported(): boolean {
	return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

const bytesOf = (text: string) =>
	Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));

async function existing(): Promise<PushSubscription | null> {
	if (!supported()) return null;
	const registration = await navigator.serviceWorker.getRegistration(ROOT);
	// Without the plugin's own worker, the page's answers: another scope, no device of ours.
	if (registration === undefined || new URL(registration.scope).pathname !== ROOT) return null;
	return registration.pushManager.getSubscription();
}

/** This device's push address, if it has one. */
export async function currentEndpoint(): Promise<string | undefined> {
	return (await existing())?.endpoint;
}

/** Asks for the permission. Called first thing in a press: Safari shows the question only then. */
export async function allowed(): Promise<boolean> {
	return (await Notification.requestPermission()) === "granted";
}

/** Subscribes this browser with the server's public `key`. */
export async function subscribe(key: string): Promise<Subscription> {
	const registration = await navigator.serviceWorker.register(`${ROOT}sw.js`, { scope: ROOT });
	await activated(registration);
	// One made for another key can't be used with this one.
	await (await registration.pushManager.getSubscription())?.unsubscribe();
	const made = await registration.pushManager.subscribe({
		userVisibleOnly: true,
		applicationServerKey: bytesOf(key),
	});
	const { endpoint, keys } = made.toJSON();
	return { endpoint: endpoint!, p256dh: keys!.p256dh!, auth: keys!.auth! };
}

export async function unsubscribe(): Promise<void> {
	await (await existing())?.unsubscribe();
}

/** `navigator.serviceWorker.ready` never settles for a worker no page is under. */
function activated(registration: ServiceWorkerRegistration): Promise<void> {
	const worker = registration.installing ?? registration.waiting;
	if (registration.active !== null || worker === null) return Promise.resolve();
	return new Promise((resolve, reject) => {
		worker.addEventListener("statechange", () => {
			if (worker.state === "activated") resolve();
			else if (worker.state === "redundant") reject(new Error("The notification worker could not start."));
		});
	});
}
