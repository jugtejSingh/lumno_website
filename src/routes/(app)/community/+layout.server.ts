import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { isCommunityMember } from '$lib/server/communityMembership';

// The whole Community tab is members-only (referralVisible on). Non-members only get the join
// page, which sends them to Settings. Form actions don't run this load, so they must call
// requireCommunityMember themselves.
export const load: LayoutServerLoad = async ({ locals, url }) => {
	const isMember = await isCommunityMember(locals.therapistId!);
	const onJoinPage = url.pathname === '/community/join';

	if (!isMember && !onJoinPage) {
		redirect(303, '/community/join');
	}
	if (isMember && onJoinPage) {
		redirect(303, '/community');
	}
	return { isMember };
};
