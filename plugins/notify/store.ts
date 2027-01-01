// The devices and this Pi's signing key, in Pi's own database. The private key only signs these notifications.
import {
	arr,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	inArray,
	int,
	method,
	nul,
	obj,
	PersonId,
	type PiRoamPrincipal,
	query,
	str,
} from "@earendil-works/pi-roam/v1";
import { Subscription } from "./contract.ts";
import { notifyPlugin } from "./plugin.ts";
import { newVapidKey } from "./push.ts";

/** More devices than people have; the watch reads them whole. */
const MOST_DEVICES = 1000;

/** One row per browser, by its push address. */
const Devices = notifyPlugin.table("devices", {
	version: 1,
	columns: { endpoint: str(), person: PersonId, p256dh: str(), auth: str(), addedAt: EpochMs },
	key: ["endpoint"],
	indexes: { by_person: ["person"] },
});

const Keys = notifyPlugin.table("keys", {
	version: 1,
	columns: { slot: str(), publicKey: str(), privateKey: str() },
	key: ["slot"],
});
const SLOT = { slot: "vapid" };

const Mine = obj({ person: PersonId, endpoint: str() });

export const NotifyStore = notifyPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		/** Each device's person, for the watch and the counts. */
		owners: arr(obj({ endpoint: str(), person: PersonId })),
		key: method(obj({}), obj({ publicKey: str(), privateKey: str() })),
		ofPerson: method(obj({ person: PersonId }), arr(Subscription)),
		add: method(obj({ person: PersonId, subscription: Subscription }), nul()),
		/** Only that person's device. */
		remove: method(Mine, nul()),
		forget: method(obj({ persons: arr(PersonId) }), int()),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(NotifyStore, (_params, self) => {
		const devices = self.table(Devices);
		const keys = self.table(Keys);
		const all = self.query(devices, query(Devices), MOST_DEVICES);
		return {
			owners: self.derive([all], ([rows]) => rows.map(({ endpoint, person }) => ({ endpoint, person }))),
			key: (_args, ctx) =>
				self.tx(async (tx) => {
					const kept = await tx.get(keys, SLOT);
					if (kept !== undefined) return { publicKey: kept.publicKey, privateKey: kept.privateKey };
					const made = newVapidKey();
					tx.put(keys, { ...SLOT, ...made });
					return made;
				}, ctx),
			ofPerson: ({ person }, ctx) =>
				self.tx(async (tx) => {
					const found: Subscription[] = [];
					// by_person
					for await (const { endpoint, p256dh, auth } of tx.rows(
						devices,
						query(Devices).where((row) => eq(row.person, person)),
					))
						found.push({ endpoint, p256dh, auth });
					return found;
				}, ctx),
			add: ({ person, subscription }, ctx) =>
				self.tx(async (tx) => {
					// A browser another person used before is now this one's.
					tx.put(devices, { ...subscription, person, addedAt: epochNow() });
					return null;
				}, ctx),
			remove: ({ person, endpoint }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(devices, { endpoint }))?.person === person) tx.delete(devices, { endpoint });
					return null;
				}, ctx),
			forget: ({ persons }, ctx) =>
				self.tx(async (tx) => {
					const gone: string[] = [];
					for await (const { endpoint } of tx.rows(
						devices,
						query(Devices).where((row) => inArray(row.person, persons)),
					))
						gone.push(endpoint);
					for (const endpoint of gone) tx.delete(devices, { endpoint });
					return gone.length;
				}, ctx),
		};
	});
}
