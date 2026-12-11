// Rules for photos and videos on community posts. Shared by the server (which enforces them)
// and the composer (which checks them before uploading, so people get a clear message early).
// Only these photo and video types can ever be attached to a post; nothing else.

export type CommunityMediaKind = 'image' | 'video';

export const COMMUNITY_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const COMMUNITY_VIDEO_TYPES = ['video/mp4'];

// A post has up to this many items, photos and videos in any mix.
export const MAX_MEDIA_PER_POST = 4;

const BYTES_PER_MEGABYTE = 1024 * 1024;

// All the files on one post together can be at most this big.
export const MAX_MEDIA_BYTES_PER_POST = 30 * BYTES_PER_MEGABYTE;

// The biggest a single file can be. There's no separate per-file limit, so one photo or video
// can use the whole post's allowance. Named separately so code about one file reads as such.
export const MAX_MEDIA_BYTES_PER_FILE = MAX_MEDIA_BYTES_PER_POST;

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

// A size in MB for people to read, e.g. "18.4 MB", "30 MB" or "under 1 MB".
// Which way to round matters so messages never contradict themselves:
//   'up'   for sizes being used or added ("29.96 MB" shows as "30 MB", never less than it is)
//   'down' for space that's left ("0.04 MB left" shows as "under 1 MB", never more than it is)
export function formatMegabytes(bytes: number, rounding: 'up' | 'down'): string {
	if (bytes > 0 && bytes < BYTES_PER_MEGABYTE) {
		return 'under 1 MB';
	}

	const megabytes = bytes / BYTES_PER_MEGABYTE;
	const tenthsOfAMegabyte = megabytes * 10;
	let roundedTenths = Math.floor(tenthsOfAMegabyte);
	if (rounding === 'up') {
		roundedTenths = Math.ceil(tenthsOfAMegabyte);
	}
	const roundedMegabytes = roundedTenths / 10;

	// "30 MB" rather than "30.0 MB"
	let text = roundedMegabytes.toFixed(1);
	if (text.endsWith('.0')) {
		text = text.slice(0, -2);
	}
	return `${text} MB`;
}

// The word people see for a kind of media: "photo" or "video".
export function mediaKindLabel(kind: CommunityMediaKind): string {
	if (kind === 'video') {
		return 'video';
	}
	return 'photo';
}
