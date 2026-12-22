import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import {
	findGroupBySlug,
	deleteGroup,
	joinGroup,
	leaveGroup,
	updateGroupInfo,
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

// Reads a form field as text, or an empty string when it is missing or not text.
function readTextField(formData: FormData, fieldName: string): string {
	const value = formData.get(fieldName);
	return typeof value === 'string' ? value : '';
}

export const actions: Actions = {
	joinGroup: async (event) => runMembershipAction(event, joinGroup),
	leaveGroup: async (event) => runMembershipAction(event, leaveGroup),

	updateGroup: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawGroupId = readTextField(formData, 'groupId');
		const name = readTextField(formData, 'name');
		const description = readTextField(formData, 'description');
		const rules = readTextField(formData, 'rules');
		const tags = readTextField(formData, 'tags');

		const result = await updateGroupInfo(therapistId, rawGroupId, {
			name,
			description,
			rules,
			tags
		});
		if (!result.ok) {
			return fail(result.status, {
				updateGroupError: result.message,
				values: { name, description, rules, tags }
			});
		}

		return { updatedGroup: result.group };
	},

	deleteGroup: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawGroupId = readTextField(formData, 'groupId');

		const result = await deleteGroup(therapistId, rawGroupId);
		if (!result.ok) {
			return fail(result.status, { deleteGroupError: result.message });
		}

		redirect(303, '/community/groups');
	}
};
