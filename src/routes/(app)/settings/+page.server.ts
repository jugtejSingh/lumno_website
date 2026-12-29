import { eq } from 'drizzle-orm';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { therapist } from '$lib/server/db/schema';
import { auth } from '$lib/server/auth';
import { getOrCreateSubscription } from '$lib/server/billing';
import { getReferralProfile, updateReferralProfile } from '$lib/server/referrals';
import { COMMUNITY_PROFILE_FIELD_LABELS, missingCommunityFields } from '$lib/community';
import { hasUnclaimedCredit } from '$lib/server/billingReferrals';
import {
	getNotificationSettings,
	updateNotificationSettings,
	getBookingRules,
	updateBookingRules
} from '$lib/server/settings';
import {
	getPaymentSettings,
	updatePaymentSettings,
	updatePaymentMode,
	getManualPayDetails,
	updateManualPayDetails
} from '$lib/server/paymentSettings';
import { parseRate, RATE_ERROR_MESSAGE } from '$lib/server/payments';
import { putObject, deleteObject, signedUrl } from '$lib/server/storage';
import { randomUUID } from 'node:crypto';
import { connectionHealth, revokeConnection } from '$lib/server/razorpayConnection';
import { isGoogleCalendarConnected } from '$lib/server/googleCalendar';
import {
	CHANGE_WINDOW_HOURS_OPTIONS,
	MIN_BOOKING_NOTICE_HOURS_OPTIONS,
	formatHours
} from '$lib/server/paymentPolicy';
import { BOOKING_WINDOW_DAYS_OPTIONS } from '$lib/bookingSchedule';
import { isValidTimeZone } from '$lib/server/timezone';
import { normalizeTimeZone, timeZoneOptions } from '$lib/timeZoneOptions';
import { getOutreachState, generateOutreachLink, disableOutreach } from '$lib/server/outreach';
import { describeAuthError, describeOAuthError } from '$lib/server/authErrors';
import { logError } from '$lib/server/log';
import {
	getClientFieldHeadings,
	parseClientFieldHeadings,
	updateClientFieldHeadings
} from '$lib/server/clientFields';

const FORMATS = ['remote', 'in_person', 'hybrid'] as const;
const MAX_QR_BYTES = 5 * 1024 * 1024;
const QR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
// choices in the "Upcoming Sessions Per Client" dropdown; no limit is posted as ''
const MAX_UPCOMING_OPTIONS = [1, 2, 3];

// True when the user has an email+password login (Google-only sign-ups don't).
function hasCredentialLogin(accounts: { providerId: string }[]): boolean {
	for (const account of accounts) {
		if (account.providerId === 'credential') {
			return true;
		}
	}
	return false;
}

