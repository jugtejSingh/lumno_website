import { error, json, text } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

// Meta's one-time subscription handshake: echo hub.challenge back as plain text.
export const GET: RequestHandler = async ({ url }) => {
	const mode = url.searchParams.get('hub.mode');
	const token = url.searchParams.get('hub.verify_token');
	const challenge = url.searchParams.get('hub.challenge');

	if (mode !== 'subscribe' || token !== env.WHATSAPP_VERIFY_TOKEN || !challenge) {
		error(403, 'verification_failed');
	}

	return text(challenge);
};

// We don't handle incoming WhatsApp events yet, so the body is never read or logged.
// shortcut: anyone can post here, harmless while it does nothing; add signature
// verification (x-hub-signature-256 over the raw body) before handling any event.
export const POST: RequestHandler = async () => {
	return json({ received: true });
};
