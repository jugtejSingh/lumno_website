import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { listLatestPosts } from '$lib/server/communityPosts';
import { setPostLike } from '$lib/server/communityLikes';
import { countLikesByPostId } from '$lib/server/communityLikeCounts';
import type { FeedPost, LatestPost } from '$lib/types/community';

// LatestPost only carries what the GET returns so far. PostCard needs a full FeedPost, so the
// like count is added here, and the parts that aren't built yet (author line, edits, likedByMe,
// comments) get empty values.
function toFeedPost(post: LatestPost, likeCount: number): FeedPost {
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
		edited: false,
		likeCount,
		likedByMe: false,
		commentCount: 0,
		isMine: false
	};
}

export const load: PageServerLoad = async ({ parent }) => {
	// wait for the membership redirect in +layout.server.ts before loading any member data
	await parent();

	const latestPosts = await listLatestPosts();

	const postIds: number[] = [];
	for (const latestPost of latestPosts) {
		postIds.push(latestPost.id);
	}
	const likeCountByPostId = await countLikesByPostId(postIds);

	const posts: FeedPost[] = [];
	for (const latestPost of latestPosts) {
		const likeCount = likeCountByPostId.get(latestPost.id) ?? 0;
		posts.push(toFeedPost(latestPost, likeCount));
	}
	return { posts };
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

// Plan: docs/community_post_likes_plan.md, "Switch to form actions". Both are safe to repeat:
// liking twice or unliking a post you never liked changes nothing.
export const actions: Actions = {
	like: async (event) => {
		return runLikeAction(event, true);
	},
	unlike: async (event) => {
		return runLikeAction(event, false);
	}
};
