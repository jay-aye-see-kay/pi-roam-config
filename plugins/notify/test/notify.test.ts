// The whole way on a real server with a real session: an answer nobody sees reaches the device, readable there. Only
// the push service is a stand-in: the process's `fetch`.
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type EpochMs,
	MyMarks,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	sleep,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ReadAt, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { MyDevices } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/test-device";

let t: TestServer;
let folder: string;
let owner: PagePerson;
let session: SessionId;
let status = 201;
const sent: Record<string, string>[] = [];

const device = createECDH("prime256v1");
device.generateKeys();
const auth = randomBytes(16);

/** As the browser decrypts it (RFC 8291). */
function decrypt(body: Buffer): Record<string, string> {
	const salt = body.subarray(0, 16);
	const from = body.subarray(21, 21 + body[20]!);
	const sealed = body.subarray(21 + body[20]!);
	const info = Buffer.concat([Buffer.from("WebPush: info\0"), device.getPublicKey(), from]);
	const ikm = Buffer.from(hkdfSync("sha256", device.computeSecret(from), auth, info, 32));
	const derived = (name: string, size: number) =>
		Buffer.from(hkdfSync("sha256", ikm, salt, `Content-Encoding: ${name}\0`, size));
	const open = createDecipheriv("aes-128-gcm", derived("aes128gcm", 16), derived("nonce", 12));
	open.setAuthTag(sealed.subarray(-16));
	const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
	return JSON.parse(plain.subarray(0, -1).toString());
}

async function as<T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(fn, context);
}

beforeEach(async () => {
	status = 201;
	sent.length = 0;
	const real = globalThis.fetch;
	mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
		if (String(url) !== ENDPOINT) return real(url, init);
		sent.push(decrypt(Buffer.from(init!.body as Uint8Array)));
		return new Response(null, { status });
	});
	folder = await mkdtemp(join(tmpdir(), "notify-"));
	t = await testServer({ plugins: [TEST_MODEL_PROVIDER, ROOT] }, context);
	owner = await machineOwner(t, context);
	const by = { kind: "person", person: owner.person } as const;
	const home = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const at = { workspace: await things.pi({}, ctx), name: "Home", input: { folder: ids.folder(folder) }, by };
		return (await makeWorkspace(things, Project, at, ctx)).workspace;
	}, context);
	const provider = await testModelProvider(t, { workspace: home, by: owner, script: ["Hello."] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	session = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Errands", input: { model }, by },
			ctx,
		);
		return sessionOf(made.workspace);
	}, context);
	await as(owner, async (ctx) => {
		const subscription = {
			endpoint: ENDPOINT,
			p256dh: device.getPublicKey().toString("base64url"),
			auth: auth.toString("base64url"),
		};
		await (await ctx.get(MyDevices, {})).add(subscription, ctx);
	});
	// The watch is up before the session works.
	await sleep(1_000, context);
});

afterEach(async () => {
	await t?.close(context);
	mock.restoreAll();
	await rm(folder, { recursive: true, force: true });
});

const ask = () =>
	as(owner, async (ctx) => {
		const conversation = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(conversation, "send")!.submit({ parts: ["Hi!"], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});

async function until(done: () => boolean, ms: number): Promise<void> {
	for (const end = Date.now() + ms; !done() && Date.now() < end; ) await sleep(200, context);
}

it("tells an unseen answer, and nothing once it was seen", async () => {
	await ask();
	await until(() => sent.length > 0, 40_000);
	assert.deepEqual(sent, [
		{ title: "Errands", body: "Pi has answered", workspace: session, tag: `session:${session}` },
	]);

	await ask();
	// As the transcript on a visible screen writes it, for whatever was answered by now.
	await sleep(4_000, context);
	await as(owner, async (ctx) => {
		const marks = await ctx.get(MyMarks, {});
		await marks.set({ workspace: session, row: session, mark: ReadAt.name, value: Date.now() as EpochMs }, ctx);
	});
	await sleep(12_000, context);
	assert.equal(sent.length, 1);
});

it("sends a test, refuses other addresses, and forgets a device that is gone", async () => {
	await as(owner, async (ctx) => {
		const devices = await ctx.get(MyDevices, {});
		assert.equal(await devices.test({ endpoint: ENDPOINT }, ctx), 201);
		assert.equal(sent.at(-1)?.title, "Pi Roam");
		await assert.rejects(
			devices.add({ endpoint: "https://localhost/x", p256dh: "x", auth: "x" }, ctx),
			/not a push subscription/,
		);
		status = 410;
		assert.equal(await devices.test({ endpoint: ENDPOINT }, ctx), 410);
		assert.equal(await devices.has({ endpoint: ENDPOINT }, ctx), false);
	});
});

it("serves its service worker as a script file", async () => {
	const response = await fetch(`http://127.0.0.1:${t.port}/x/local.notify/sw.js`);
	assert.equal(response.status, 200);
	assert.match(response.headers.get("content-type") ?? "", /^text\/javascript/);
	assert.doesNotMatch(response.headers.get("content-security-policy") ?? "", /sandbox/);
	assert.match(await response.text(), /notificationclick/);
});
