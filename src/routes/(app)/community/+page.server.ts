import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { deletePost, editPost, listLatestPosts } from '$lib/server/communityPosts';
import { listJoinedGroups } from '$lib/server/communityGroups';
import { setPostLike } from '$lib/server/communityLikes';
import { addComment, deleteComment, editComment } from '$lib/server/communityComments';
import { countLikesByPostId, type PostLikes } from '$lib/server/communityLikeCounts';
import type { FeedPost, LatestPost } from '$lib/types/community';

// LatestPost only carries what the GET returns so far. PostCard needs a full FeedPost, so the
// likes and whether it's the viewer's own post are added here, and the parts that aren't built
// yet (author line, edits, comments) get empty values.
function toFeedPost(post: LatestPost, likes: PostLikes, isMine: boolean): FeedPost {
	return {
		id: post.id,
		author: {
			name: post.author.name,
			headline: '',
			slug: post.author.slug
		},
		body: post.body,
		media: post.media,
		createdAt: post.createdAt,
		edited: post.edited,
		likeCount: likes.likeCount,
		likedByMe: likes.likedByMe,
		commentCount: 0,
		isMine
	};
}

// For a post nobody has liked yet: no count, empty heart.
const NO_LIKES: PostLikes = { likeCount: 0, likedByMe: false };

export const load: PageServerLoad = async ({ parent, locals }) => {
	// wait for the membership redirect in +layout.server.ts before loading any member data
	await parent();

	const latestPosts = await listLatestPosts();

	const postIds: number[] = [];
	for (const latestPost of latestPosts) {
		postIds.push(latestPost.id);
	}
	const viewerTherapistId = locals.therapistId!;
	// slugs are unique, so the same slug means the same therapist
	const viewerSlug = locals.therapist!.slug;
	const [likesByPostId, joinedGroups] = await Promise.all([
		countLikesByPostId(postIds, viewerTherapistId),
		listJoinedGroups(viewerTherapistId)
	]);

	const posts: FeedPost[] = [];
	for (const latestPost of latestPosts) {
		const likes = likesByPostId.get(latestPost.id) ?? NO_LIKES;
		const isMine = latestPost.author.slug === viewerSlug;
		posts.push(toFeedPost(latestPost, likes, isMine));
	}
	return { posts, joinedGroups };
};

// The `postId` field of the like/unlike form, as text ('' when it's missing).
async function readPostIdField(request: Request): Promise<string> {
	const formData = await request.formData();
	const postId = formData.get('postId');
	if (typeof postId !== 'string') {
		return '';
	}
	return postId;
}

// Shared body of the like and unlike actions. On failure the page gets `likeMessage` to show.
async function runLikeAction(event: RequestEvent, liked: boolean) {
	const therapistId = event.locals.therapistId!;
	const rawPostId = await readPostIdField(event.request);

	const result = await setPostLike(therapistId, rawPostId, liked);
	if (!result.ok) {
		return fail(result.status, { likeMessage: result.message });
	}
	return { liked: result.liked };
}

// A text field of a submitted form, '' when it's missing.
function readTextField(formData: FormData, fieldName: string): string {
	const value = formData.get(fieldName);
	if (typeof value !== 'string') {
		return '';
	}
	return value;
}

// Plan: docs/community_post_likes_plan.md, "Switch to form actions". Both are safe to repeat:
// liking twice or unliking a post you never liked changes nothing.
export const actions: Actions = {
	like: async (event) => {
		return runLikeAction(event, true);
	},
	unlike: async (event) => {
		return runLikeAction(event, false);
	},
	// Plan: docs/community_post_comments_plan.md, flow 1. On failure the page gets
	// `commentMessage` to show.
	comment: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawPostId = readTextField(formData, 'postId');
		const rawBody = readTextField(formData, 'body');
		// '' for a top-level comment
		const rawParentCommentId = readTextField(formData, 'parentCommentId');

		const result = await addComment(therapistId, rawPostId, rawBody, rawParentCommentId);
		if (!result.ok) {
			return fail(result.status, { commentMessage: result.message });
		}
		return { comment: result.comment };
	},
	// Plan: docs/community_post_comments_plan.md, flow 2. Deletes your own comment. On failure the
	// page gets `commentMessage` to show.
	deleteComment: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawCommentId = readTextField(formData, 'commentId');

		const result = await deleteComment(therapistId, rawCommentId);
		if (!result.ok) {
			return fail(result.status, { commentMessage: result.message });
		}
		return { deleted: true };
	},
	// Plan: docs/community_post_comments_plan.md, flow 5. Changes the text of your own comment. On
	// failure the page gets `commentMessage` to show.
	editComment: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawCommentId = readTextField(formData, 'commentId');
		const rawBody = readTextField(formData, 'body');

		const result = await editComment(therapistId, rawCommentId, rawBody);
		if (!result.ok) {
			return fail(result.status, { commentMessage: result.message });
		}
		return { editedComment: { id: result.id, body: result.body, editedAt: result.editedAt } };
	},
	// Changes the text of your own post. On failure the page gets `postMessage` to show.
	editPost: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawPostId = readTextField(formData, 'postId');
		const rawBody = readTextField(formData, 'body');

		const result = await editPost(therapistId, rawPostId, rawBody);
		if (!result.ok) {
			return fail(result.status, { postMessage: result.message });
		}
		return { editedPost: { id: result.id, body: result.body, editedAt: result.editedAt } };
	},
	// Deletes your own post. On failure the page gets `postMessage` to show.
	deletePost: async (event) => {
		const therapistId = event.locals.therapistId!;
		const formData = await event.request.formData();
		const rawPostId = readTextField(formData, 'postId');

		const result = await deletePost(therapistId, rawPostId);
		if (!result.ok) {
			return fail(result.status, { postMessage: result.message });
		}
		return { deletedPost: true };
	}
};
