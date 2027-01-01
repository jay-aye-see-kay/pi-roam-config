// The encryption against RFC 8291's own example (Appendix A), and the signature with Node's check.
import assert from "node:assert/strict";
import { createECDH, createPublicKey, verify } from "node:crypto";
import { it } from "node:test";
import { authorization, encrypt, hasValidKeys, isPushService, newVapidKey } from "../push.ts";

const bytes = (text: string) => Buffer.from(text, "base64url");
const P256DH = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";

it("encrypts as RFC 8291's example", () => {
	const sender = createECDH("prime256v1");
	sender.setPrivateKey(bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"));
	const body = encrypt(
		"When I grow up, I want to be a watermelon",
		{ p256dh: P256DH, auth: AUTH },
		bytes("DGv6ra1nlYgDCS1FRnbzlw"),
		sender,
	);
	assert.equal(
		body.toString("base64url"),
		"DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
	);
});

it("signs for the push service's origin with the key it names", () => {
	const key = newVapidKey();
	const header = authorization("https://web.push.apple.com/some/device", key, 1_000_000);
	const [, token = "", named] = /^vapid t=(.+), k=(.+)$/.exec(header) ?? [];
	assert.equal(named, key.publicKey);
	const [head, claims = "", signature = ""] = token.split(".");
	const { aud, exp } = JSON.parse(bytes(claims).toString());
	assert.deepEqual([aud, exp], ["https://web.push.apple.com", 1000 + 12 * 60 * 60]);
	const point = bytes(key.publicKey);
	const jwk = {
		kty: "EC",
		crv: "P-256",
		x: point.subarray(1, 33).toString("base64url"),
		y: point.subarray(33).toString("base64url"),
	};
	const check = { key: createPublicKey({ format: "jwk", key: jwk }), dsaEncoding: "ieee-p1363" } as const;
	assert.ok(verify("sha256", Buffer.from(`${head}.${claims}`), check, bytes(signature)));
});

it("posts only to browsers' push services", () => {
	for (const good of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x"])
		assert.ok(isPushService(good), good);
	for (const bad of [
		"http://fcm.googleapis.com/x",
		"https://localhost/x",
		"https://push.apple.com.example.com/x",
		"https://evilpush.apple.com/x",
		"https://fcm.googleapis.com:8443/x",
		"https://a@fcm.googleapis.com/x",
		"nonsense",
	])
		assert.equal(isPushService(bad), false, bad);
	assert.ok(hasValidKeys({ endpoint: "", p256dh: P256DH, auth: AUTH }));
	assert.equal(hasValidKeys({ endpoint: "", p256dh: AUTH, auth: AUTH }), false);
});
