import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { findGroupBySlug } from '$lib/server/communityGroups';

export const load: PageServerLoad = async ({ parent, locals, params }) => {
	await parent();

	const group = await findGroupBySlug(locals.therapistId!, params.slug);
	if (!group) {
		error(404, 'Group not found');
	}

	return { group };
};
