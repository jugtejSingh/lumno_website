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
};

// A post as GET /community/posts returns it. Kept small for now; it grows into FeedPost as
// likes, comments and images are wired up.
export type LatestPostMedia = {
	kind: 'image' | 'video';
	// signed S3 URL, valid for an hour
	url: string;
};

export type LatestPost = {
	id: number;
	// '' for a media-only post
	body: string;
	createdAt: Date;
	author: {
		name: string;
		slug: string;
	};
	// in display order; up to 4 photos and videos in any mix
	media: LatestPostMedia[];
};

// A group as the sidebar card and browse modal show it. Fake data for now.
export type CommunityGroup = {
	id: number;
	name: string;
	description: string;
	memberCount: number;
	privacy: 'public' | 'private';
	// the viewer's relationship to the group
	myStatus: 'none' | 'member' | 'requested';
};
