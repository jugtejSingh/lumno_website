import { eq } from 'drizzle-orm';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { APIError } from 'better-auth/api';
import { auth } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import {
	getInviteByToken,
	linkClientToUser,
	setClientProfile,
	setClientTimezone
} from '$lib/server/clients';
import { isValidTimeZone } from '$lib/server/timezone';
import { describeAuthError, describeOAuthError } from '$lib/server/authErrors';
import { parsePhone } from '$lib/phone';
import { hasClientProfile, parseClientProfile } from '$lib/clientProfile';
import { logError } from '$lib/server/log';
import { normalizeEmail } from '$lib/normalizeEmail';
import { savePhone, sendPhoneCode, verifyPhoneCode } from '$lib/server/phoneVerification';

// A client row can be created without an email (the invite is then never sent);
// such a row can't be accepted, so treat it the same as a missing invite.
// The email is returned lowercased: invites saved before emails were normalised may still
// have capitals, and login emails are always lowercase (see normalizeEmail).
async function loadValidInvite(token: string) {
	const result = await getInviteByToken(token);
	if ('error' in result) return null;
	if (!result.client.email) return null;
	return { ...result.client, email: normalizeEmail(result.client.email) };
}

// Whether the logged-in user is the person the invite was sent to. Both sides are
// lowercased, so `Sam@gmail.com` on the invite matches the `sam@gmail.com` login.
function isSignedInAsInvitedEmail(
	signedInUser: { email: string } | null | undefined,
	invitedEmail: string
): boolean {
	if (!signedInUser) {
		return false;
	}
	return normalizeEmail(signedInUser.email) === normalizeEmail(invitedEmail);
}

// The login account that already uses the invited email, if any. Login emails are stored in
// lowercase by better-auth, so the invited email is lowercased before the lookup.
async function findUserByInvitedEmail(invitedEmail: string) {
	const loginEmail = normalizeEmail(invitedEmail);
	const [existingUser] = await db.select().from(user).where(eq(user.email, loginEmail));
	return existingUser;
}

// Logs out someone who opened this invite while logged in with a different email. That
// session can only get in the way: the invite is for another address, and a non-technical
// user doesn't understand a "wrong account" screen. Only this browser's session ends (the
// same as the /logout route); other devices stay logged in.
// better-auth's sveltekitCookies plugin (auth.ts) clears the session cookies through
// event.cookies, so the page this request returns is already logged out.
async function logOutDifferentAccount(event: RequestEvent) {
	await auth.api.signOut({ headers: event.request.headers });
	// the rest of this request should treat them as logged out too
	event.locals.user = undefined;
	event.locals.session = undefined;
}

// better-auth refuses to sign in an account whose email isn't verified yet
// (`requireEmailVerification: true` in auth.ts), with this error code.
function isEmailNotVerifiedError(error: unknown): boolean {
	if (!(error instanceof APIError)) {
		return false;
	}
	const errorCode = error.body?.code;
	return errorCode === 'EMAIL_NOT_VERIFIED';
}

// Marks the invited email as verified. Allowed here because the invite link was emailed to
// this address, and better-auth has just accepted the account's password (see
// signInExistingInvitedUser). linkClientToUser marks it verified for the same reason; this
// only does it earlier, so the sign-in can go through.
async function markEmailVerifiedThroughInvite(invitedEmail: string) {
	await db.update(user).set({ emailVerified: true }).where(eq(user.email, invitedEmail));
}

// Signs in the account that already uses the invited email and returns its user id.
//
// Someone who registered (often as a practitioner, by mistake) and never clicked the
// verification email is refused with EMAIL_NOT_VERIFIED. better-auth only checks verification
// AFTER the password has passed (better-auth 1.7.0, dist/api/routes/sign-in.mjs, the password
// check comes before the emailVerified check), so that error proves the password was right.
// We then mark the email verified and sign in again. Any other error, including a wrong
// password, is thrown on unchanged and nothing is written. better-auth is pinned to an exact
// version in package.json so this order can't change without someone re-checking it.
//
// invitedEmail must already be lowercase (loadValidInvite does that).
async function signInExistingInvitedUser(
	invitedEmail: string,
	password: string,
	headers: Headers
): Promise<string> {
	try {
		const result = await auth.api.signInEmail({
			body: { email: invitedEmail, password },
			headers,
			asResponse: false
		});
		return result.user.id;
	} catch (error) {
		if (!isEmailNotVerifiedError(error)) {
			throw error;
		}
	}

	await markEmailVerifiedThroughInvite(invitedEmail);

	const retryResult = await auth.api.signInEmail({
		body: { email: invitedEmail, password },
		headers,
		asResponse: false
	});
	return retryResult.user.id;
}

