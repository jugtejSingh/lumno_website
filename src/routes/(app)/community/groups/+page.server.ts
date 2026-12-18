import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createGroup, joinGroup, listCommunityGroupsDirectory } from '$lib/server/communityGroups';

function readTextField(formData: FormData, fieldName: string): string {
	const value = formData.get(fieldName);
	return typeof value === 'string' ? value : '';
}

export const load: PageServerLoad = async ({ parent, locals }) => {
	await parent();
	return listCommunityGroupsDirectory(locals.therapistId!);
};

export const actions: Actions = {
	createGroup: async ({ locals, request }) => {
		const therapistId = locals.therapistId!;
		const formData = await request.formData();
		const name = readTextField(formData, 'name');
		const description = readTextField(formData, 'description');
		const rules = readTextField(formData, 'rules');
		const tags = readTextField(formData, 'tags');

		const result = await createGroup(therapistId, { name, description, rules, tags });
		if (!result.ok) {
			return fail(result.status, {
				createGroupError: result.message,
				values: { name, description, rules, tags }
			});
		}

		redirect(303, `/community/g/${result.group.slug}`);
	},
	joinGroup: async ({ locals, request }) => {
		const therapistId = locals.therapistId!;
		const formData = await request.formData();
		const rawGroupId = readTextField(formData, 'groupId');

		const result = await joinGroup(therapistId, rawGroupId);
		if (!result.ok) {
			return fail(result.status, { joinGroupError: result.message });
		}

		return {
			joinedGroup: {
				groupId: result.groupId,
				status: result.status,
				role: result.role,
				memberCount: result.memberCount
			}
		};
	}
};
