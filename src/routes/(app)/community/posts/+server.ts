import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import {
	MAX_POST_BODY_LENGTH,
	createPost,
	listLatestPosts,
	parsePostBody
} from '$lib/server/communityPosts';
import { communityPostRatelimit } from '$lib/server/rateLimit';

// GET /community/posts
// The newest posts on the system.
export const GET: RequestHandler = async ({ locals }) => {
	await requireCommunityMember(locals.therapistId!);

	const posts = await listLatestPosts();
	return json({ posts });
};

// POST /community/posts   { "body": "..." }
// Creates a text post in the main feed. Returns 201 { post }.
// Validation runs before the limiter so a bad request doesn't use up the hour's posts.
export const POST: RequestHandler = async ({ locals, request }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	let requestBody: unknown;
	try {
		requestBody = await request.json();
	} catch {
		error(400, 'Invalid JSON body');
	}
	if (requestBody === null || typeof requestBody !== 'object') {
		error(400, 'Invalid JSON body');
	}

	const rawPostText = (requestBody as Record<string, unknown>).body;
	const postText = parsePostBody(rawPostText);
	if (postText === null) {
		error(400, `Post text must be between 1 and ${MAX_POST_BODY_LENGTH} characters`);
	}

	const { success } = await communityPostRatelimit.limit(therapistId);
	if (!success) {
		error(429, "You've posted a lot in the last hour. Please try again later.");
	}

	const author = {
		therapistId,
		name: locals.user!.name,
		slug: locals.therapist!.slug
	};
	const post = await createPost(author, postText);
	return json({ post }, { status: 201 });
};
