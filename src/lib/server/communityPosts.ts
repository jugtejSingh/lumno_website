import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityPost } from '$lib/server/db/community.schema';
import type { LatestPost } from '$lib/types/community';

// Reading community posts. Design: docs/community_posts_schema.md.

const LATEST_POSTS_LIMIT = 20;

// Same limit as the community_post_body_length check in the database.
export const MAX_POST_BODY_LENGTH = 5000;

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

// Post text as it arrives in a request. Returns the trimmed text, or null when it isn't a
// string, is empty after trimming, or is too long. Line breaks inside the text are kept.
export function parsePostBody(raw: unknown): string | null {
	if (typeof raw !== 'string') {
		return null;
	}
	const trimmed = raw.trim();
	if (trimmed.length === 0) {
		return null;
	}
	if (trimmed.length > MAX_POST_BODY_LENGTH) {
		return null;
	}
	return trimmed;
}

export type PostAuthor = {
	therapistId: string;
	name: string;
	slug: string;
};

// A new main-feed post (not in a group). body must already have been through parsePostBody.
// The author comes from the session, so it's returned as given instead of read back.
export async function createPost(author: PostAuthor, body: string): Promise<LatestPost> {
	const [inserted] = await db
		.insert(communityPost)
		.values({ therapistId: author.therapistId, body })
		.returning({ id: communityPost.id, createdAt: communityPost.createdAt });

	return {
		id: inserted.id,
		body,
		createdAt: inserted.createdAt,
		author: { name: author.name, slug: author.slug }
	};
}
