import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import {
	findGroupBySlug,
	joinGroup,
	leaveGroup,
	type GroupMembershipActionResult
} from '$lib/server/communityGroups';
import { listGroupPosts } from '$lib/server/communityPosts';
import { buildFeedPosts } from '$lib/server/communityFeed';

export const load: PageServerLoad = async ({ parent, locals, params }) => {
	await parent();

	const group = await findGroupBySlug(locals.therapistId!, params.slug);
	if (!group) {
		error(404, 'Group not found');
	}

	const latestPosts = await listGroupPosts(group.id);
	const viewerSlug = locals.therapist!.slug;
	const posts = await buildFeedPosts(latestPosts, locals.therapistId!, viewerSlug);

	return { group, posts };
};

async function runMembershipAction(
	event: RequestEvent,
	handler: (therapistId: string, rawGroupId: string) => Promise<GroupMembershipActionResult>
) {
	const therapistId = event.locals.therapistId!;
	const formData = await event.request.formData();
	const rawGroupId = formData.get('groupId');
	const groupId = typeof rawGroupId === 'string' ? rawGroupId : '';

	const result = await handler(therapistId, groupId);
	if (!result.ok) {
		return fail(result.status, { groupMessage: result.message });
	}

	return {
		membership: {
			groupId: result.groupId,
			status: result.status,
			role: result.role,
			memberCount: result.memberCount
		}
	};
}

export const actions: Actions = {
	joinGroup: async (event) => runMembershipAction(event, joinGroup),
	leaveGroup: async (event) => runMembershipAction(event, leaveGroup)
};
