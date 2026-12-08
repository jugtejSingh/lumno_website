import { db } from '$lib/server/db';
import { therapistSettings } from '$lib/server/db/schema';
import type { ProfileVisibility } from '$lib/profileAccess';

export async function setProfileVisibility(
	therapistId: string,
	visibility: ProfileVisibility
): Promise<void> {
	await db
		.insert(therapistSettings)
		.values({ therapistId, profileVisibility: visibility })
		.onConflictDoUpdate({
			target: therapistSettings.therapistId,
			set: { profileVisibility: visibility }
		});
}
