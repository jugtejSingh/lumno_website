import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { findVisiblePost, parsePostId } from '$lib/server/communityLikes';
import { listComments } from '$lib/server/communityComments';

// GET /community/posts/<id>/comments
// A post's comments, newest first, for the comments box under a post. Plan:
// docs/community_post_comments_plan.md, flow 1. A read, so an endpoint rather than a form action.
export const GET: RequestHandler = async ({ locals, params }) => {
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

	const comments = await listComments(post.id, therapistId);
	return json(comments);
};
