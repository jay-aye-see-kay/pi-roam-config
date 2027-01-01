// The server side of the meter: owners read it, and it is kept current while a page shows it.
import {
	type AdmitSelf,
	allow,
	BACKGROUND_CONTEXT,
	callerKeyOf,
	constant,
	defineFacet,
	deny,
	type PiRoamPrincipal,
	reportError,
	sleep,
} from "@earendil-works/pi-roam/v1";
import { OwnerAccess } from "@earendil-works/pi-roam/v1/server";
import { type LoginUsage, UsageMeter, type UsageReport } from "./contract.ts";
import { codeOf, loginsOf } from "./logins.ts";
import { Meter } from "./meter.ts";

/** How often a watched meter looks whether a read is due. */
const WATCH_MS = 30_000;

export default defineFacet((host) => {
	// In memory, shared by every page while the plugin runs.
	const meter = new Meter();
	host.serve(
		UsageMeter,
		(_params, principal, _admitted, self) => {
			const logins = loginsOf(self);
			const report = self.writable<UsageReport | null>(null);

			const gather = async (force: boolean): Promise<UsageReport> => {
				let list: LoginUsage[];
				let failed = false;
				try {
					list = await Promise.all(
						(await logins.list(principal)).map((login) => meter.usage(login, login.read, force)),
					);
				} catch (error) {
					reportError("usage: looking up the logins", codeOf(error), BACKGROUND_CONTEXT);
					list = report.value?.logins ?? [];
					failed = true;
				}
				const next = { logins: list, failed };
				report.set(next);
				return next;
			};

			self.onLive(async (ctx) => {
				for (;;) {
					await gather(false);
					await sleep(WATCH_MS, ctx);
				}
			});

			return {
				report: self.derive([report], ([current]) => current),
				refresh: async () => gather(true),
			};
		},
		{ admit: ownersOnly },
	);
});

function ownersOnly(_params: object, principal: PiRoamPrincipal, self: AdmitSelf) {
	const no = deny("usage: owners only");
	if (principal.kind !== "person") return constant(no);
	const access = self.get(OwnerAccess, { callerKey: callerKeyOf({ kind: "person", person: principal.person }) });
	return self.derive([access.owner], ([owner]) => (owner ? allow({}) : no));
}
