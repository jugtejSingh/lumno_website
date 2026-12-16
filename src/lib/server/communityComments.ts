import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityComment } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import { findVisiblePost, parsePostId } from '$lib/server/communityLikes';
import { communityCommentRatelimit } from '$lib/server/rateLimit';
import type { PostComment } from '$lib/types/community';

// Writing and reading comments on community posts. Plan: docs/community_post_comments_plan.md.
// Flow 1 only has top-level comments (parentCommentId null).

const MAX_COMMENT_LENGTH = 2000;

export type AddCommentResult =
	| { ok: true; comment: PostComment }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

// Postgres text columns reject NUL, which would otherwise surface as a 500
function containsNulCharacter(text: string): boolean {
	return text.includes('\u0000');
}

function refuse(status: 400 | 403 | 404 | 429, message: string): AddCommentResult {
	return { ok: false, status, message };
}

// Saves a top-level comment, after every check, in this order: community member (403), valid
// post id (400), visible post (404), body 1 to 2000 characters once trimmed (400), no NUL character
// (400), rate limit (429). Used by the `comment` form action on /community.
export async function addComment(
	therapistId: string,
	rawPostId: string,
	rawBody: string
): Promise<AddCommentResult> {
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

	const body = rawBody.trim();
	if (body.length === 0) {
		return refuse(400, 'Write something before posting your comment');
	}
	if (body.length > MAX_COMMENT_LENGTH) {
		return refuse(400, `Comments can be at most ${MAX_COMMENT_LENGTH} characters`);
	}
	if (containsNulCharacter(body)) {
		return refuse(400, "Your comment contains a character that can't be saved");
	}

	const { success: underRateLimit } = await communityCommentRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuse(429, "You're commenting too quickly. Please wait a minute and try again.");
	}

	const [saved] = await db
		.insert(communityComment)
		.values({ postId: post.id, commenterId: therapistId, parentCommentId: null, body })
		.returning({ id: communityComment.id, createdAt: communityComment.createdAt });

	// the commenter's name and slug, for the comment as the page shows it
	const [commenter] = await db
		.select({ name: user.name, slug: therapist.slug })
		.from(therapist)
		.innerJoin(user, eq(user.id, therapist.userId))
		.where(eq(therapist.id, therapistId));

	const comment: PostComment = {
		id: saved.id,
		name: commenter.name,
		slug: commenter.slug,
		body,
		createdAt: saved.createdAt.toISOString(),
		isMine: true
	};
	return { ok: true, comment };
}

// A post's comments that aren't deleted or hidden, newest first, each marked with whether the
// viewer wrote it. The caller checks the post is visible and the viewer is a member.
// TODO(blocks): when blocking is built, leave out comments from people the viewer has blocked (and the other way round), the same rule findVisiblePost in communityLikes.ts gets.
export async function listComments(
	postId: number,
	viewerTherapistId: string
): Promise<PostComment[]> {
	const rows = await db
		.select({
			id: communityComment.id,
			name: user.name,
			slug: therapist.slug,
			body: communityComment.body,
			createdAt: communityComment.createdAt,
			commenterId: communityComment.commenterId
		})
		.from(communityComment)
		.innerJoin(therapist, eq(therapist.id, communityComment.commenterId))
		.innerJoin(user, eq(user.id, therapist.userId))
		.where(
			and(
				eq(communityComment.postId, postId),
				isNull(communityComment.deletedAt),
				isNull(communityComment.hiddenAt)
			)
		)
		.orderBy(desc(communityComment.createdAt));

	const comments: PostComment[] = [];
	for (const row of rows) {
		comments.push({
			id: row.id,
			name: row.name,
			slug: row.slug,
			body: row.body,
			createdAt: row.createdAt.toISOString(),
			isMine: row.commenterId === viewerTherapistId
		});
	}
	return comments;
}

export type DeleteCommentResult =
	{ ok: true } | { ok: false; status: 400 | 403 | 404; message: string };

function refuseDelete(status: 400 | 403 | 404, message: string): DeleteCommentResult {
	return { ok: false, status, message };
}

// Deletes one of your own comments for good, after every check, in this order: community member
// (403), valid comment id (400), then one delete that only matches your own comment (404 when it
// is missing or isn't yours, the same message, so it never reveals other people's comments). No
// visibility check: you can always remove your own comment, even if it or its post is hidden.
// Replies, likes and reports on it go with it (on delete cascade). Used by the `deleteComment`
// form action.
export async function deleteComment(
	therapistId: string,
	rawCommentId: string
): Promise<DeleteCommentResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseDelete(403, 'Join the community first');
	}

	// comment ids follow the same rules as post ids
	const commentId = parsePostId(rawCommentId);
	if (commentId === null) {
		return refuseDelete(400, 'Invalid comment id');
	}

	const deletedRows = await db
		.delete(communityComment)
		.where(and(eq(communityComment.id, commentId), eq(communityComment.commenterId, therapistId)))
		.returning({ id: communityComment.id });
	if (deletedRows.length === 0) {
		return refuseDelete(404, 'Comment not found');
	}

	return { ok: true };
}
