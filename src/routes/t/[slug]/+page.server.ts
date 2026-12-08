import { eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';

// One profile page per therapist, outside (app) so it can be public later.
// No visibility setting is stored yet, so every profile is treated as private: only the
// owner can open it. Unknown slug and "not allowed" return the same 404 on purpose.
export const load: PageServerLoad = async ({ params, locals }) => {
	const [row] = await db
		.select({
			userId: therapist.userId,
			name: user.name,
			bio: therapist.bio,
			tags: therapist.tags,
			location: therapist.location,
			sessionFormat: therapist.sessionFormat
		})
		.from(therapist)
		.innerJoin(user, eq(therapist.userId, user.id))
		.where(eq(therapist.slug, params.slug));

	const isOwner = row !== undefined && locals.user?.id === row.userId;
	if (!row || !isOwner) {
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
		isOwner
	};
};
