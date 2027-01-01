// Web Push without a package: a message encrypted for one browser (RFC 8291, aes128gcm of RFC 8188), signed with this
// Pi's key (VAPID, RFC 8292) and posted to the browser's push service, which can't read it.
import {
	createCipheriv,
	createECDH,
	createPrivateKey,
	type ECDH,
	generateKeyPairSync,
	hkdfSync,
	randomBytes,
	sign,
} from "node:crypto";
import type { Subscription } from "./contract.ts";

/** This Pi's signing key: the public point and the private number, base64url. */
export type VapidKey = { readonly publicKey: string; readonly privateKey: string };

/** Who a push service may contact about these messages; Apple refuses a made-up one. */
const SUBJECT = "https://github.com/jay-aye-see-kay/pi-roam-config";
const TOKEN_SECONDS = 12 * 60 * 60;
/** How long a push service keeps a message for a device that is off. */
const TTL_SECONDS = 24 * 60 * 60;
const RECORD_SIZE = 4096;

/** The browsers' push services. The server posts to an address a page gave it, so to no other host. */
const SERVICES = [
	/^fcm\.googleapis\.com$/,
	/^([a-z0-9-]+\.)*push\.apple\.com$/,
	/^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
	/^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isPushService(endpoint: string): boolean {
	if (!URL.canParse(endpoint)) return false;
	const { protocol, hostname, port, username, password } = new URL(endpoint);
	return (
		protocol === "https:" &&
		port === "" &&
		username === "" &&
		password === "" &&
		SERVICES.some((service) => service.test(hostname))
	);
}

/** Whether `subscription`'s keys have the sizes a browser's have: an uncompressed P-256 point and 16 bytes. */
export function hasValidKeys({ p256dh, auth }: Subscription): boolean {
	const point = Buffer.from(p256dh, "base64url");
	return point.length === 65 && point[0] === 4 && Buffer.from(auth, "base64url").length === 16;
}

export function newVapidKey(): VapidKey {
	const { x, y, d } = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
	const point = Buffer.concat([Buffer.of(4), Buffer.from(x!, "base64url"), Buffer.from(y!, "base64url")]);
	return { publicKey: point.toString("base64url"), privateKey: d! };
}

const derive = (salt: Buffer, key: Buffer, info: Buffer | string, length: number) =>
	Buffer.from(hkdfSync("sha256", key, salt, info, length));

function freshSender(): ECDH {
	const sender = createECDH("prime256v1");
	sender.generateKeys();
	return sender;
}

/** `text` encrypted for `subscription`, as one record. `salt` and `sender` are given only by a test. */
export function encrypt(
	text: string,
	{ p256dh, auth }: Pick<Subscription, "p256dh" | "auth">,
	salt: Buffer = randomBytes(16),
	sender: ECDH = freshSender(),
): Buffer {
	const receiver = Buffer.from(p256dh, "base64url");
	const from = sender.getPublicKey();
	const info = Buffer.concat([Buffer.from("WebPush: info\0"), receiver, from]);
	const key = derive(Buffer.from(auth, "base64url"), sender.computeSecret(receiver), info, 32);
	const cipher = createCipheriv(
		"aes-128-gcm",
		derive(salt, key, "Content-Encoding: aes128gcm\0", 16),
		derive(salt, key, "Content-Encoding: nonce\0", 12),
	);
	// 2 marks the last record.
	const body = Buffer.concat([cipher.update(text, "utf8"), cipher.update(Buffer.of(2)), cipher.final()]);
	const size = Buffer.alloc(4);
	size.writeUInt32BE(RECORD_SIZE);
	return Buffer.concat([salt, size, Buffer.of(from.length), from, body, cipher.getAuthTag()]);
}

/** The `Authorization` header that says a message to `endpoint` is this Pi's. */
export function authorization(endpoint: string, { publicKey, privateKey }: VapidKey, now: number): string {
	const point = Buffer.from(publicKey, "base64url");
	const key = createPrivateKey({
		format: "jwk",
		key: {
			kty: "EC",
			crv: "P-256",
			x: point.subarray(1, 33).toString("base64url"),
			y: point.subarray(33).toString("base64url"),
			d: privateKey,
		},
	});
	const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
	const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SECONDS, sub: SUBJECT };
	const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part(claims)}`;
	const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
	return `vapid t=${unsigned}.${signature.toString("base64url")}, k=${publicKey}`;
}

/** Posts `text` to one device; the push service's status, `0` when it could not be reached. */
export async function send(text: string, subscription: Subscription, key: VapidKey): Promise<number> {
	try {
		const response = await fetch(subscription.endpoint, {
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(15_000),
			headers: {
				authorization: authorization(subscription.endpoint, key, Date.now()),
				"content-encoding": "aes128gcm",
				"content-type": "application/octet-stream",
				ttl: String(TTL_SECONDS),
				urgency: "high",
			},
			body: new Uint8Array(encrypt(text, subscription)),
		});
		await response.body?.cancel();
		return response.status;
	} catch {
		return 0;
	}
}
