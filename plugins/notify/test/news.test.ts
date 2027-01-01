// What is told and when, with times given: no clock, no server.
import assert from "node:assert/strict";
import { it } from "node:test";
import { GRACE_MS, News, type SessionRow } from "../news.ts";

const START = 1_000;
const row = (over: Partial<SessionRow> = {}): SessionRow => ({
	id: "s1",
	name: "Fix login",
	attention: "none",
	answeredAt: 500,
	readAt: 500,
	...over,
});
const bodies = (news: News, now: number) => news.due(now).map(({ body }) => body);

it("tells an answer once, after the grace, and nothing from before it began", () => {
	const news = new News(START);
	news.sessions([row({ readAt: 0 })], START);
	assert.deepEqual(bodies(news, START + GRACE_MS), []);
	news.sessions([row({ answeredAt: 20_000 })], 20_000);
	assert.deepEqual(bodies(news, 20_000 + GRACE_MS - 1), []);
	assert.deepEqual(news.due(20_000 + GRACE_MS), [
		{ title: "Fix login", body: "Pi has answered", workspace: "s1", tag: "session:s1" },
	]);
	news.sessions([row({ answeredAt: 20_000 })], 40_000);
	assert.deepEqual(bodies(news, 90_000), []);
});

it("tells nothing of an answer seen within the grace", () => {
	const news = new News(START);
	news.sessions([row({ answeredAt: 20_000 })], 20_000);
	news.sessions([row({ answeredAt: 20_000, readAt: 20_000 })], 21_000);
	assert.deepEqual(bodies(news, 90_000), []);
});

it("waits while the session is at work again", () => {
	const news = new News(START);
	news.sessions([row({ answeredAt: 20_000, attention: "working" })], 20_000);
	assert.deepEqual(bodies(news, 50_000), []);
	news.sessions([row({ answeredAt: 20_000 })], 60_000);
	assert.deepEqual(bodies(news, 60_000), ["Pi has answered"]);
});

it("tells a new failure, not an old one or one already over", () => {
	const news = new News(START);
	news.sessions([row({ attention: "failed" }), row({ id: "s2" })], START);
	news.sessions([row({ attention: "failed" }), row({ id: "s2", attention: "failed" })], 20_000);
	assert.deepEqual(
		news.due(90_000).map(({ workspace, body }) => [workspace, body]),
		[["s2", "Pi ran into an error"]],
	);
	news.sessions([row({ id: "s2" })], 91_000);
	news.sessions([row({ id: "s2", attention: "failed" })], 92_000);
	news.sessions([row({ id: "s2", attention: "working" })], 93_000);
	assert.deepEqual(bodies(news, 190_000), []);
});

it("tells a request once while it waits", () => {
	const news = new News(START);
	const ask = (id: string, raisedAt: number) => ({ id, place: "Fix login", raisedAt, workspace: "s1" });
	news.requests([ask("old", 500), ask("new", 2_000), ask("answered", 2_000)], 2_000);
	news.requests([ask("old", 500), ask("new", 2_000)], 3_000);
	assert.deepEqual(bodies(news, 2_000 + GRACE_MS), ["Waiting for your answer"]);
	assert.deepEqual(bodies(news, 90_000), []);
});
