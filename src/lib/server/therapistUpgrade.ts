import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user, verification } from '$lib/server/db/schema';
import { createTherapistProfile } from '$lib/server/therapistProfile';
import { sendEmail, wrapEmail } from '$lib/server/email';
import { normalizeEmail } from '$lib/normalizeEmail';

const UPGRADE_TTL_MS = 24 * 60 * 60 * 1000;
const IDENTIFIER_PREFIX = 'become-therapist:';

type PendingUpgrade = {
	userId: string;
	name: string;
};

function buildUpgradeUrl(origin: string, token: string) {
	return `${origin}/login/become-therapist/${token}`;
}

async function sendUpgradeEmail(email: string, url: string) {
	await sendEmail(
		email,
		'Set up your practitioner practice',
		wrapEmail({
			heading: 'Set up your practitioner practice',
			bodyHtml: `<p>Someone asked to add a practitioner practice to your Lumno account. If this was you, click the button below to finish setting it up.</p>`,
			cta: { text: 'Set up practice', url },
			footerNote: "If this wasn't you, ignore this email — nothing will change."
		}),
		{ text: `Set up your practitioner practice on Lumno:\n${url}` }
	);
}

// Called when signUpEmail's anti-enumeration path fires: the email already has
// an account, so better-auth returned a synthetic, unpersisted user instead of
// creating one. Rather than crash on that, offer to attach a bare therapist
// profile to the real existing account — gated by clicking the emailed link,
// so we don't silently repurpose someone else's account from a public form.
// Bio/photo/tags/etc. are filled in later via settings; name is the one field
// worth capturing now since they may have registered as a client with none.
export async function requestTherapistUpgrade(email: string, name: string, origin: string) {
	// better-auth stores login emails in lowercase, so a typed `Sam@gmail.com` must be
	// lowercased to find the `sam@gmail.com` account
	const loginEmail = normalizeEmail(email);
	const [existingUser] = await db.select().from(user).where(eq(user.email, loginEmail));
	if (!existingUser) return;

	const [existingTherapist] = await db
		.select({ id: therapist.id })
		.from(therapist)
		.where(eq(therapist.userId, existingUser.id));
	if (existingTherapist) return;

	const token = randomUUID();
	const payload: PendingUpgrade = { userId: existingUser.id, name };
	await db.insert(verification).values({
		id: randomUUID(),
		identifier: IDENTIFIER_PREFIX + token,
		value: JSON.stringify(payload),
		expiresAt: new Date(Date.now() + UPGRADE_TTL_MS)
	});

	await sendUpgradeEmail(email, buildUpgradeUrl(origin, token));
}

export async function isValidUpgradeToken(token: string) {
	const [row] = await db
		.select({ expiresAt: verification.expiresAt })
		.from(verification)
		.where(eq(verification.identifier, IDENTIFIER_PREFIX + token));
	return Boolean(row) && row.expiresAt > new Date();
}

export async function completeTherapistUpgrade(token: string) {
	const [row] = await db
		.select()
		.from(verification)
		.where(eq(verification.identifier, IDENTIFIER_PREFIX + token));
	if (!row || row.expiresAt < new Date()) return { error: 'invalid' as const };

	await db.delete(verification).where(eq(verification.identifier, IDENTIFIER_PREFIX + token));

	const { userId, name } = JSON.parse(row.value) as PendingUpgrade;
	const [existingTherapist] = await db
		.select({ id: therapist.id })
		.from(therapist)
		.where(eq(therapist.userId, userId));
	if (existingTherapist) return { error: 'already_therapist' as const };

	if (name) {
		await db.update(user).set({ name }).where(eq(user.id, userId));
	}

	try {
		await createTherapistProfile(userId);
	} catch (err) {
		// therapist.userId is unique — a concurrent completion of the same link
		// can pass the existingTherapist check above before either insert
		// commits, so the loser hits a unique-violation here instead of a
		// pre-existing row. Treat that the same as the already_therapist case.
		if (err instanceof Error && 'code' in err && err.code === '23505') {
			return { error: 'already_therapist' as const };
		}
		throw err;
	}

	return { success: true as const };
}
