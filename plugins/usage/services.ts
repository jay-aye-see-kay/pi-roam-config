// The services the meter reads, and the one request it makes with a login's secret for each: a read of its usage, at
// the service's own fixed address. The secret is in this request's header and nowhere else: redirects are refused, and
// nothing of a thrown error is passed on (a header error's text holds the header).

import type { LoginUsage } from "./contract.ts";
import { Failure } from "./meter.ts";

/** An HTTP answer as the meter reads it. */
export type UsageAnswer = { readonly status: number; readonly retryAfter: string | null; readonly body: unknown };

export type Service = LoginUsage["service"];

export const SERVICES = {
	claude: {
		name: "Anthropic",
		providerType: "anthropic",
		method: "oauth",
		url: "https://api.anthropic.com/api/oauth/usage",
		headers: {
			"anthropic-beta": "oauth-2025-04-20",
			// As pi-ai identifies itself with a subscription login.
			"user-agent": "claude-cli/2.1.75",
			"x-app": "cli",
		},
	},
	opencodeGo: {
		name: "OpenCode",
		providerType: "opencode-go",
		method: "api_key",
		url: "https://opencode.ai/zen/go/v1/usage",
		headers: {},
	},
} as const;

/** The service a model provider signed in as `providerType` by `method` has a usage read for, if any. */
export function serviceOf(providerType: string, method: string): Service | undefined {
	for (const service of ["claude", "opencodeGo"] as const) {
		const found = SERVICES[service];
		if (found.providerType === providerType && found.method === method) return service;
	}
	return undefined;
}

export async function readUsage(service: Service, secret: string, request: typeof fetch = fetch): Promise<UsageAnswer> {
	const { name, url, headers } = SERVICES[service];
	let response: Response;
	try {
		response = await request(url, {
			method: "GET",
			redirect: "error",
			signal: AbortSignal.timeout(15_000),
			headers: { ...headers, accept: "application/json", authorization: `Bearer ${secret}` },
		});
	} catch (error) {
		const timedOut = error instanceof Error && error.name === "TimeoutError";
		throw new Failure(
			"unreachable",
			timedOut ? `${name} did not answer in 15 seconds.` : `${name} could not be reached.`,
		);
	}
	let body: unknown = null;
	try {
		body = await response.json();
	} catch {
		// Not JSON: the status says what there is to say.
	}
	return { status: response.status, retryAfter: response.headers.get("retry-after"), body };
}
