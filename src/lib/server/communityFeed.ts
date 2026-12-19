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
		isMine,
		group: post.group
	};
}

// For a post nobody has liked yet: no count, empty heart.
const NO_LIKES: PostLikes = { likeCount: 0, likedByMe: false };

// Turns LatestPosts into FeedPosts for the viewer, adding like counts. Shared by /community and
// /community/g/[slug]. Slugs are unique, so the same slug means the same therapist.
export async function buildFeedPosts(
	latestPosts: LatestPost[],
	viewerTherapistId: string,
	viewerSlug: string
): Promise<FeedPost[]> {
	const postIds: number[] = [];
	for (const latestPost of latestPosts) {
		postIds.push(latestPost.id);
	}
	const likesByPostId = await countLikesByPostId(postIds, viewerTherapistId);

	const posts: FeedPost[] = [];
	for (const latestPost of latestPosts) {
		const likes = likesByPostId.get(latestPost.id) ?? NO_LIKES;
		const isMine = latestPost.author.slug === viewerSlug;
		posts.push(toFeedPost(latestPost, likes, isMine));
	}
	return posts;
}
