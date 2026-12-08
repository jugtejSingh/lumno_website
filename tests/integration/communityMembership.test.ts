import { describe, it, expect, beforeEach } from 'vitest';

const { isCommunityMember, requireCommunityMember } =
	await import('$lib/server/communityMembership');
const { db } = await import('$lib/server/db');
const { therapistSettings } = await import('$lib/server/db/schema');
const { eq } = await import('drizzle-orm');
const { resetDb, mkTherapist } = await import('./helpers');

beforeEach(async () => {
	await resetDb();
});

async function setVisible(therapistId: string, visible: boolean) {
	await db
		.update(therapistSettings)
		.set({ referralVisible: visible })
		.where(eq(therapistSettings.therapistId, therapistId));
}

describe('community membership', () => {
	it('is off for a new therapist', async () => {
		const t = await mkTherapist();
		expect(await isCommunityMember(t.id)).toBe(false);
		await expect(requireCommunityMember(t.id)).rejects.toMatchObject({ status: 403 });
	});

	it('follows referralVisible on and off', async () => {
		const t = await mkTherapist();

		await setVisible(t.id, true);
		expect(await isCommunityMember(t.id)).toBe(true);
		await expect(requireCommunityMember(t.id)).resolves.toBeUndefined();

		await setVisible(t.id, false);
		expect(await isCommunityMember(t.id)).toBe(false);
	});
});
