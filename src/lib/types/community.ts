// A post as the feed shows it. Built from LatestPost in the page load; likes, comments and
// the author headline are still empty there.
export type FeedPost = {
	id: number;
	author: {
		name: string;
		// short line under the name, e.g. "Anxiety · CBT · Pune"
		headline: string;
		slug: string | null;
	};
	body: string;
	// in display order; up to 4 photos and videos in any mix
	media: LatestPostMedia[];
	createdAt: Date;
	edited: boolean;
	likeCount: number;
	likedByMe: boolean;
	commentCount: number;
	isMine: boolean;
	// the group it was posted in, or null for a main-feed post
	group: { slug: string; name: string } | null;
};

// A post as GET /community/posts returns it. Kept small for now; it grows into FeedPost as
// likes, comments and images are wired up.
export type LatestPostMedia = {
	kind: 'image' | 'video';
	// permanent route redirecting to a fresh signed S3 URL
	url: string;
};

export type LatestPost = {
	id: number;
	// '' for a media-only post
	body: string;
	createdAt: Date;
	// true once its text has been changed, so the page can show "edited"
	edited: boolean;
	author: {
		name: string;
		slug: string;
	};
	// in display order; up to 4 photos and videos in any mix
	media: LatestPostMedia[];
	// the group it was posted in, or null for a main-feed post
	group: { slug: string; name: string } | null;
};

export type GroupRole = 'founder' | 'admin' | 'member';
export type GroupMembershipStatus = 'active' | 'left' | 'away' | 'removed' | 'banned';

export type CommunityGroupSummary = {
	id: number;
	slug: string;
	name: string;
	description: string;
	tags: string[];
	memberCount: number;
	myStatus: GroupMembershipStatus | null;
	myRole: GroupRole | null;
};

export type CommunityGroupDetail = CommunityGroupSummary & {
	rules: string | null;
	createdAt: Date;
};

// One person in the "who liked this" modal. Plan: docs/community_post_likes_plan.md, flow 4.
export type PostLiker = {
	name: string;
	slug: string;
	// when they liked the post, as an ISO date
	likedAt: string;
};

// A page of likers, newest first, as GET /community/posts/<id>/likes returns it.
export type PostLikersPage = {
	likers: PostLiker[];
	// true when "Show more" has more to load
	hasMore: boolean;
};

// One top-level comment under a post. Plan: docs/community_post_comments_plan.md, flow 1.
export type PostComment = {
	id: number;
	name: string;
	slug: string;
	body: string;
	// when it was written, as an ISO date
	createdAt: string;
	// true when the viewer wrote it, so the page can offer Delete
	isMine: boolean;
	// true once its text has been changed, so the page can show "edited"
	edited: boolean;
};

// A top-level comment with its replies, oldest first. Plan: docs/community_post_comments_plan.md, flow 3.
export type PostCommentThread = PostComment & { replies: PostComment[] };

// One page of top-level comments (with their replies), newest first, as GET /community/posts/<id>/comments
// returns it. Plan: docs/community_post_comments_plan.md, flow 4.
export type PostCommentPage = {
	comments: PostCommentThread[];
	// true when "Show more comments" has older comments to load
	hasMore: boolean;
};
