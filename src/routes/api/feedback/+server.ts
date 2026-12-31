import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { escapeHtml, sendEmail, wrapEmail } from '$lib/server/email';
import { feedbackRatelimit } from '$lib/server/rateLimit';
import { isValidEmail } from '$lib/isValidEmail';

const SUPPORT_EMAIL = 'support@lumno.in';

function readField(
	body: Record<string, unknown>,
	name: string,
	label: string,
	maxLength: number
): string {
	const value = body[name];
	if (typeof value !== 'string') {
		error(400, `${label} is required`);
	}
	const trimmed = value.trim();
	if (trimmed.length === 0) {
		error(400, `${label} is required`);
	}
	if (trimmed.length > maxLength) {
		error(400, `${label} must be at most ${maxLength} characters`);
	}
	return trimmed;
}

// Feedback and issue reports, open to logged-in and logged-out users alike.
// Validation runs before the limiter so a typo doesn't burn one of the day's sends.
export const POST: RequestHandler = async ({ request, getClientAddress, locals }) => {
	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		error(400, 'Invalid JSON body');
	}
	if (body === null || typeof body !== 'object') {
		error(400, 'Invalid JSON body');
	}

	// Signed-in users send from their account email; only logged-out visitors type one.
	let email: string;
	if (locals.user) {
		email = locals.user.email;
	} else {
		email = readField(body, 'email', 'Your email', 254);
		if (!isValidEmail(email)) {
			error(400, 'Please enter a valid email address.');
		}
	}
	const subject = readField(body, 'subject', 'Subject', 200);
	const message = readField(body, 'message', 'Message', 5000);

	const clientAddress = getClientAddress();
	const { success } = await feedbackRatelimit.limit(clientAddress);
	if (!success) {
		error(429, "You've sent the most feedback allowed for today. Please try again tomorrow.");
	}

	// The typed email is unverified; the session tells us who actually sent it.
	let accountLine: string;
	if (locals.user) {
		accountLine = `Signed in as ${locals.user.email} (user ${locals.user.id})`;
	} else {
		accountLine = 'Not signed in';
	}

	const bodyHtml = `
		<p style="margin:0 0 4px;"><strong>From:</strong> ${escapeHtml(email)}</p>
		<p style="margin:0 0 16px;"><strong>Account:</strong> ${escapeHtml(accountLine)}</p>
		<p style="margin:0;white-space:pre-wrap;">${escapeHtml(message)}</p>`;
	const text = `From: ${email}\nAccount: ${accountLine}\n\n${message}`;

	let sendFailed = false;
	try {
		await sendEmail(
			SUPPORT_EMAIL,
			`Feedback: ${subject}`,
			wrapEmail({ heading: subject, bodyHtml }),
			{ text, replyTo: email }
		);
	} catch (sendError) {
		console.error('Feedback email failed to send:', sendError);
		sendFailed = true;
	}

	if (sendFailed) {
		// Give the used slot back so the user can retry.
		await feedbackRatelimit.resetUsedTokens(clientAddress);
		error(502, "We couldn't send your feedback. Please try again.");
	}

	return json({ ok: true });
};