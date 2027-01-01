// The texts people read.
import { usagePlugin } from "./plugin.ts";

export const messages = usagePlugin.messages({
	en: {
		title: "Subscription usage",
		fiveHours: "5h",
		week: "Week",
		rolling: "Rolling",
		none: "Usage —",
		staleShort: "Not up to date",
		used: (percent: number) => `${percent}% used`,
		resets: (at: string, wait: string) => `Resets ${at}, in ${wait}`,
		resetSince: "Started over since it was read. Refresh.",
		elapsed: (percent: number) => `${percent}% of the window has passed`,
		readAgo: (age: string) => `Read ${age} ago`,
		refresh: "Refresh",
		loading: "Reading…",
		noLogin:
			"No subscription to show. In Settings, choose + New → Model provider, then Anthropic (sign in with the subscription) or OpenCode Go.",
		retryAt: (at: string) => `Trying again after ${at}.`,
		staleNote: "The figures above are the last good ones.",
		failed: "Could not read the meter.",
		lookupFailed: "Could not look up the logins. Try Refresh.",
	},
	de: {
		title: "Abo-Verbrauch",
		fiveHours: "5 Std.",
		week: "Woche",
		rolling: "Laufend",
		none: "Verbrauch —",
		staleShort: "Nicht aktuell",
		used: (percent: number) => `${percent}% verbraucht`,
		resets: (at: string, wait: string) => `Neu ab ${at}, in ${wait}`,
		resetSince: "Seit dem Lesen neu begonnen. Aktualisieren.",
		elapsed: (percent: number) => `${percent}% des Zeitraums sind vorbei`,
		readAgo: (age: string) => `Vor ${age} gelesen`,
		refresh: "Aktualisieren",
		loading: "Wird gelesen…",
		noLogin:
			"Kein Abo zu zeigen. In den Einstellungen: + Neu → Modellanbieter, dann Anthropic (mit dem Abo anmelden) oder OpenCode Go.",
		retryAt: (at: string) => `Neuer Versuch nach ${at}.`,
		staleNote: "Die Zahlen oben sind die letzten guten.",
		failed: "Der Verbrauch konnte nicht gelesen werden.",
		lookupFailed: "Die Anmeldungen konnten nicht nachgesehen werden. Aktualisieren.",
	},
});
