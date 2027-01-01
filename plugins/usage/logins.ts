// Which logins have a usage read (Claude subscriptions, OpenCode Go keys) for an owner, and the one place a secret is
// resolved, through the model provider interface's `authorize`, so refreshing stays Pi's.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	idOf,
	type PiRoamPrincipal,
	PluginError,
	reportError,
	type StoreSelf,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { callerKey, Gives, ServerRuntime, Things, thingAs } from "@earendil-works/pi-roam/v1/server";
import { Failure } from "./meter.ts";
import { readUsage, type Service, serviceOf, type UsageAnswer } from "./services.ts";

export type Login = {
	readonly provider: string;
	readonly name: string;
	readonly service: Service;
	readonly read: () => Promise<UsageAnswer>;
};

export function loginsOf(self: Pick<StoreSelf<PiRoamPrincipal>, "registry" | "get">) {
	const runtime = self.registry(ServerRuntime);
	const asProvider = thingAs(self as StoreSelf<PiRoamPrincipal>, ModelProvider);

	/** `run` as the server, which may hold every thing. */
	const asServer = async <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => {
		let result: { value: T } | undefined;
		await runtime.value.host.root(async (ctx) => {
			result = { value: await run(ctx) };
		}, BACKGROUND_CONTEXT);
		return result!.value;
	};

	/** The secret of login `provider`, for one request to its service: never kept. */
	const readWith = async (service: Service, provider: ProviderId, workspace: WorkspaceId): Promise<UsageAnswer> => {
		const token = await asServer(async (ctx) => {
			const ref = await asProvider({ workspace, thing: provider }, ctx);
			try {
				const { auth } = await ref.authorize!({}, ctx);
				return auth.apiKey;
			} catch (error) {
				throw loginFailure(error);
			} finally {
				ref.release();
			}
		});
		if (token === undefined) throw new Failure("login", "The login gave no token.");
		return readUsage(service, token);
	};

	return {
		/** Those `principal`, an owner, sees in Global. */
		list: async (principal: PiRoamPrincipal): Promise<Login[]> => {
			return asServer(async (ctx) => {
				const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
				const answers = (await ctx.get(Gives, { workspace, callerKey: callerKey(principal) })).answers.value;
				const list: Login[] = [];
				for (const [thing, answer] of Object.entries(answers)) {
					const provider = idOf(ModelProvider, { ...answer, thing: thing as ThingId });
					if (provider === undefined) continue;
					try {
						const ref = await asProvider({ workspace, thing: provider }, ctx);
						try {
							const info = ref.info?.value;
							const service = info && serviceOf(info.providerType, info.method);
							if (info === undefined || service === undefined) continue;
							const again = info.status === "signInAgain";
							list.push({
								provider,
								name: ref.name.value,
								service,
								read: again
									? async () => {
											throw signInAgain();
										}
									: () => readWith(service, provider, workspace),
							});
						} finally {
							ref.release();
						}
					} catch (error) {
						// Gone or unavailable now: not listed.
						reportError("usage: looking at a model provider", codeOf(error), ctx);
					}
				}
				return list;
			});
		},
	};
}

export function codeOf(error: unknown): string {
	return error instanceof PluginError ? error.code : "an error";
}

function signInAgain(): Failure {
	return new Failure("signInAgain", "This login needs a sign-in again, in Settings.");
}

/** What `authorize` refused with, by its code only. */
function loginFailure(error: unknown): Failure {
	const code = codeOf(error);
	if (code === "pi.providers.sign-in-again") return signInAgain();
	if (code === "pi.providers.needs-model") {
		return new Failure("login", "This login has a custom configuration, which the meter does not read yet.");
	}
	return new Failure("login", `Pi could not use this login (${code}).`);
}
