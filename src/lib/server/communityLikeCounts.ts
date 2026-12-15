import { inArray, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityPostLike } from '$lib/server/db/community.schema';

// Reading like counts for community posts. Plan: docs/community_post_likes_plan.md, flow 2.
// Kept apart from communityLikes.ts, which imports the rate limiter (and its Redis client),
// so reading counts doesn't need it.

// How many likes each of the given posts has, by post id. Posts with no likes aren't in the
// map, so callers treat a missing id as 0. One query for all the posts; the table's primary
// key (post_id, therapist_id) covers it.
export async function countLikesByPostId(postIds: number[]): Promise<Map<number, number>> {
	const likeCountByPostId = new Map<number, number>();
	if (postIds.length === 0) {
		return likeCountByPostId;
	}

	const countRows = await db
		.select({
			postId: communityPostLike.postId,
			likeCount: sql<number>`count(*)::int`
		})
		.from(communityPostLike)
		.where(inArray(communityPostLike.postId, postIds))
		.groupBy(communityPostLike.postId);

	for (const countRow of countRows) {
		likeCountByPostId.set(countRow.postId, countRow.likeCount);
	}
	return likeCountByPostId;
}
