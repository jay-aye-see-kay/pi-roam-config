// Notifications in Your settings: a switch for this device, a test, and a way to turn every device off.
import {
	ActionRow,
	CloseIcon,
	ErrorLine,
	RowList,
	RowNote,
	SwitchRow,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { MyDevices } from "./contract.ts";
import { allowed, currentEndpoint, subscribe, supported, unsubscribe } from "./device.ts";
import { messages } from "./messages.ts";

const READ = ["count"] as const;

export function NotificationsSection() {
	const { t } = useMessages(messages);
	const hold = useHeld(MyDevices, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const count = held?.data.count;
	// This device's address once it is known to be set up at the server too (`null`: it isn't).
	const [endpoint, setEndpoint] = useState<string | null>();
	const [note, setNote] = useState<string>();
	const { overlap } = action;
	// Looked up again whenever the person's devices change, here or elsewhere.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `count` is the change.
	useEffect(() => {
		if (held === undefined) return;
		void overlap(async (ctx) => {
			const current = await currentEndpoint();
			setEndpoint(current !== undefined && (await held.plain.has({ endpoint: current }, ctx)) ? current : null);
		});
	}, [held, count, overlap]);

	if (!supported()) return <RowNote>{t("unsupported")}</RowNote>;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;

	const turn = (on: boolean) => {
		if (held === undefined) return;
		setNote(undefined);
		// Before anything else is awaited: the question needs the press.
		const permission = on ? allowed() : undefined;
		void action.run(async (ctx) => {
			if (permission === undefined) {
				const current = await currentEndpoint();
				if (current !== undefined) await held.plain.remove({ endpoint: current }, ctx);
				await unsubscribe();
				setEndpoint(null);
				return;
			}
			if (!(await permission)) return setNote(t("blocked"));
			try {
				const made = await subscribe(await held.plain.key({}, ctx));
				await held.plain.add(made, ctx);
				setEndpoint(made.endpoint);
			} catch (error) {
				setNote(`${t("failed")} ${error instanceof Error ? error.message : ""}`);
			}
		});
	};
	const test = (to: string) =>
		void action.run(async (ctx) => {
			const status = await held!.plain.test({ endpoint: to }, ctx);
			setNote(status >= 200 && status < 300 ? t("sent") : t("refused", status));
		});

	return (
		<div data-notify-section="">
			<RowList>
				<SwitchRow
					checked={typeof endpoint === "string"}
					data={{ "data-notify-switch": "" }}
					description={t("hereNote")}
					disabled={endpoint === undefined || action.pending}
					label={t("here")}
					onChange={turn}
				/>
				{typeof endpoint === "string" ? (
					<ActionRow
						data={{ "data-notify-test": "" }}
						disabled={action.pending}
						label={t("test")}
						onChoose={() => test(endpoint)}
					/>
				) : null}
				{count !== undefined && count > 0 ? (
					<ActionRow
						danger
						disabled={action.pending}
						Icon={CloseIcon}
						label={t("allOff", count)}
						onChoose={() => void action.run((ctx) => held!.plain.removeAll({}, ctx))}
					/>
				) : null}
			</RowList>
			{note === undefined ? null : <RowNote>{note}</RowNote>}
			<ErrorLine text={action.error} />
		</div>
	);
}
