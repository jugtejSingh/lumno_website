import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import {
	findVisiblePost,
	likePost,
	parsePostId,
	unlikePost,
	type VisiblePost
} from '$lib/server/communityLikes';
import { communityLikeRatelimit } from '$lib/server/rateLimit';

// Like and unlike a community post. Plan: docs/community_post_likes_plan.md.
// Both are idempotent: liking twice or unliking a post you never liked is fine, so a double
// click or a retried request can't flip the like the wrong way.

// The visible post the URL points at, or a 400 / 404.
async function loadPostFromUrl(rawPostId: string): Promise<VisiblePost> {
	const postId = parsePostId(rawPostId);
	if (postId === null) {
		error(400, 'Invalid post id');
	}

	const post = await findVisiblePost(postId);
	if (post === null) {
		error(404, 'Post not found');
	}
	return post;
}

// Likes and unlikes share one limit per therapist.
async function enforceLikeRateLimit(therapistId: string): Promise<void> {
	const { success } = await communityLikeRatelimit.limit(therapistId);
	if (!success) {
		error(429, "You're liking posts too quickly. Please wait a minute and try again.");
	}
}

// PUT /community/posts/<postId>/like
// Likes the post. 400 on your own post. Returns { liked: true }.
export const PUT: RequestHandler = async ({ locals, params }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	const post = await loadPostFromUrl(params.postId);
	if (post.authorTherapistId === therapistId) {
		error(400, "You can't like your own post");
	}

	await enforceLikeRateLimit(therapistId);

	await likePost(post.id, therapistId);
	return json({ liked: true });
};

// DELETE /community/posts/<postId>/like
// Removes your like. Returns { liked: false }.
export const DELETE: RequestHandler = async ({ locals, params }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	const post = await loadPostFromUrl(params.postId);

	await enforceLikeRateLimit(therapistId);

	await unlikePost(post.id, therapistId);
	return json({ liked: false });
};
