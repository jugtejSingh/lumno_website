import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { findVisiblePost, parsePostId } from '$lib/server/communityLikes';
import { listComments } from '$lib/server/communityComments';

// GET /community/posts/<id>/comments
// A page of a post's comments, newest first, for the comments box under a post. Plan:
// docs/community_post_comments_plan.md, flows 1 and 4. A read, so an endpoint rather than a form action.
// Optional ?beforeId=<comment id> asks for the page of comments older than that one; without them it is the newest page. Answers { comments, hasMore }.
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	const postId = parsePostId(params.postId);
	if (postId === null) {
		error(400, 'Invalid post id');
	}

	const post = await findVisiblePost(postId);
	if (post === null) {
		error(404, 'Post not found');
	}

	const rawBeforeId = url.searchParams.get('beforeId');

	let beforeId: number | undefined = undefined;
	if (rawBeforeId !== null) {
		const parsedBeforeId = parsePostId(rawBeforeId);
		if (parsedBeforeId === null) {
			error(400, 'Invalid page');
		}
		beforeId = parsedBeforeId;
	}

	const page = await listComments(post.id, therapistId, beforeId);
	return json(page);
};
