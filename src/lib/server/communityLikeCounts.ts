import { inArray, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityPostLike } from '$lib/server/db/community.schema';

// Reading like counts for community posts. Plan: docs/community_post_likes_plan.md, flows 2 and 3.
// Kept apart from communityLikes.ts, which imports the rate limiter (and its Redis client),
// so reading counts doesn't need it.

export type PostLikes = {
	// everyone's likes on the post
	likeCount: number;
	// whether the viewer is one of them (full heart) or not (empty heart)
	likedByMe: boolean;
};

// How many likes each of the given posts has, and whether the viewer liked it, by post id.
// Posts with no likes aren't in the map, so callers treat a missing id as 0 likes, not liked.
// One query for all the posts, so the count and the heart always agree; the table's primary
// key (post_id, therapist_id) covers it.
export async function countLikesByPostId(
	postIds: number[],
	viewerTherapistId: string
): Promise<Map<number, PostLikes>> {
	const likesByPostId = new Map<number, PostLikes>();
	if (postIds.length === 0) {
		return likesByPostId;
	}

	const countRows = await db
		.select({
			postId: communityPostLike.postId,
			// ::int so the driver returns a JS number; a plain count(*) is a bigint, which comes
			// back as a string and would make `likeCount += 1` give "31" instead of 4
			likeCount: sql<number>`count(*)::int`,
			// true when one of this post's likes is the viewer's
			likedByMe: sql<boolean>`bool_or(${communityPostLike.therapistId} = ${viewerTherapistId})`
		})
		.from(communityPostLike)
		.where(inArray(communityPostLike.postId, postIds))
		.groupBy(communityPostLike.postId);

	for (const countRow of countRows) {
		likesByPostId.set(countRow.postId, {
			likeCount: countRow.likeCount,
			likedByMe: countRow.likedByMe
		});
	}
	return likesByPostId;
}
