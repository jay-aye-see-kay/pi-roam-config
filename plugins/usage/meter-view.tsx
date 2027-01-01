// The meter: the rail's row, opening to every window and Refresh (the lines: `bars.tsx`). A popover on a desktop, a sheet on a phone. Owners only: anyone else sees nothing.
import { Button } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	Popover,
	SheetFrame,
	useAction,
	useHeld,
	useMessages,
	useNarrowViewport,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import bars from "./bars.module.css";
import { Bars, useBarsText } from "./bars.tsx";
import { type LoginUsage, UsageMeter, type UsageReport } from "./contract.ts";
import { messages } from "./messages.ts";
import { clock, span, useNow } from "./time.ts";
import styles from "./usage.module.css";
import { railWindows } from "./view.ts";

const READ = ["report"] as const;

/** Whether the tab is in front: a hidden one holds nothing, so it polls nothing. */
function useVisible(): boolean {
	const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
	useEffect(() => {
		const changed = () => setVisible(document.visibilityState !== "hidden");
		document.addEventListener("visibilitychange", changed);
		return () => document.removeEventListener("visibilitychange", changed);
	}, []);
	return visible;
}

export function RailMeter() {
	const hold = useHeld(UsageMeter, useVisible() ? {} : undefined, READ);
	const action = useAction();
	// The last answer stays on screen while the hold is away (a hidden tab).
	const [last, setLast] = useState<UsageReport | null>(null);
	const current = hold.kind === "ready" ? hold.held.data.report : undefined;
	useEffect(() => {
		if (current) setLast(current);
	}, [current]);
	// Not an owner: no meter.
	if (hold.kind === "unavailable") return null;
	const report = current ?? last;
	const refresh = hold.kind === "ready" ? hold.held.plain.refresh : undefined;
	return (
		<UsageRow
			error={action.error}
			failed={hold.kind === "failed" ? hold.error : undefined}
			onRefresh={refresh && (() => void action.run((ctx) => refresh({}, ctx)))}
			pending={action.pending}
			report={report}
		/>
	);
}

type PanelProps = {
	readonly report: UsageReport | null;
	readonly failed: string | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly onRefresh: (() => void) | undefined;
};

function UsageRow(props: PanelProps) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const now = useNow();
	const sheet = useSheet();
	const popup = useRef<HTMLDivElement>(null);
	const logins = props.report?.logins ?? [];
	const windows = railWindows(logins);
	const stale = props.failed !== undefined || logins.some((login) => login.problem !== null);
	const words = useBarsText(windows, now);
	const label = `${t("title")}\n${words}`;
	const content = (
		<>
			{windows.length > 0 ? (
				<span aria-hidden="true" className={bars.bars}>
					<Bars now={now} windows={windows} />
				</span>
			) : (
				<span>{t("none")}</span>
			)}
			{stale ? <span> ⚠ {t("staleShort")}</span> : null}
		</>
	);
	if (narrow) {
		return (
			<>
				<button
					aria-label={label}
					className={bars.row}
					data-usage-button=""
					onClick={() => sheet.open("usage")}
					type="button"
				>
					{content}
				</button>
				{sheet.isOpen("usage") ? (
					<SheetFrame onClose={sheet.close} title={t("title")}>
						<Panel {...props} />
					</SheetFrame>
				) : null}
			</>
		);
	}
	return (
		<Popover.Root>
			<Popover.Trigger
				render={<button aria-label={label} className={bars.row} data-usage-button="" title={label} type="button" />}
			>
				{content}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="bottom" sideOffset={4}>
					{/* Focus on the popup, not Refresh at its foot: it opens at the top. */}
					<Popover.Popup aria-label={t("title")} initialFocus={popup}>
						<div className={styles.popup} ref={popup} tabIndex={-1}>
							<Panel {...props} />
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** Every window, a line each. */
function Panel({ report, failed, pending, error, onRefresh }: PanelProps) {
	const { t } = useMessages(messages);
	const now = useNow();
	// Claude first, as in the rail.
	const logins = (report?.logins ?? []).toSorted((a, b) => a.service.localeCompare(b.service));
	const read = logins.flatMap(({ readAt }) => (readAt === null ? [] : [readAt]));
	return (
		<div className={styles.panel} data-usage-panel="">
			{failed !== undefined ? <ErrorLine text={`${t("failed")} ${failed}`} /> : null}
			{report === null && failed === undefined ? <span>{t("loading")}</span> : null}
			{report?.failed ? <ErrorLine text={t("lookupFailed")} /> : null}
			{report !== null && !report.failed && logins.length === 0 ? <span>{t("noLogin")}</span> : null}
			{logins.length === 0 ? null : (
				<div className={`${bars.bars} ${bars.detailed}`}>
					{logins.map((login) => (
						<Login key={login.provider} login={login} now={now} />
					))}
				</div>
			)}
			<ErrorLine text={error} />
			<div className={styles.foot}>
				<span>{read.length === 0 ? null : t("readAgo", span(now - Math.min(...read)))}</span>
				<Button
					data-usage-refresh=""
					density="compact"
					disabled={onRefresh === undefined}
					hierarchy="tertiary"
					onClick={onRefresh}
					pending={pending}
				>
					{t("refresh")}
				</Button>
			</div>
		</div>
	);
}

/** One login's lines in the popover's grid. */
function Login({ login, now }: { readonly login: LoginUsage; readonly now: number }) {
	const { t } = useMessages(messages);
	const { name, notes, problem, windows } = login;
	return (
		<>
			<h3 className={bars.heading}>{name}</h3>
			<Bars detailed now={now} windows={windows} />
			{problem === null ? null : (
				<div className={bars.wide} data-usage-problem={problem.kind}>
					<ErrorLine text={problem.detail} />
					{problem.retryAt === null ? null : <span>{t("retryAt", clock(problem.retryAt))} </span>}
					{windows.length > 0 ? <span>{t("staleNote")}</span> : null}
				</div>
			)}
			{notes.map((note) => (
				<span className={bars.wide} key={note}>
					{note}
				</span>
			))}
		</>
	);
}
