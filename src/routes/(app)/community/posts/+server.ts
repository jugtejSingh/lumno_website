import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { listLatestPosts } from '$lib/server/communityPosts';

// GET /community/posts
// The newest posts on the system.
export const GET: RequestHandler = async ({ locals }) => {
	await requireCommunityMember(locals.therapistId!);

	const posts = await listLatestPosts();
	return json({ posts });
};
