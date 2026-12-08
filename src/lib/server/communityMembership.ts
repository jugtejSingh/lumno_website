import { eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { therapist, therapistSettings } from '$lib/server/db/schema';

// Membership is therapistSettings.referralVisible, switched on and off in Settings.
// Settings refuses to turn it on without the fields in missingCommunityFields ($lib/community).
export async function isCommunityMember(therapistId: string): Promise<boolean> {
	const [row] = await db
		.select({ visible: therapistSettings.referralVisible })
		.from(therapistSettings)
		.where(eq(therapistSettings.therapistId, therapistId));
	return row?.visible ?? false;
}

// Same check by user id, for pages outside (app) where locals.therapistId isn't set.
// False for users with no therapist row (clients).
export async function isCommunityMemberByUserId(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ visible: therapistSettings.referralVisible })
		.from(therapist)
		.innerJoin(therapistSettings, eq(therapistSettings.therapistId, therapist.id))
		.where(eq(therapist.userId, userId));
	return row?.visible ?? false;
}

// For form actions and endpoints under /community: the layout redirect only covers page loads.
export async function requireCommunityMember(therapistId: string): Promise<void> {
	if (!(await isCommunityMember(therapistId))) {
		error(403, 'Join the community first');
	}
}