export const load: PageServerLoad = async ({ locals, parent, url, request }) => {
	const { therapist } = await parent();
	const therapistId = locals.therapistId!;

	const [
		profile,
		notifications,
		payments,
		subscription,
		googleConnected,
		razorpayHealth,
		manualPayRow,
		bookingRules,
		clientFieldHeadings,
		referralCreditOwed,
		outreach,
		accounts
	] = await Promise.all([
		getReferralProfile(therapistId),
		getNotificationSettings(therapistId),
		getPaymentSettings(therapistId),
		// Raw plan/status, not getEffectivePlan — a past_due row intentionally keeps
		// its plan number so the card can show "Pro — payment failed" instead of
		// silently reading as Free. See the webhook handler's plan-retention comment.
		getOrCreateSubscription(therapistId),
		isGoogleCalendarConnected(therapist.userId),
		connectionHealth(therapistId),
		getManualPayDetails(therapistId),
		getBookingRules(therapistId),
		getClientFieldHeadings(therapistId),
		hasUnclaimedCredit(therapistId),
		getOutreachState(therapistId),
		auth.api.listUserAccounts({ headers: request.headers })
	]);

	let qrUrl: string | null = null;
	if (manualPayRow.qrKey) {
		qrUrl = await signedUrl(manualPayRow.qrKey);
	}
	const manualPay = {
		qrUrl,
		bankDetails: manualPayRow.bankDetails ?? ''
	};

	const billing = {
		plan: subscription.plan,
		status: subscription.status,
		cancelScheduled: subscription.cancelScheduled,
		currentEnd: subscription.currentEnd,
		// this therapist referred someone who's paid once — their next charge
		// gets refunded (docs/referall.md)
		referralCreditOwed
	};

	const hourOptions = CHANGE_WINDOW_HOURS_OPTIONS.map((hours) => ({
		hours,
		label: formatHours(hours)
	}));

	const minNoticeOptions = MIN_BOOKING_NOTICE_HOURS_OPTIONS.map((hours) => ({
		hours,
		label: hours === 0 ? 'No minimum' : formatHours(hours)
	}));

	const razorpay = {
		health: razorpayHealth,
		currencySupported: therapist.currency === 'INR',
		notice: url.searchParams.get('payments')
	};

	const calendarError = describeOAuthError(
		'settings.googleCalendar.callback',
		url,
		'Google Calendar could not be connected. Please try again.',
		{ therapistId }
	);

	return {
		profile,
		notifications,
		payments,
		manualPay,
		bookingRules,
		clientFieldHeadings,
		outreach,
		billing,
		googleConnected,
		hasPassword: hasCredentialLogin(accounts),
		hourOptions,
		minNoticeOptions,
		razorpay,
		calendarError,
		timezone: normalizeTimeZone(therapist.timezone),
		timezoneOptions: timeZoneOptions(therapist.timezone)
	};
};

const MAX_YEARS_EXPERIENCE = 80;

// Blank means "not shown" (null); otherwise a whole number of years from 0 to 80.
function parseYearsExperience(raw: string): number | null | 'invalid' {
	const trimmed = raw.trim();
	if (trimmed === '') {
		return null;
	}
	const years = Number(trimmed);
	if (!Number.isInteger(years)) {
		return 'invalid';
	}
	if (years < 0 || years > MAX_YEARS_EXPERIENCE) {
		return 'invalid';
	}
	return years;
}

