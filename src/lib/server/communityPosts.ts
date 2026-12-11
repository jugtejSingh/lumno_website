import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityPost, communityPostMedia } from '$lib/server/db/community.schema';
import { signedUrl } from '$lib/server/storage';
import type { VerifiedMedia } from '$lib/server/communityMedia';
import type { LatestPost, LatestPostMedia } from '$lib/types/community';

// Reading and creating community posts. Design: docs/community_posts_schema.md.

const LATEST_POSTS_LIMIT = 20;

// Same limit as the community_post_body_length check in the database.
export const MAX_POST_BODY_LENGTH = 5000;

// Media for the given posts, grouped by post id, in display order, with signed S3 URLs.
async function loadMediaByPostId(postIds: number[]): Promise<Map<number, LatestPostMedia[]>> {
	const mediaByPostId = new Map<number, LatestPostMedia[]>();
	if (postIds.length === 0) {
		return mediaByPostId;
	}

	const mediaRows = await db
		.select({
			postId: communityPostMedia.postId,
			kind: communityPostMedia.kind,
			s3Key: communityPostMedia.s3Key
		})
		.from(communityPostMedia)
		.where(inArray(communityPostMedia.postId, postIds))
		.orderBy(asc(communityPostMedia.postId), asc(communityPostMedia.position));

	for (const mediaRow of mediaRows) {
		const url = await signedUrl(mediaRow.s3Key);
		const item: LatestPostMedia = { kind: mediaRow.kind, url };

		let mediaForPost = mediaByPostId.get(mediaRow.postId);
		if (!mediaForPost) {
			mediaForPost = [];
			mediaByPostId.set(mediaRow.postId, mediaForPost);
		}
		mediaForPost.push(item);
	}
	return mediaByPostId;
}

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

	const postIds: number[] = [];
	for (const row of rows) {
		postIds.push(row.id);
	}
	const mediaByPostId = await loadMediaByPostId(postIds);

	const posts: LatestPost[] = [];
	for (const row of rows) {
		posts.push({
			id: row.id,
			body: row.body,
			createdAt: row.createdAt,
			author: { name: row.authorName, slug: row.authorSlug },
			media: mediaByPostId.get(row.id) ?? []
		});
	}
	return posts;
}

// Post text as it arrives in a request. Returns the trimmed text ('' when it's missing or
// blank, which is fine for a media-only post), or null when it isn't a string or is too long.
// Line breaks inside the text are kept. Whether a post has text OR media is checked by the
// endpoint, since that needs both.
export function parsePostBody(raw: unknown): string | null {
	if (raw === undefined || raw === null) {
		return '';
	}
	if (typeof raw !== 'string') {
		return null;
	}
	const trimmed = raw.trim();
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

// A new main-feed post (not in a group) with its media, in one transaction: either the post
// and all its media are saved, or nothing is. body must have been through parsePostBody and
// media through verifyUploadedMedia. Throws a unique violation if a media key is already on
// another post. The author comes from the session, so it's returned as given.
export async function createPost(
	author: PostAuthor,
	body: string,
	media: VerifiedMedia[]
): Promise<LatestPost> {
	const inserted = await db.transaction(async (tx) => {
		const [postRow] = await tx
			.insert(communityPost)
			.values({ therapistId: author.therapistId, body })
			.returning({ id: communityPost.id, createdAt: communityPost.createdAt });

		if (media.length > 0) {
			const mediaRows = [];
			for (let position = 0; position < media.length; position++) {
				mediaRows.push({
					postId: postRow.id,
					kind: media[position].kind,
					s3Key: media[position].key,
					position
				});
			}
			await tx.insert(communityPostMedia).values(mediaRows);
		}
		return postRow;
	});

	const mediaByPostId = await loadMediaByPostId([inserted.id]);
	return {
		id: inserted.id,
		body,
		createdAt: inserted.createdAt,
		author: { name: author.name, slug: author.slug },
		media: mediaByPostId.get(inserted.id) ?? []
	};
}
