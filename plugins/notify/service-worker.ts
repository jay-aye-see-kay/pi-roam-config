// The plugin's own service worker, beside Pi Roam's: registered for the plugin's own addresses, so it takes over no
// page and caches nothing. It only shows a push and opens its session when pressed.

/** The message a pressed notification sends to an open page. */
export const OPEN_MESSAGE = "local.notify.open";

export const SERVICE_WORKER = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
	let notice = {};
	try {
		notice = event.data.json();
	} catch {
		// Shown all the same: a browser takes the permission away from a push that shows nothing.
	}
	event.waitUntil(
		self.registration.showNotification(notice.title || "Pi Roam", {
			body: notice.body || "",
			tag: notice.tag,
			renotify: notice.tag !== undefined,
			icon: "/icons/icon-192.png",
			data: { workspace: notice.workspace },
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const workspace = event.notification.data && event.notification.data.workspace;
	event.waitUntil(
		(async () => {
			const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
			const page = pages.find((client) => client.focused) || pages[0];
			if (page) {
				if (workspace) page.postMessage({ type: ${JSON.stringify(OPEN_MESSAGE)}, workspace });
				await page.focus();
				return;
			}
			await self.clients.openWindow(workspace ? "/at/w/" + encodeURIComponent(workspace) : "/");
		})(),
	);
});
`;
