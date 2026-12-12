import { and, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityPost, communityPostLike } from '$lib/server/db/community.schema';

// Liking and unliking community posts. Plan: docs/community_post_likes_plan.md.
// Authors can't like their own posts; the endpoint checks that, not the database.

export type VisiblePost = {
	id: number;
	authorTherapistId: string;
};

// The post when it exists and isn't deleted by its author or hidden by a moderator, else null.
// This is the one "can this viewer see this post" check for likes.
// TODO(blocks): when blocking is built, take the viewer's id and return null when the viewer
// and the author have blocked each other in either direction.
// TODO(groups): group posts aren't shown anywhere yet. Once they are, a viewer who isn't an
// active member of the post's group must get null here too, or they could like a group post by
// guessing its id.
export async function findVisiblePost(postId: number): Promise<VisiblePost | null> {
	const [row] = await db
		.select({ id: communityPost.id, authorTherapistId: communityPost.therapistId })
		.from(communityPost)
		.where(
			and(
				eq(communityPost.id, postId),
				isNull(communityPost.deletedAt),
				isNull(communityPost.hiddenAt)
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
