import { and, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityGroup, communityPost, communityPostLike } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import { postGroupIsVisible } from '$lib/server/community/permissions';
import { communityLikeRatelimit } from '$lib/server/rateLimit';

// Liking and unliking community posts. Plan: docs/community_post_likes_plan.md.
// Authors can't like their own posts; setPostLike checks that, not the database.

export type VisiblePost = {
	id: number;
	authorTherapistId: string;
};

// The post when it exists and isn't deleted by its author or hidden by a moderator, else null.
// This is the one "can this viewer see this post" check for likes.
// TODO(blocks): when blocking is built, take the viewer's id and return null when the viewer
// and the author have blocked each other in either direction.
// Public groups: any community member can see their posts, unless the group is deleted or hidden.
export async function findVisiblePost(postId: number): Promise<VisiblePost | null> {
	const [row] = await db
		.select({ id: communityPost.id, authorTherapistId: communityPost.therapistId })
		.from(communityPost)
		.leftJoin(communityGroup, eq(communityGroup.id, communityPost.groupId))
		.where(
			and(
				eq(communityPost.id, postId),
				isNull(communityPost.deletedAt),
				isNull(communityPost.hiddenAt),
				postGroupIsVisible()
			)
		);
	return row ?? null;
}

// Saves the like. Liking a post you already like does nothing, so a double click or a retried
// request can't fail or create a second row.
export async function likePost(postId: number, therapistId: string): Promise<void> {
	await db.insert(communityPostLike).values({ postId, therapistId }).onConflictDoNothing();
}

// Removes the like. Unliking a post you never liked does nothing.
export async function unlikePost(postId: number, therapistId: string): Promise<void> {
	await db
		.delete(communityPostLike)
		.where(
			and(eq(communityPostLike.postId, postId), eq(communityPostLike.therapistId, therapistId))
		);
}

export type SetPostLikeResult =
	| { ok: true; liked: boolean }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

function refuse(status: 400 | 403 | 404 | 429, message: string): SetPostLikeResult {
	return { ok: false, status, message };
}

// Likes (liked = true) or unlikes (liked = false) a post for this therapist, after every check,
// in this order: community member (403), valid post id (400), visible post (404), not your own
// post, like only (400), rate limit (429). Likes and unlikes share one rate limit per therapist.
// Used by the `like` and `unlike` form actions on /community.
export async function setPostLike(
	therapistId: string,
	rawPostId: string,
	liked: boolean
): Promise<SetPostLikeResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuse(403, 'Join the community first');
	}

	const postId = parsePostId(rawPostId);
	if (postId === null) {
		return refuse(400, 'Invalid post id');
	}

	const post = await findVisiblePost(postId);
	if (post === null) {
		return refuse(404, 'Post not found');
	}

	const isOwnPost = post.authorTherapistId === therapistId;
	if (liked && isOwnPost) {
		return refuse(400, "You can't like your own post");
	}

	const { success: underRateLimit } = await communityLikeRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuse(429, "You're liking posts too quickly. Please wait a minute and try again.");
	}

	if (liked) {
		await likePost(post.id, therapistId);
	} else {
		await unlikePost(post.id, therapistId);
	}
	return { ok: true, liked };
}

// A post id from a URL, or null when it isn't a positive whole number.
export function parsePostId(raw: string): number | null {
	const isAllDigits = /^[0-9]+$/.test(raw);
	if (!isAllDigits) {
		return null;
	}
	const postId = Number(raw);
	if (!Number.isSafeInteger(postId) || postId <= 0) {
		return null;
	}
	return postId;
}
