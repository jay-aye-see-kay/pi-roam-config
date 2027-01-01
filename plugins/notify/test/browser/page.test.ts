// roam-test: service worker (the plugin's own worker takes the pushes)
// In a real browser: the switch in Your settings, the worker under Pi Roam's content policy, a push shown by it, and a
// pressed notification's session opened. The push service is a stand-in: a test browser has none.
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { type OpenedPage, openPage, owner } from "@earendil-works/pi-roam/v1/testing";
import { OPEN_MESSAGE } from "../../service-worker.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SECTION = "/?modal=pi.chrome.me/notifications";
const REGISTRATION = `navigator.serviceWorker.getRegistration("/x/local.notify/")`;

/** Takes the place of the browser's push service: the keys are a real browser's shape. */
const STAND_IN = `(() => {
	let made = null;
	const point = btoa(String.fromCharCode(4, ...new Array(64).fill(7))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
	PushManager.prototype.getSubscription = async () => made;
	PushManager.prototype.subscribe = async () => (made = {
		endpoint: "https://fcm.googleapis.com/fcm/send/page",
		toJSON: () => ({ endpoint: made.endpoint, keys: { p256dh: point, auth: "BTBZMqHH6r4Tts7J_aSIgg" } }),
		unsubscribe: async () => { made = null; return true; },
	});
})()`;

let p: OpenedPage;
afterEach(() => p?.close(context));

it("turns on, shows a push, opens its session, and turns off", async () => {
	p = await openPage({ plugins: [ROOT], as: owner, viewport: { width: 1200, height: 800, phone: false } }, context);
	const { browser, origin } = p;
	const { targetInfo } = (await browser.call("Target.getTargetInfo")) as { targetInfo: { browserContextId: string } };
	await browser.callBrowser("Browser.grantPermissions", {
		origin,
		permissions: ["notifications"],
		browserContextId: targetInfo.browserContextId,
	});
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: STAND_IN });
	await p.open(SECTION);
	await browser.wait(`document.querySelector("[data-notify-section]") !== null`);
	await browser.settled("[data-notify-switch]");
	if (process.env.SHOT) await browser.screenshot(`${process.env.SHOT}-off.png`);
	await browser.click("[data-notify-switch]");
	await browser.wait(`document.querySelector("[data-notify-test]") !== null`);
	if (process.env.SHOT) await browser.screenshot(`${process.env.SHOT}-on.png`);

	await browser.wait(`${REGISTRATION}.then((found) => found?.active?.state === "activated")`);
	await browser.call("ServiceWorker.enable");
	const data = JSON.stringify({ title: "Errands", body: "Pi has answered", tag: "t", workspace: "x" });
	// The page can't tell its registrations' ids, which count up: Pi Roam's own worker takes no push.
	for (let id = 0; id < 10; id++)
		await browser
			.call("ServiceWorker.deliverPushMessage", { origin, registrationId: String(id), data })
			.catch(() => {});
	await browser.wait(
		`${REGISTRATION}.then((found) => found.getNotifications()).then((all) => all.some(({ title, body }) => title === "Errands" && body === "Pi has answered"))`,
	);

	await browser.click("[data-notify-switch]");
	await browser.wait(`document.querySelector("[data-notify-test]") === null`);

	const pi = await p.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	await browser.wait(
		`(navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "${OPEN_MESSAGE}", workspace: "${pi}" } })), true)`,
	);
	await browser.wait(`location.pathname.includes("${pi}")`);
});
