// Watches each person with a device, as that person: only what they may see reaches them. Runs with no page open.
import {
	type Context,
	type Ctx,
	type Host,
	type PersonId,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	RequestInbox,
	reportError,
	SelectionList,
	type SelectionRow,
	sleep,
} from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { News, type Notice, type SessionRow } from "./news.ts";
import { notifyPlugin } from "./plugin.ts";

/** The sessions a person sees, the last active first: the first page holds whatever just answered. */
export const RecentSessions = notifyPlugin.selection("recent-sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

const TICK_MS = 1_000;
const RETRY_MS = 30_000;
const REQUESTS = 50;

type Tell = (notice: Notice, ctx: Context) => Promise<void>;

/** Tells `person`'s news until `ctx` ends, starting over after a failure. */
export async function watchPerson(
	host: Pick<Host<PiRoamPrincipal>, "root">,
	person: PersonId,
	tell: Tell,
	ctx: Context,
): Promise<void> {
	const news = new News(Date.now());
	const principal: PiRoamPrincipal = { kind: "person", person, name: "" };
	const ended = () => ctx.abortSignal?.aborted === true;
	while (!ended()) {
		try {
			await host.root((root) => follow(news, tell, root), ctx, { principal });
		} catch (error) {
			if (ended()) return;
			reportError("notify: watching a person's sessions failed, trying again", error, ctx);
			await sleep(RETRY_MS, ctx);
		}
	}
}

async function follow(news: News, tell: Tell, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const recent = await ctx.get(SelectionList, {
		screen: notifyPlugin.id("watch"),
		selection: RecentSessions.name,
		workspace: PI_WORKSPACE,
	});
	const inbox = await ctx.get(RequestInbox, {});
	// A failure in a watch's callback ends the loop below.
	let failed: { readonly error: unknown } | undefined;
	const sessions = await recent.list.watch(ctx);
	const revision = await inbox.revision.watch(ctx);
	let asked: string | undefined;
	try {
		news.sessions(sessions.value.rows.map(sessionRow), Date.now());
		sessions.start(async (call) => {
			if (call.kind === "failed") failed = { error: call.error };
			else news.sessions(call.value.rows.map(sessionRow), Date.now());
		});
		revision.start(async (call) => {
			if (call.kind === "failed") failed = { error: call.error };
		});
		for (;;) {
			if (failed !== undefined) throw failed.error;
			const now = inbox.revision.value;
			if (now !== asked) {
				const { rows } = await inbox.actionablePage({ limit: REQUESTS }, ctx);
				asked = now;
				news.requests(
					rows.map(({ request, place, raisedAt, workspace, conversation }) => ({
						id: request,
						place,
						raisedAt,
						workspace: conversation?.session ?? workspace,
					})),
					Date.now(),
				);
			}
			for (const notice of news.due(Date.now())) await tell(notice, ctx);
			await sleep(TICK_MS, ctx);
		}
	} finally {
		await sessions.stop();
		await revision.stop();
	}
}

function sessionRow({ row, name, attention, summary, marks }: SelectionRow): SessionRow {
	const answered = summary?.answeredAt;
	const read = marks[ReadAt.name];
	return {
		id: row,
		name,
		attention,
		answeredAt: typeof answered === "number" ? answered : 0,
		readAt: typeof read === "number" ? read : 0,
	};
}
