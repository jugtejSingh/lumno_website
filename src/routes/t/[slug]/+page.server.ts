import { eq } from 'drizzle-orm';
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { therapist, therapistSettings, user } from '$lib/server/db/schema';
import { isCommunityMemberByUserId } from '$lib/server/communityMembership';
import { setProfileVisibility } from '$lib/server/profileAccess';
import { canViewProfile, isProfileVisibility } from '$lib/profileAccess';

// One profile page per therapist, outside (app) so a public one opens without logging in.
// Unknown slug and "not allowed to see it" return the same 404 on purpose, so the URL can't
// be used to check whether someone has an account.

async function findProfile(slug: string) {
	const [row] = await db
		.select({
			therapistId: therapist.id,
			userId: therapist.userId,
			name: user.name,
			bio: therapist.bio,
			tags: therapist.tags,
			location: therapist.location,
			sessionFormat: therapist.sessionFormat,
			visibility: therapistSettings.profileVisibility
		})
		.from(therapist)
		.innerJoin(user, eq(therapist.userId, user.id))
		.leftJoin(therapistSettings, eq(therapistSettings.therapistId, therapist.id))
		.where(eq(therapist.slug, slug));
	return row;
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const row = await findProfile(params.slug);
	if (!row) {
		error(404, 'Page not found');
	}

	const visibility = row.visibility ?? 'private';
	const isOwner = locals.user?.id === row.userId;
	// only worth a query when membership is what decides it
	let isCommunityMember = false;
	if (!isOwner && visibility === 'therapists' && locals.user) {
		isCommunityMember = await isCommunityMemberByUserId(locals.user.id);
	}
	if (!canViewProfile(visibility, { isOwner, isCommunityMember })) {
		error(404, 'Page not found');
	}

	return {
		profile: {
			name: row.name,
			bio: row.bio ?? '',
			tags: row.tags,
			location: row.location,
			sessionFormat: row.sessionFormat
		},
		isOwner,
		visibility
	};
};

export const actions: Actions = {
	setVisibility: async ({ params, locals, request }) => {
		const row = await findProfile(params.slug);
		// same 404 as the page for anyone who isn't the owner
		if (!row || !locals.user || locals.user.id !== row.userId) {
			error(404, 'Page not found');
		}
		const value = (await request.formData()).get('visibility')?.toString() ?? '';
		if (!isProfileVisibility(value)) {
			return fail(400, { message: 'Pick who can see your profile' });
		}
		await setProfileVisibility(row.therapistId, value);
		return { saved: true };
	}
};
