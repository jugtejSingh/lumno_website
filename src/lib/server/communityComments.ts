import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { therapist, user } from '$lib/server/db/schema';
import { communityComment } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import { findVisiblePost, parsePostId } from '$lib/server/communityLikes';
import { communityCommentEditRatelimit, communityCommentRatelimit } from '$lib/server/rateLimit';
import type { PostComment, PostCommentThread } from '$lib/types/community';

// Writing and reading comments on community posts. Plan: docs/community_post_comments_plan.md.
// Comments are one level deep: a top-level comment (parentCommentId null) and its replies.

const MAX_COMMENT_LENGTH = 2000;

export type AddCommentResult =
	| { ok: true; comment: PostComment }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

// Postgres text columns reject NUL, which would otherwise surface as a 500
function containsNulCharacter(text: string): boolean {
	return text.includes('\u0000');
}

// Returns why a comment body can't be saved (trimmed length 1 to 2000, no NUL character), or null
// when it is fine. Used by addComment and editComment.
function checkCommentBody(rawBody: string): string | null {
	const body = rawBody.trim();
	if (body.length === 0) {
		return 'Write something before posting your comment';
	}
	if (body.length > MAX_COMMENT_LENGTH) {
		return `Comments can be at most ${MAX_COMMENT_LENGTH} characters`;
	}
	if (containsNulCharacter(body)) {
		return "Your comment contains a character that can't be saved";
	}
	return null;
}

function refuse(status: 400 | 403 | 404 | 429, message: string): AddCommentResult {
	return { ok: false, status, message };
}

// Saves a comment, or a reply when rawParentCommentId is given ('' or undefined = top-level), after
// every check, in this order: community member (403), valid post id (400), visible post (404), then
// for a reply: valid parent id (400), parent exists, isn't hidden and is on this post (404), parent
// isn't itself a reply (400); then body 1 to 2000 characters once trimmed (400), no NUL character
// (400), rate limit (429). Used by the `comment` form action on /community.
export async function addComment(
	therapistId: string,
	rawPostId: string,
	rawBody: string,
	rawParentCommentId?: string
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

	let parentCommentId: number | null = null;
	if (rawParentCommentId !== undefined && rawParentCommentId !== '') {
		// comment ids follow the same rules as post ids
		const parsedParentId = parsePostId(rawParentCommentId);
		if (parsedParentId === null) {
			return refuse(400, 'Invalid comment id');
		}

		const [parent] = await db
			.select({
				id: communityComment.id,
				postId: communityComment.postId,
				parentCommentId: communityComment.parentCommentId
			})
			.from(communityComment)
			.where(
				and(
					eq(communityComment.id, parsedParentId),
					isNull(communityComment.hiddenAt),
					isNull(communityComment.deletedAt)
				)
			);
		if (parent === undefined || parent.postId !== post.id) {
			return refuse(404, 'Comment not found');
		}
		if (parent.parentCommentId !== null) {
			return refuse(400, 'You can only reply to a comment');
		}
		parentCommentId = parent.id;
	}

	const bodyProblem = checkCommentBody(rawBody);
	if (bodyProblem !== null) {
		return refuse(400, bodyProblem);
	}
	const body = rawBody.trim();

	const { success: underRateLimit } = await communityCommentRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuse(429, "You're commenting too quickly. Please wait a minute and try again.");
	}

	const [saved] = await db
		.insert(communityComment)
		.values({ postId: post.id, commenterId: therapistId, parentCommentId, body })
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
		isMine: true,
		edited: false
	};
	return { ok: true, comment };
}

// A post's comments that aren't deleted or hidden: top-level comments newest first, each with its
// replies oldest first, and each marked with whether the viewer wrote it. A reply whose top comment
// is hidden or deleted is left out. The caller checks the post is visible and the viewer is a member.
// TODO(blocks): when blocking is built, leave out comments from people the viewer has blocked (and the other way round), the same rule findVisiblePost in communityLikes.ts gets.
export async function listComments(
	postId: number,
	viewerTherapistId: string
): Promise<PostCommentThread[]> {
	const rows = await db
		.select({
			id: communityComment.id,
			parentCommentId: communityComment.parentCommentId,
			name: user.name,
			slug: therapist.slug,
			body: communityComment.body,
			createdAt: communityComment.createdAt,
			commenterId: communityComment.commenterId,
			editedAt: communityComment.editedAt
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
		.orderBy(asc(communityComment.createdAt));

	// oldest first, so a top-level comment is always seen before its replies
	const threadsById = new Map<number, PostCommentThread>();
	const threads: PostCommentThread[] = [];
	for (const row of rows) {
		const comment: PostComment = {
			id: row.id,
			name: row.name,
			slug: row.slug,
			body: row.body,
			createdAt: row.createdAt.toISOString(),
			isMine: row.commenterId === viewerTherapistId,
			edited: row.editedAt !== null
		};

		if (row.parentCommentId === null) {
			const thread: PostCommentThread = { ...comment, replies: [] };
			threadsById.set(thread.id, thread);
			threads.push(thread);
			continue;
		}

		const parentThread = threadsById.get(row.parentCommentId);
		if (parentThread !== undefined) {
			parentThread.replies.push(comment);
		}
	}

	// top-level comments newest first
	threads.reverse();
	return threads;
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

export type EditCommentResult =
	| { ok: true; id: number; body: string; editedAt: string }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

function refuseEdit(status: 400 | 403 | 404 | 429, message: string): EditCommentResult {
	return { ok: false, status, message };
}

// Changes the text of one of your own comments, after every check, in this order: community member
// (403), valid comment id (400), body 1 to 2000 characters once trimmed with no NUL character (400),
// rate limit (429), then one update that only matches your own comment that isn't hidden (404 when
// it is missing, hidden or isn't yours, the same message, so it never reveals other people's
// comments). Sets edited_at so the page can show "edited". Used by the `editComment` form action.
export async function editComment(
	therapistId: string,
	rawCommentId: string,
	rawBody: string
): Promise<EditCommentResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseEdit(403, 'Join the community first');
	}

	// comment ids follow the same rules as post ids
	const commentId = parsePostId(rawCommentId);
	if (commentId === null) {
		return refuseEdit(400, 'Invalid comment id');
	}

	const bodyProblem = checkCommentBody(rawBody);
	if (bodyProblem !== null) {
		return refuseEdit(400, bodyProblem);
	}
	const body = rawBody.trim();

	const { success: underRateLimit } = await communityCommentEditRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuseEdit(429, "You're editing too quickly. Please wait a minute and try again.");
	}

	const updatedRows = await db
		.update(communityComment)
		.set({ body, editedAt: new Date() })
		.where(
			and(
				eq(communityComment.id, commentId),
				eq(communityComment.commenterId, therapistId),
				isNull(communityComment.hiddenAt)
			)
		)
		.returning({ body: communityComment.body, editedAt: communityComment.editedAt });
	if (updatedRows.length === 0) {
		return refuseEdit(404, 'Comment not found');
	}

	const updated = updatedRows[0];
	return { ok: true, id: commentId, body: updated.body, editedAt: updated.editedAt!.toISOString() };
}
