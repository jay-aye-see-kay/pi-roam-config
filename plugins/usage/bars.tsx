// Limit windows as bars, one line each: its name, how much is used with a line at how far through the window now is, and
// when it starts over. The rail's row shows two; the popover (`detailed`) every one, its percentage too.
import { Meter } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { Fragment } from "react";
import styles from "./bars.module.css";
import type { UsageWindow } from "./contract.ts";
import { messages } from "./messages.ts";
import { clock, shortClock, span } from "./time.ts";
import { elapsedPercent, hasReset, semanticOf } from "./view.ts";

const SHORT = { five_hour: "fiveHours", seven_day: "week", go_rolling: "rolling", go_weekly: "week" } as const;

function useNameOf(): (window: UsageWindow) => string {
	const { t } = useMessages(messages);
	return ({ id, label }) => {
		const short = SHORT[id as keyof typeof SHORT];
		return short === undefined ? label : t(short);
	};
}

/** The cells of `windows`, for a grid of three columns (`styles.bars`), or of four when `detailed`. */
export function Bars({
	windows,
	now,
	detailed = false,
}: {
	readonly windows: readonly UsageWindow[];
	readonly now: number;
	readonly detailed?: boolean;
}) {
	const { t } = useMessages(messages);
	const nameOf = useNameOf();
	return windows.map((window) => {
		const { id, resetsAt, usedPercent } = window;
		const over = hasReset(window, now);
		const elapsed = over ? null : elapsedPercent(window, now);
		const resets =
			resetsAt === null ? undefined : over ? t("resetSince") : t("resets", clock(resetsAt), span(resetsAt - now));
		return (
			<Fragment key={id}>
				<span className={styles.name}>{nameOf(window)}</span>
				<span className={styles.bar} title={elapsed === null ? undefined : t("elapsed", elapsed)}>
					<Meter.Root
						aria-label={nameOf(window)}
						semantic={semanticOf(usedPercent)}
						value={over ? 0 : Math.min(100, usedPercent)}
					>
						<Meter.Track>
							<Meter.Indicator />
						</Meter.Track>
					</Meter.Root>
					{elapsed === null ? null : (
						<span className={styles.now} data-usage-now="" style={{ insetInlineStart: `${elapsed}%` }} />
					)}
				</span>
				{detailed ? <span className={styles.used}>{over ? "–" : `${Math.round(usedPercent)}%`}</span> : null}
				<span className={styles.resets} title={detailed ? resets : undefined}>
					{over || resetsAt === null ? "–" : shortClock(resetsAt, now)}
				</span>
			</Fragment>
		);
	});
}

/** The same in words, for the row's name and tip. */
export function useBarsText(windows: readonly UsageWindow[], now: number): string {
	const { t } = useMessages(messages);
	const nameOf = useNameOf();
	return windows
		.map((window) => {
			const used = `${nameOf(window)}: ${t("used", Math.round(window.usedPercent))}`;
			const elapsed = elapsedPercent(window, now);
			return elapsed === null || hasReset(window, now) ? used : `${used}, ${t("elapsed", elapsed)}`;
		})
		.join("\n");
}