// The client's own timezone (see TimezoneSelect.svelte), required at sign-up. null when
// it's missing or not a real zone.
function parseTimezone(formData: FormData): string | null {
	const timezone = formData.get('timezone')?.toString() ?? '';
	if (!isValidTimeZone(timezone)) {
		return null;
	}
	return timezone;
}

const TIMEZONE_ERROR = { message: 'Pick your timezone.', field: 'timezone' };

// Telling the visitor *why* the link is dead is safe: they already hold the
// token, and the three cases each need a different next step.
const INVALID_REASONS = {
	not_found: {
		title: 'Invite not found',
		body: "This invite link isn't valid. Check the link in your email, or ask your practitioner to send a new one."
	},
	expired: {
		title: 'Invite expired',
		body: 'This invite link has expired. Ask your practitioner to resend it and use the new link.'
	},
	already_joined: {
		title: 'Invite already used',
		body: 'This invite has already been accepted. Log in to open your portal.'
	}
} as const;

export const load: PageServerLoad = async (event) => {
	const result = await getInviteByToken(event.params.token);
	if ('error' in result && result.error !== undefined) {
		return { invite: null, invalid: INVALID_REASONS[result.error] };
	}
	const invite = result.client;
	if (!invite.email) {
		logError('invite.load', new Error('invite row has no email'), { clientId: invite.id });
		return { invite: null, invalid: INVALID_REASONS.not_found };
	}
	const therapistName = result.therapistName;
	const invitedEmail = normalizeEmail(invite.email);

	const existingUser = await findUserByInvitedEmail(invitedEmail);

	const loggedInUser = event.locals.user;
	const isLoggedInAsInvitedEmail = isSignedInAsInvitedEmail(loggedInUser, invitedEmail);
	const isLoggedInAsDifferentEmail = Boolean(loggedInUser) && !isLoggedInAsInvitedEmail;
	if (isLoggedInAsDifferentEmail) {
		// they then log in or sign up as the invited email on the normal form below
		await logOutDifferentAccount(event);
	}

	const oauthError = describeOAuthError(
		'invite.oauth',
		event.url,
		'Google sign-in failed. Please try again.',
		{ clientId: invite.id }
	);
	return {
		invite: { name: invite.name, email: invitedEmail, therapistName },
		invalid: null,
		oauthError,
		hasAccount: Boolean(existingUser),
		// false once the Google action has saved it before the OAuth round trip
		needsProfile: !hasClientProfile(invite),
		loggedInAsMatch: isLoggedInAsInvitedEmail
	};
};

