import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { findVisiblePost, parsePostId } from '$lib/server/communityLikes';
import { listPostLikers } from '$lib/server/communityLikeCounts';
import type { PostLikersPage } from '$lib/types/community';

// The `offset` query value as a whole number, 0 when it's missing, or null when it isn't one.
function parseOffset(raw: string | null): number | null {
	if (raw === null) {
		return 0;
	}
	const isAllDigits = /^[0-9]+$/.test(raw);
	if (!isAllDigits) {
		return null;
	}
	const offset = Number(raw);
	if (!Number.isSafeInteger(offset)) {
		return null;
	}
	return offset;
}

// GET /community/posts/<id>/likes?offset=20
// Who liked a post, newest first, 20 at a time, for the "who liked this" modal. "Show more"
// asks again with offset 20, 40, …
// Only the post's author can see it. Anyone else gets the same 404 as a missing post, so the
// endpoint doesn't reveal whether the post has likes. Plan: docs/community_post_likes_plan.md,
// flow 4. A read, so an endpoint rather than a form action.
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

	const isOwnPost = post.authorTherapistId === therapistId;
	if (!isOwnPost) {
		error(404, 'Post not found');
	}

	const offset = parseOffset(url.searchParams.get('offset'));
	if (offset === null) {
		error(400, 'Invalid offset');
	}

	const page: PostLikersPage = await listPostLikers(post.id, offset);
	return json(page);
};
