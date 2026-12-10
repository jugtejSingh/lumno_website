// A post as the feed shows it. Fake data fills this for now; the real feed loader will
// return the same shape.
export type FeedPostImage = {
	// real posts: a signed S3 URL. Fake data: null, drawn as a coloured placeholder
	url: string | null;
	width: number;
	height: number;
};

export type FeedPost = {
	id: number;
	author: {
		name: string;
		// short line under the name, e.g. "Anxiety · CBT · Pune"
		headline: string;
		slug: string | null;
	};
	body: string;
	images: FeedPostImage[];
	createdAt: Date;
	edited: boolean;
	likeCount: number;
	likedByMe: boolean;
	commentCount: number;
	isMine: boolean;
};

// A post as GET /community/posts returns it. Kept small for now; it grows into FeedPost as
// likes, comments and images are wired up.
export type LatestPost = {
	id: number;
	body: string;
	createdAt: Date;
	author: {
		name: string;
		slug: string;
	};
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