export const actions: Actions = {
	// One button on the settings page saves every section at once. Parse and
	// validate all four groups first, bail on the first problem, then write them
	// in a single transaction so a partial save is impossible.
	save: async ({ request, locals }) => {
		const therapistId = locals.therapistId!;
		const form = await request.formData();

		// ---- referral profile ----
		const name = form.get('name')?.toString().trim() ?? '';
		if (!name) {
			return fail(400, { field: 'name', message: 'Name is required' });
		}
		const formatRaw = form.get('sessionFormat')?.toString() ?? '';
		let sessionFormat: (typeof FORMATS)[number] | null = null;
		if ((FORMATS as readonly string[]).includes(formatRaw)) {
			sessionFormat = formatRaw as (typeof FORMATS)[number];
		}
		const tags =
			form
				.get('tags')
				?.toString()
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean) ?? [];
		const yearsExperience = parseYearsExperience(form.get('yearsExperience')?.toString() ?? '');
		if (yearsExperience === 'invalid') {
			return fail(400, {
				field: 'yearsExperience',
				message: 'Enter a whole number of years, up to 80.'
			});
		}
		const sessionRate = parseRate(form.get('sessionRate')?.toString() ?? '');
		if (sessionRate === 'invalid') {
			return fail(400, { field: 'sessionRate', message: RATE_ERROR_MESSAGE });
		}
		const referral = {
			name,
			bio: form.get('bio')?.toString().trim() ?? '',
			tags,
			location: form.get('location')?.toString().trim() || null,
			sessionFormat,
			yearsExperience,
			sessionRate,
			referralVisible: form.get('referralVisible') === 'on',
			referralShowYears: form.get('referralShowYears') === 'on',
			referralShowRate: form.get('referralShowRate') === 'on'
		};
		// referralVisible is community membership: it can't be on without a bio and a specialty
		if (referral.referralVisible) {
			const missing = missingCommunityFields(referral);
			if (missing.length > 0) {
				const list = missing.map((f) => COMMUNITY_PROFILE_FIELD_LABELS[f].toLowerCase());
				return fail(400, {
					message: `To be in the community, add ${list.join(' and ')} to your community profile.`
				});
			}
		}

		// ---- notifications ----
		const notifications = {
			sendMeetLinks: form.get('sendMeetLinks') === 'on',
			sendBookingEmails: form.get('sendBookingEmails') === 'on',
			sendSessionReminderEmails: form.get('sendSessionReminderEmails') === 'on',
			sendPaymentReminderEmails: form.get('sendPaymentReminderEmails') === 'on',
			sendRebookReminderEmails: form.get('sendRebookReminderEmails') === 'on'
		};

		// ---- payments (cancellation policy) ----
		const freeChangeWindowHours = Number(form.get('freeChangeWindowHours'));
		if (!Number.isFinite(freeChangeWindowHours) || freeChangeWindowHours < 0) {
			return fail(400, {
				field: 'freeChangeWindowHours',
				message: 'Free change window must be a non-negative number of hours'
			});
		}
		const partialRaw = form.get('partialChangeWindowHours')?.toString() ?? '';
		const partialChangeWindowHours = partialRaw === '' ? null : Number(partialRaw);
		if (
			partialChangeWindowHours !== null &&
			(!Number.isFinite(partialChangeWindowHours) ||
				partialChangeWindowHours < 0 ||
				partialChangeWindowHours >= freeChangeWindowHours)
		) {
			return fail(400, {
				field: 'partialChangeWindowHours',
				message:
					'Partial change window must be a non-negative number of hours, shorter than the free window'
			});
		}
		// ---- payments (reschedule policy) ----
		const rescheduleChargesEnabled = form.get('rescheduleChargesEnabled') === 'on';
		const rescheduleFreeChangeWindowHours = Number(form.get('rescheduleFreeChangeWindowHours'));
		if (!Number.isFinite(rescheduleFreeChangeWindowHours) || rescheduleFreeChangeWindowHours < 0) {
			return fail(400, {
				field: 'rescheduleFreeChangeWindowHours',
				message: 'Free reschedule window must be a non-negative number of hours'
			});
		}
		const reschedulePartialRaw = form.get('reschedulePartialChangeWindowHours')?.toString() ?? '';
		const reschedulePartialChangeWindowHours =
			reschedulePartialRaw === '' ? null : Number(reschedulePartialRaw);
		if (
			reschedulePartialChangeWindowHours !== null &&
			(!Number.isFinite(reschedulePartialChangeWindowHours) ||
				reschedulePartialChangeWindowHours < 0 ||
				reschedulePartialChangeWindowHours >= rescheduleFreeChangeWindowHours)
		) {
			return fail(400, {
				field: 'reschedulePartialChangeWindowHours',
				message:
					'Partial reschedule window must be a non-negative number of hours, shorter than the free window'
			});
		}
		const payments = {
			freeChangeWindowHours,
			partialChangeWindowHours,
			rescheduleChargesEnabled,
			rescheduleFreeChangeWindowHours,
			reschedulePartialChangeWindowHours
		};

		// ---- timezone ----
		const timezoneRaw = form.get('timezone')?.toString() ?? '';
		if (!isValidTimeZone(timezoneRaw)) {
			return fail(400, { field: 'timezone', message: 'Pick a valid timezone' });
		}

		// ---- booking rules ----
		const maxUpcomingRaw = form.get('maxUpcomingBookingsPerClient')?.toString() ?? '';
		let maxUpcomingBookingsPerClient: number | null = null;
		if (maxUpcomingRaw !== '') {
			maxUpcomingBookingsPerClient = Number(maxUpcomingRaw);
			if (!MAX_UPCOMING_OPTIONS.includes(maxUpcomingBookingsPerClient)) {
				return fail(400, {
						field: 'maxUpcomingBookingsPerClient',
						message: 'Pick a valid limit for upcoming sessions'
					});
			}
		}
		const minBookingNoticeHoursRaw = form.get('minBookingNoticeHours')?.toString() ?? '';
		const minBookingNoticeHours = Number(minBookingNoticeHoursRaw);
		if (!MIN_BOOKING_NOTICE_HOURS_OPTIONS.includes(minBookingNoticeHours)) {
			return fail(400, {
				field: 'minBookingNoticeHours',
				message: 'Pick a valid minimum booking notice'
			});
		}
		const bookingWindowDays = Number(form.get('bookingWindowDays')?.toString() ?? '');
		if (!BOOKING_WINDOW_DAYS_OPTIONS.includes(bookingWindowDays)) {
			return fail(400, {
				field: 'bookingWindowDays',
				message: 'Pick how far ahead clients can book'
			});
		}
		const bookingRules = {
			requireZeroBalance: form.get('requireZeroBalance') === 'on',
			maxUpcomingBookingsPerClient,
			minBookingNoticeHours,
			bookingWindowDays
		};

		// ---- client field headings ----
		const parsedHeadings = parseClientFieldHeadings(
			form.getAll('clientFieldHeadingId').map((v) => v.toString()),
			form.getAll('clientFieldHeadingLabel').map((v) => v.toString())
		);
		if ('error' in parsedHeadings) {
			return fail(400, { message: parsedHeadings.error });
		}

		// ---- portal "Pay now" (Razorpay) ----
		// Only honoured while Razorpay is connected. The switch isn't rendered
		// otherwise, so skipping the write keeps the saved choice through a lapsed
		// connection and stops 'automatic' being posted without one.
		const razorpayHealth = await connectionHealth(therapistId);
		let paymentMode: 'manual' | 'automatic' | null = null;
		if (razorpayHealth === 'connected' || razorpayHealth === 'expiring') {
			if (form.get('paymentModeAutomatic') === 'on') {
				paymentMode = 'automatic';
			} else {
				paymentMode = 'manual';
			}
		}

		// ---- manual payment details (QR image + bank text) ----
		const bankDetails = form.get('payBankDetails')?.toString().trim() || null;
		const removeQr = form.get('removePayQr') === 'on';
		const qrFile = form.get('payQrImage');
		let newQrFile: File | null = null;
		if (qrFile instanceof File && qrFile.size > 0) {
			// raster only — an SVG can carry script, and the stored content type is the browser's claim
			if (!QR_TYPES.includes(qrFile.type)) {
				return fail(400, {
					field: 'payQrImage',
					message: 'The QR code must be a PNG, JPEG, or WebP image'
				});
			}
			if (qrFile.size > MAX_QR_BYTES) {
				return fail(400, { field: 'payQrImage', message: 'The QR code image must be under 5 MB' });
			}
			newQrFile = qrFile;
		}

		// Upload before the transaction so a failed upload leaves the DB untouched;
		// the old object is removed only after the new key is committed.
		const current = await getManualPayDetails(therapistId);
		let qrKey = current.qrKey;
		if (newQrFile) {
			qrKey = `upi/${therapistId}/${randomUUID()}`;
			await putObject(qrKey, new Uint8Array(await newQrFile.arrayBuffer()), newQrFile.type);
		} else if (removeQr) {
			qrKey = null;
		}

		await db.transaction(async (tx) => {
			await updateReferralProfile(therapistId, referral, tx);
			await updateNotificationSettings(therapistId, notifications, tx);
			await updatePaymentSettings(therapistId, payments, tx);
			await updateBookingRules(therapistId, bookingRules, tx);
			await tx.update(therapist).set({ timezone: timezoneRaw }).where(eq(therapist.id, therapistId));
			await updateClientFieldHeadings(therapistId, parsedHeadings.headings, tx);
			if (paymentMode !== null) {
				await updatePaymentMode(therapistId, paymentMode, tx);
			}
			await updateManualPayDetails(therapistId, { qrKey, bankDetails }, tx);
		});

		if (current.qrKey && current.qrKey !== qrKey) {
			try {
				await deleteObject(current.qrKey);
			} catch (err) {
				// ponytail: an orphaned object is harmless, just log it
				logError('settings.payQr.delete', err, { therapistId, key: current.qrKey });
			}
		}

		return { saved: true };
	},

	// Disconnect Razorpay. Past payments keep their order ids; only new portal
	// checkouts stop. Reconnecting is the same authorize round-trip as the first
	// time — storeConnection upserts over the revoked row.
	disconnectRazorpay: async ({ locals }) => {
		await revokeConnection(locals.therapistId!);
		return redirect(303, '/settings?payments=disconnected');
	},

	// Turn on / make a new discovery-call link. Both replace any existing token, so the old
	// link stops working immediately. Separate from "save": these apply instantly.
	generateOutreach: async ({ locals }) => {
		await generateOutreachLink(locals.therapistId!);
	},

	disableOutreach: async ({ locals }) => {
		await disableOutreach(locals.therapistId!);
	},

	// Change password for a signed-in user who already has one. Errors use
	// passwordMessage (not message) so they show in the Account card, not the page banner.
	changePassword: async (event) => {
		const formData = await event.request.formData();
		const currentPassword = formData.get('currentPassword')?.toString() ?? '';
		const newPassword = formData.get('newPassword')?.toString() ?? '';
		const confirmPassword = formData.get('confirmPassword')?.toString() ?? '';

		if (!currentPassword) {
			return fail(400, { passwordMessage: 'Enter your current password.' });
		}
		if (!newPassword) {
			return fail(400, { passwordMessage: 'Enter a new password.' });
		}
		if (newPassword !== confirmPassword) {
			return fail(400, { passwordMessage: "Passwords don't match." });
		}

		try {
			// revokeOtherSessions signs out every other device; better-auth issues a
			// fresh session cookie for this one
			await auth.api.changePassword({
				body: { currentPassword, newPassword, revokeOtherSessions: true },
				headers: event.request.headers
			});
		} catch (error) {
			const failure = describeAuthError(
				'settings.changePassword',
				error,
				'Could not update your password. Please try again.'
			);
			return fail(failure.status, { passwordMessage: failure.message });
		}

		return { passwordChanged: true };
	},

	// Add a first password for a signed-in user who signed up with Google and has none.
	// Other devices stay signed in.
	setPassword: async (event) => {
		const formData = await event.request.formData();
		const newPassword = formData.get('newPassword')?.toString() ?? '';
		const confirmPassword = formData.get('confirmPassword')?.toString() ?? '';

		if (!newPassword) {
			return fail(400, { passwordMessage: 'Enter a new password.' });
		}
		if (newPassword !== confirmPassword) {
			return fail(400, { passwordMessage: "Passwords don't match." });
		}

		try {
			await auth.api.setPassword({
				body: { newPassword },
				headers: event.request.headers
			});
		} catch (error) {
			const failure = describeAuthError(
				'settings.setPassword',
				error,
				'Could not set your password. Please try again.'
			);
			return fail(failure.status, { passwordMessage: failure.message });
		}

		return { passwordSet: true };
	},

	connectGoogleCalendar: async (event) => {
		let url: string | undefined;
		try {
			const result = await auth.api.linkSocialAccount({
				body: {
					provider: 'google',
					callbackURL: '/settings',
					errorCallbackURL: '/settings',
					scopes: ['https://www.googleapis.com/auth/calendar.events']
				},
				headers: event.request.headers
			});
			url = result.url;
		} catch (err) {
			const failure = describeAuthError(
				'settings.googleCalendar.link',
				err,
				'Could not start the Google Calendar connection. Please try again.'
			);
			return fail(failure.status, { message: failure.message });
		}
		if (!url) {
			logError('settings.googleCalendar.link', new Error('linkSocialAccount returned no url'), {
				therapistId: event.locals.therapistId
			});
			return fail(500, { message: 'Could not start the Google Calendar connection. Please try again.' });
		}
		return redirect(302, url);
	}
};
