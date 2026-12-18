import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityPost, communityPostMedia } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import { parsePostId } from '$lib/server/communityLikes';
import { communityPostEditRatelimit } from '$lib/server/rateLimit';
import { deleteObject, signedUrl } from '$lib/server/storage';
import { logError } from '$lib/server/log';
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
			editedAt: communityPost.editedAt,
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
			edited: row.editedAt !== null,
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
		edited: false,
		author: { name: author.name, slug: author.slug },
		media: mediaByPostId.get(inserted.id) ?? []
	};
}

export type DeletePostResult =
	{ ok: true } | { ok: false; status: 400 | 403 | 404; message: string };

function refuseDelete(status: 400 | 403 | 404, message: string): DeletePostResult {
	return { ok: false, status, message };
}

// Deletes one of your own posts for good, after every check, in this order: community member
// (403), valid post id (400), then one delete that only matches your own post (404 when it is
// missing or isn't yours, the same message, so it never reveals other people's posts). No
// visibility check: you can always remove your own post, even if a moderator hid it. Attached
// media rows, comments, likes and reports go with it (on delete cascade), and the S3 files are
// removed best-effort afterwards. Used by the `deletePost` form action.
export async function deletePost(
	therapistId: string,
	rawPostId: string
): Promise<DeletePostResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseDelete(403, 'Join the community first');
	}

	const postId = parsePostId(rawPostId);
	if (postId === null) {
		return refuseDelete(400, 'Invalid post id');
	}

	const deletedMediaKeys = await db.transaction(async (tx) => {
		const mediaRows = await tx
			.select({ s3Key: communityPostMedia.s3Key })
			.from(communityPostMedia)
			.innerJoin(communityPost, eq(communityPost.id, communityPostMedia.postId))
			.where(and(eq(communityPost.id, postId), eq(communityPost.therapistId, therapistId)));

		const deletedRows = await tx
			.delete(communityPost)
			.where(and(eq(communityPost.id, postId), eq(communityPost.therapistId, therapistId)))
			.returning({ id: communityPost.id });

		if (deletedRows.length === 0) {
			return null;
		}
		return mediaRows.map((row) => row.s3Key);
	});

	if (deletedMediaKeys === null) {
		return refuseDelete(404, 'Post not found');
	}

	for (const key of deletedMediaKeys) {
		try {
			await deleteObject(key);
		} catch (err) {
			// An orphaned S3 object is unreachable once its post row is gone; log and move on.
			logError('communityPosts.delete', err, { postId, key });
		}
	}

	return { ok: true };
}

export type EditPostResult =
	| { ok: true; id: number; body: string; editedAt: string }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

function refuseEdit(status: 400 | 403 | 404 | 429, message: string): EditPostResult {
	return { ok: false, status, message };
}

function checkEditedPostBody(rawBody: unknown): { body: string } | { message: string } {
	if (typeof rawBody !== 'string') {
		return { message: `Post text can be at most ${MAX_POST_BODY_LENGTH} characters` };
	}
	const body = rawBody.trim();
	if (body.length > MAX_POST_BODY_LENGTH) {
		return { message: `Post text can be at most ${MAX_POST_BODY_LENGTH} characters` };
	}
	// Postgres text columns reject NUL, which would otherwise surface as a 500
	if (body.includes('\u0000')) {
		return { message: "Your post contains a character that can't be saved" };
	}
	return { body };
}

// Changes the text of one of your own posts, after every check, in this order: community member
// (403), valid post id (400), body up to 5000 characters once trimmed with no NUL character (400),
// rate limit (429), then a transaction matching your own non-deleted, non-hidden post (404 when
// missing, deleted, hidden or not yours, so it never reveals other people's posts). Empty text is
// allowed only when the post has attached media (400 otherwise). Sets edited_at so the page can
// show "edited". Used by the `editPost` form action.
export async function editPost(
	therapistId: string,
	rawPostId: string,
	rawBody: unknown
): Promise<EditPostResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseEdit(403, 'Join the community first');
	}

	const postId = parsePostId(rawPostId);
	if (postId === null) {
		return refuseEdit(400, 'Invalid post id');
	}

	const bodyCheck = checkEditedPostBody(rawBody);
	if ('message' in bodyCheck) {
		return refuseEdit(400, bodyCheck.message);
	}
	const { body } = bodyCheck;

	const { success: underRateLimit } = await communityPostEditRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuseEdit(429, "You're editing too quickly. Please wait a minute and try again.");
	}

	const txResult = await db.transaction(async (tx) => {
		const ownVisiblePost = and(
			eq(communityPost.id, postId),
			eq(communityPost.therapistId, therapistId),
			isNull(communityPost.deletedAt),
			isNull(communityPost.hiddenAt)
		);

		if (body === '') {
			const [post] = await tx
				.select({ id: communityPost.id })
				.from(communityPost)
				.where(ownVisiblePost);
			if (!post) {
				return { status: 404 as const };
			}
			const mediaRows = await tx
				.select({ id: communityPostMedia.id })
				.from(communityPostMedia)
				.where(eq(communityPostMedia.postId, postId))
				.limit(1);
			if (mediaRows.length === 0) {
				return { status: 400 as const };
			}
		}

		const now = new Date();
		const updatedRows = await tx
			.update(communityPost)
			.set({ body, editedAt: now, updatedAt: now })
			.where(ownVisiblePost)
			.returning({ body: communityPost.body, editedAt: communityPost.editedAt });
		if (updatedRows.length === 0) {
			return { status: 404 as const };
		}
		return { status: 200 as const, row: updatedRows[0] };
	});

	if (txResult.status === 404) {
		return refuseEdit(404, 'Post not found');
	}
	if (txResult.status === 400) {
		return refuseEdit(400, 'Add some text before saving');
	}

	return {
		ok: true,
		id: postId,
		body: txResult.row.body,
		editedAt: txResult.row.editedAt!.toISOString()
	};
}