export const actions: Actions = {
	password: async (event) => {
		const invite = await loadValidInvite(event.params.token);
		if (!invite) {
			return fail(400, { message: 'This invite is no longer valid.' });
		}

		const formData = await event.request.formData();
		const password = formData.get('password')?.toString();
		if (!password) {
			return fail(400, { message: 'Password is required.', field: 'password' });
		}
		// validated before the account is touched, so a bad number can't leave a
		// signed-up user behind
		const parsedPhone = parsePhone(formData.get('phone')?.toString());
		if ('error' in parsedPhone) {
			return fail(400, { message: parsedPhone.error, field: 'phone' });
		}
		const parsedProfile = parseClientProfile(formData);
		if ('error' in parsedProfile) {
			return fail(400, { message: parsedProfile.error, field: parsedProfile.field });
		}
		const timezone = parseTimezone(formData);
		if (!timezone) {
			return fail(400, TIMEZONE_ERROR);
		}

		// invite.email was lowercased by loadValidInvite, the same form better-auth stores login
		// emails in, so it's used as it is for the lookup and for better-auth below
		const existingUser = await findUserByInvitedEmail(invite.email);

		let userId: string;
		try {
			if (existingUser) {
				userId = await signInExistingInvitedUser(
					invite.email,
					password,
					event.request.headers
				);
			} else {
				const result = await auth.api.signUpEmail({
					body: { email: invite.email, password, name: invite.name },
					headers: event.request.headers,
					asResponse: false
				});
				userId = result.user.id;
			}
		} catch (error) {
			const failure = describeAuthError(
				'invite.password',
				error,
				'Could not accept the invite. Please try again.'
			);
			return fail(failure.status, { message: failure.message, field: 'password' });
		}

		try {
			await linkClientToUser(invite.id, userId);
		} catch (error) {
			// Signed in, but the client row wasn't attached — the invite is still
			// valid, so a retry from the same page will work.
			logError('invite.link', error, { clientId: invite.id, userId });
			return fail(500, {
				message:
					"You're signed in, but the invite could not be attached to your account. Please try again."
			});
		}
		if (parsedPhone.phone) {
			await savePhone(invite.id, parsedPhone.phone);
		}
		await setClientProfile(invite.id, parsedProfile.profile);
		await setClientTimezone(invite.id, timezone);
		return redirect(302, '/portal');
	},

	google: async (event) => {
		const invite = await loadValidInvite(event.params.token);
		if (!invite) {
			return fail(400, { message: 'This invite is no longer valid.' });
		}

		const formData = await event.request.formData();
		const parsedPhone = parsePhone(formData.get('phone')?.toString());
		if ('error' in parsedPhone) {
			return fail(400, { message: parsedPhone.error, field: 'phone' });
		}
		const parsedProfile = parseClientProfile(formData);
		if ('error' in parsedProfile) {
			return fail(400, { message: parsedProfile.error, field: parsedProfile.field });
		}
		const timezone = parseTimezone(formData);
		if (!timezone) {
			return fail(400, TIMEZONE_ERROR);
		}
		// saved before we hand off to Google — the invite token already identifies this
		// client row, so nothing needs stashing across the OAuth round trip
		if (parsedPhone.phone) {
			await savePhone(invite.id, parsedPhone.phone);
		}
		await setClientProfile(invite.id, parsedProfile.profile);
		await setClientTimezone(invite.id, timezone);

		let url: string;
		try {
			const result = await auth.api.signInSocial({
				body: {
					provider: 'google',
					callbackURL: event.url.pathname,
					errorCallbackURL: event.url.pathname
				},
				headers: event.request.headers,
				asResponse: false
			});
			if (!result.url) {
				logError('invite.google', new Error('signInSocial returned no url'));
				return fail(500, {
					message: 'Could not start Google sign-in. Please try again.',
					field: 'google'
				});
			}
			url = result.url;
		} catch (error) {
			const failure = describeAuthError(
				'invite.google',
				error,
				'Could not start Google sign-in. Please try again.'
			);
			return fail(failure.status, { message: failure.message, field: 'google' });
		}

		return redirect(302, url);
	},

	// Optional WhatsApp verification before sign-up (see PhoneVerification.svelte). The
	// invite token authorises it, the same as the phone save in the actions above. The
	// typed number isn't saved until sign-up otherwise, so it's saved as pending here
	// first: the code goes to the pending number.
	sendPhoneCode: async (event) => {
		const invite = await loadValidInvite(event.params.token);
		if (!invite) {
			return fail(400, { message: 'This invite is no longer valid.' });
		}
		const formData = await event.request.formData();
		const parsedPhone = parsePhone(formData.get('phone')?.toString());
		if ('error' in parsedPhone) {
			return fail(400, { message: parsedPhone.error });
		}
		if (!parsedPhone.phone) {
			return fail(400, { reason: 'no_phone' });
		}
		await savePhone(invite.id, parsedPhone.phone);

		const result = await sendPhoneCode(invite.id);
		if (!result.ok) {
			return fail(400, { reason: result.reason });
		}
		return { ok: true };
	},

	verifyPhoneCode: async (event) => {
		const invite = await loadValidInvite(event.params.token);
		if (!invite) {
			return fail(400, { message: 'This invite is no longer valid.' });
		}
		const formData = await event.request.formData();
		const result = await verifyPhoneCode(invite.id, formData.get('code')?.toString() ?? '');
		if (!result.ok) {
			return fail(400, result);
		}
		return { ok: true };
	},

	// used when the visitor already has a session matching the invited email —
	// e.g. they just landed back here after the Google OAuth redirect above.
	acceptAsSelf: async (event) => {
		const invite = await loadValidInvite(event.params.token);
		if (!invite) {
			return fail(400, { message: 'This invite is no longer valid.' });
		}
		// A different email is refused here too, in case someone posts to this action directly
		// (the page load would have logged them out).
		if (!event.locals.user || !isSignedInAsInvitedEmail(event.locals.user, invite.email)) {
			return fail(403, { message: 'Log in with the invited email to accept.' });
		}

		// back from Google: the profile and timezone were saved by the google action already.
		// Otherwise (already signed in, never went through that action) they're collected here.
		if (!hasClientProfile(invite)) {
			const formData = await event.request.formData();
			const parsedProfile = parseClientProfile(formData);
			if ('error' in parsedProfile) {
				return fail(400, { message: parsedProfile.error, field: parsedProfile.field });
			}
			const timezone = parseTimezone(formData);
			if (!timezone) {
				return fail(400, TIMEZONE_ERROR);
			}
			await setClientProfile(invite.id, parsedProfile.profile);
			await setClientTimezone(invite.id, timezone);
		}

		try {
			await linkClientToUser(invite.id, event.locals.user.id);
		} catch (error) {
			logError('invite.link', error, { clientId: invite.id, userId: event.locals.user.id });
			return fail(500, {
				message: 'The invite could not be attached to your account. Please try again.'
			});
		}
		return redirect(302, '/portal');
	}
};
