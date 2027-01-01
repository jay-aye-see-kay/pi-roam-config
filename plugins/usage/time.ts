// Times as people read them.
import { useEffect, useState } from "react";

/** The time now, renewed every half minute. */
export function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayAndTime = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

/** A moment in the reader's own time zone and format, its day unless it is today. */
export function clock(at: number): string {
	const today = new Date(at).toDateString() === new Date().toDateString();
	return (today ? time : dayAndTime).format(at);
}

/** A moment as short as it can be said: `4pm`, `4:30pm`, `Mon 4pm`, `8 Jan` from six days on (a
 * weekday could be either); `16:00` where the day has 24 hours. */
export function shortClock(at: number, now: number, locale?: string): string {
	// Services say 3:59:59 for 4:00.
	const moment = new Date(Math.round(at / 60_000) * 60_000);
	const today = moment.toDateString() === new Date(now).toDateString();
	if (at - now >= 6 * 24 * 3_600_000)
		return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(moment);
	const half = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 === true;
	const text = new Intl.DateTimeFormat(locale, {
		hour: "numeric",
		...(half && moment.getMinutes() === 0 ? {} : { minute: "2-digit" }),
	}).format(moment);
	const short = half
		? text.replace(/\s?([ap])\.?\s?m\.?$/i, (_all, letter: string) => `${letter.toLowerCase()}m`)
		: text;
	return today ? short : `${new Intl.DateTimeFormat(locale, { weekday: "short" }).format(moment)} ${short}`;
}

/** A length of time, roughly: `3 d 2 h`, `2 h 5 min`, `4 min`. */
export function span(ms: number): string {
	const minutes = Math.max(0, Math.round(ms / 60_000));
	const hours = Math.floor(minutes / 60);
	if (hours >= 48) return `${Math.floor(hours / 24)} d ${hours % 24} h`;
	if (hours > 0) return `${hours} h ${minutes % 60} min`;
	return `${minutes} min`;
}
