import { describe, it, expect, beforeEach } from 'vitest';

const { setProfileVisibility } = await import('$lib/server/profileAccess');
const { isCommunityMemberByUserId } = await import('$lib/server/communityMembership');
const { db } = await import('$lib/server/db');
const { therapistSettings } = await import('$lib/server/db/schema');
const { eq } = await import('drizzle-orm');
const { resetDb, mkTherapist, mkUser } = await import('./helpers');

beforeEach(async () => {
	await resetDb();
});

async function visibilityOf(therapistId: string) {
	const [row] = await db
		.select({ v: therapistSettings.profileVisibility })
		.from(therapistSettings)
		.where(eq(therapistSettings.therapistId, therapistId));
	return row.v;
}

describe('setProfileVisibility', () => {
	it('defaults to private and saves each setting', async () => {
		const t = await mkTherapist();
		expect(await visibilityOf(t.id)).toBe('private');

		await setProfileVisibility(t.id, 'public');
		expect(await visibilityOf(t.id)).toBe('public');

		await setProfileVisibility(t.id, 'therapists');
		expect(await visibilityOf(t.id)).toBe('therapists');
	});
});

describe('isCommunityMemberByUserId', () => {
	it('follows referralVisible, and is false for users without a therapist row', async () => {
		const t = await mkTherapist();
		expect(await isCommunityMemberByUserId(t.user.id)).toBe(false);

		await db
			.update(therapistSettings)
			.set({ referralVisible: true })
			.where(eq(therapistSettings.therapistId, t.id));
		expect(await isCommunityMemberByUserId(t.user.id)).toBe(true);

		const clientUser = await mkUser();
		expect(await isCommunityMemberByUserId(clientUser.id)).toBe(false);
	});
});
