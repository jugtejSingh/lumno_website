import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityPost } from '$lib/server/db/community.schema';
import type { LatestPost } from '$lib/types/community';

// Reading community posts. Design: docs/community_posts_schema.md.

const LATEST_POSTS_LIMIT = 20;

// The newest posts on the system, newest first. Leaves out posts the author deleted or a
// moderator hid.
export async function listLatestPosts(): Promise<LatestPost[]> {
	const rows = await db
		.select({
			id: communityPost.id,
			body: communityPost.body,
			createdAt: communityPost.createdAt,
			authorName: user.name,
			authorSlug: therapist.slug
		})
		.from(communityPost)
		.innerJoin(therapist, eq(therapist.id, communityPost.therapistId))
		.innerJoin(user, eq(user.id, therapist.userId))
		.where(and(isNull(communityPost.deletedAt), isNull(communityPost.hiddenAt)))
		.orderBy(desc(communityPost.id))
		.limit(LATEST_POSTS_LIMIT);

	const posts: LatestPost[] = [];
	for (const row of rows) {
		posts.push({
			id: row.id,
			body: row.body,
			createdAt: row.createdAt,
			author: { name: row.authorName, slug: row.authorSlug }
		});
	}
	return posts;
}
