import type { PageServerLoad } from './$types';
import { listLatestPosts } from '$lib/server/communityPosts';
import type { FeedPost, LatestPost } from '$lib/types/community';

// LatestPost only carries what the GET returns so far. PostCard needs a full FeedPost, so the
// parts that aren't built yet (author line, images, edits, likes, comments) get empty values.
function toFeedPostWithEmptyExtras(post: LatestPost): FeedPost {
	return {
		id: post.id,
		author: {
			name: post.author.name,
			headline: '',
			slug: post.author.slug
		},
		body: post.body,
		images: [],
		createdAt: post.createdAt,
		edited: false,
		likeCount: 0,
		likedByMe: false,
		commentCount: 0,
		isMine: false
	};
}

export const load: PageServerLoad = async ({ parent }) => {
	// wait for the membership redirect in +layout.server.ts before loading any member data
	await parent();

	const latestPosts = await listLatestPosts();

	const posts: FeedPost[] = [];
	for (const latestPost of latestPosts) {
		posts.push(toFeedPostWithEmptyExtras(latestPost));
	}
	return { posts };
};
