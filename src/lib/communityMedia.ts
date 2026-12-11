// Rules for photos and videos on community posts. Shared by the server (which enforces them)
// and the composer (which checks them before uploading, so people get a clear message early).
// Only these photo and video types can ever be attached to a post; nothing else.

export type CommunityMediaKind = 'image' | 'video';

export const COMMUNITY_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const COMMUNITY_VIDEO_TYPES = ['video/mp4'];

// A post has up to this many items, photos and videos in any mix.
export const MAX_MEDIA_PER_POST = 4;

// All the files on one post together can be at most this big. There's no separate limit per
// file, so a single photo or video can also be up to this size.
export const MAX_MEDIA_BYTES_PER_POST = 30 * 1024 * 1024;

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

export function totalMediaBytes(fileSizesInBytes: number[]): number {
	let total = 0;
	for (const sizeInBytes of fileSizesInBytes) {
		total += sizeInBytes;
	}
	return total;
}

// True when files of these sizes can all go on one post together.
export function isWithinPostMediaSizeLimit(fileSizesInBytes: number[]): boolean {
	return totalMediaBytes(fileSizesInBytes) <= MAX_MEDIA_BYTES_PER_POST;
}
