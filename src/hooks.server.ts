import { error, redirect, type Handle, type HandleServerError } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import * as Sentry from '@sentry/sveltekit';
import { randomUUID } from 'node:crypto';
import { logError } from '$lib/server/log';
import { eq } from 'drizzle-orm';
import { building, dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { auth } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { therapist } from '$lib/server/db/schema';
import { listClientsForUser } from '$lib/server/clients';
import { clientFor } from '$lib/server/destination';
import { ACTIVE_CLIENT_COOKIE, setActiveClientCookie } from '$lib/server/activeClient';
import { ratelimit } from '$lib/server/rateLimit';
import { svelteKitHandler } from 'better-auth/svelte-kit';

// Server-to-server callbacks that verify their own signature/secret and can
// legitimately retry fast — IP throttling them only risks dropping a retry.
const RATE_LIMIT_EXEMPT_PREFIXES = ['/webhooks/', '/api/cron/'];

// Playwright's dev server sets E2E=1: one test file sends more than the 30 req/min
// limit, and every hit also lands in the real Upstash Redis. `dev` is false in any
// built server, so a stray E2E var in production can't switch the limiter off.
const skipRateLimitForE2E = dev && env.E2E === '1';

const handleRateLimit: Handle = async ({ event, resolve }) => {
	if (skipRateLimitForE2E) {
		return resolve(event);
	}
	const isExempt = RATE_LIMIT_EXEMPT_PREFIXES.some((prefix) =>
		event.url.pathname.startsWith(prefix)
	);
	if (!isExempt) {
		// getClientAddress() throws when the socket is already gone (client aborted:
		// reload, HMR, cancelled preload). Reject rather than skip — skipping would
		// let fire-and-disconnect requests bypass the limiter.
		let clientAddress: string;
		try {
			clientAddress = event.getClientAddress();
		} catch {
			error(400, 'Could not determine client address.');
		}
		const { success } = await ratelimit.limit(clientAddress);
		if (!success) {
			error(429, 'Too many requests. Please try again shortly.');
		}
	}
	return resolve(event);
};

const handleBetterAuth: Handle = async ({ event, resolve }) => {
	const session = await auth.api.getSession({ headers: event.request.headers });

	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;

		// only needed under (app); actions there run before layout `load`, so it
		// must be set here rather than in (app)/+layout.server.ts
		if (event.route.id?.startsWith('/(app)')) {
			const [therapistRow] = await db
				.select()
				.from(therapist)
				.where(eq(therapist.userId, session.user.id));
			if (therapistRow) {
				event.locals.therapistId = therapistRow.id;
				event.locals.therapist = therapistRow;
			}
		}

		// same deal for (portal): a user can be a client of multiple therapists, so
		// pick whichever one is "active". Defaults to the newest, remembered via cookie
		// once a switcher lets them pick a different one.
		if (event.route.id?.startsWith('/(portal)')) {
			const clientRows = await listClientsForUser(session.user.id);

			// requestedId only picks an active client if it's actually one of this
			// user's own rows — never trust the cookie value on its own.
			const requestedId = event.cookies.get(ACTIVE_CLIENT_COOKIE);
			const activeClient = clientRows.find((row) => row.id === requestedId) ?? clientRows[0];

			if (activeClient) {
				event.locals.clientId = activeClient.id;
				if (activeClient.id !== requestedId) {
					setActiveClientCookie(event.cookies, activeClient.id);
				}
			}
		}
	}

	// A Google login that never answered "Who are you?" (they closed the tab) has neither a
	// practice nor a client row. On a practitioner-app page, ask them again rather than logging
	// them out with a "no longer linked" message that isn't true for them. clientId is only
	// filled in for portal pages, so the client row is looked up here; a client is left to the
	// (app) gate below, which sends them to /portal.
	if (event.locals.user && !event.locals.therapistId && event.route.id?.startsWith('/(app)')) {
		const clientRow = await clientFor(event.locals.user.id);
		if (!clientRow) {
			redirect(302, '/login/who-are-you');
		}
	}

	// A session with a user but no client row on a portal page (e.g. a therapist deletes a
	// client while that client still holds a valid session cookie) would otherwise bounce
	// forever between the (portal) guard and /portal — sign out instead of looping.
	if (
		event.locals.user &&
		!event.locals.therapistId &&
		!event.locals.clientId &&
		event.route.id?.startsWith('/(portal)')
	) {
		const { headers } = await auth.api.signOut({
			headers: event.request.headers,
			returnHeaders: true
		});
		// usually a client whose practitioner removed them, so they land on the client login
		headers.set('Location', '/login/client?error=account_removed');
		return new Response(null, { status: 302, headers });
	}

	// Single gate for everything under (app) — pages, actions, and standalone
	// +server.ts endpoints alike (layout `load` doesn't run for the last two).
	// Downstream (app) code can treat locals.therapistId as non-null.
	if (event.route.id?.startsWith('/(app)') && !event.locals.therapistId) {
		redirect(302, event.locals.user ? '/portal' : '/login');
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

// sentryHandle first so its span wraps the whole request
export const handle: Handle = sequence(Sentry.sentryHandle(), handleRateLimit, handleBetterAuth);

// Every uncaught throw in a load/action/endpoint lands here. The full error goes
// to the server log with a short id; the user only ever sees the id and a generic
// line — never the message, which could leak SQL, env names or internal ids.
// Sentry captures it first, skipping 4xx (404s etc.) so only real crashes report.
export const handleError: HandleServerError = Sentry.handleErrorWithSentry(
	({ error, event, status, message }) => {
		const errorId = randomUUID().slice(0, 8);
		logError('unhandled', error, {
			errorId,
			status,
			route: event.route.id,
			method: event.request.method,
			url: event.url.pathname,
			userId: event.locals.user?.id
		});
		if (status === 404) {
			return { message: 'Page not found' };
		}
		return { message: `${message || 'Something went wrong'} (ref ${errorId})` };
	}
);
