import type { PageServerLoad } from './$types';
import { getReferralProfile } from '$lib/server/referrals';
import { missingCommunityFields } from '$lib/community';

export const load: PageServerLoad = async ({ locals, parent }) => {
	await parent();
	const profile = await getReferralProfile(locals.therapistId!);
	return { missing: missingCommunityFields(profile) };
};
