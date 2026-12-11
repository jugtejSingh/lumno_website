// Rules for photos and videos on community posts. Shared by the server (which enforces them)
// and the composer (which checks them before uploading, so people get a clear message early).
// Only these photo and video types can ever be attached to a post; nothing else.

export type CommunityMediaKind = 'image' | 'video';

export const COMMUNITY_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const COMMUNITY_VIDEO_TYPES = ['video/mp4'];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

// A post has up to this many photos, or exactly one video on its own.
export const MAX_MEDIA_PER_POST = 4;

// null for any type that isn't an allowed photo or video type.
export function mediaKindForContentType(contentType: string): CommunityMediaKind | null {
	if (COMMUNITY_IMAGE_TYPES.includes(contentType)) {
		return 'image';
	}
	if (COMMUNITY_VIDEO_TYPES.includes(contentType)) {
		return 'video';
	}
	return null;
}

export function maxBytesForMediaKind(kind: CommunityMediaKind): number {
	if (kind === 'video') {
		return MAX_VIDEO_BYTES;
	}
	return MAX_IMAGE_BYTES;
}
