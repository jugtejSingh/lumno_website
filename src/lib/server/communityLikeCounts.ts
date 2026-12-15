import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityPostLike } from '$lib/server/db/community.schema';
import type { PostLiker, PostLikersPage } from '$lib/types/community';

// Reading likes on community posts: the counts (flows 2 and 3) and who liked a post (flow 4).
// Plan: docs/community_post_likes_plan.md.
// Kept apart from communityLikes.ts, which imports the rate limiter (and its Redis client),
// so reading likes doesn't need it.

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

export const LIKERS_PAGE_SIZE = 20;

// The people who liked a post, newest first, LIKERS_PAGE_SIZE at a time, skipping the first
// `offset` (0, 20, 40, …). The caller checks the post is visible and that the viewer is its
// author. A like arriving while the owner pages through can repeat or skip one name; fine for now.
// TODO(blocks): when blocking is built, leave out people the post's author has blocked (and the
// other way round), the same rule findVisiblePost in communityLikes.ts gets.
export async function listPostLikers(postId: number, offset: number): Promise<PostLikersPage> {
	// one more than a page, to know whether there's more to show
	const rows = await db
		.select({
			name: user.name,
			slug: therapist.slug,
			likedAt: communityPostLike.createdAt
		})
		.from(communityPostLike)
		.innerJoin(therapist, eq(therapist.id, communityPostLike.therapistId))
		.innerJoin(user, eq(user.id, therapist.userId))
		.where(eq(communityPostLike.postId, postId))
		.orderBy(desc(communityPostLike.createdAt))
		.limit(LIKERS_PAGE_SIZE + 1)
		.offset(offset);

	const hasMore = rows.length > LIKERS_PAGE_SIZE;
	const pageRows = rows.slice(0, LIKERS_PAGE_SIZE);

	const likers: PostLiker[] = [];
	for (const row of pageRows) {
		likers.push({ name: row.name, slug: row.slug, likedAt: row.likedAt.toISOString() });
	}
	return { likers, hasMore };
}
