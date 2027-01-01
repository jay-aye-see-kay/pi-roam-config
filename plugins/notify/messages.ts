// The texts people read on the page.
import { notifyPlugin } from "./plugin.ts";

export const messages = notifyPlugin.messages({
	en: {
		title: "Notifications",
		here: "Notify me on this device",
		hereNote: "When a session answers, fails or asks you something while you aren't looking at it.",
		test: "Send a test",
		sent: "Sent. It should show up in a moment.",
		refused: (status: number) =>
			status === 0 ? "The push service could not be reached." : `The push service refused it (${status}).`,
		allOff: (count: number) => `Turn off on all my devices (${count})`,
		blocked: "Notifications are blocked for this site. Allow them in the browser's or the system's settings.",
		unsupported:
			"This browser can't show notifications here. On an iPhone or iPad, add Pi Roam to the home screen and open it from there.",
		failed: "Couldn't set up notifications.",
	},
});
