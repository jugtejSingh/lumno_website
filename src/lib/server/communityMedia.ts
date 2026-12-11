import { randomUUID } from 'node:crypto';
import { headObject, presignedPost } from '$lib/server/storage';
import {
	MAX_MEDIA_PER_POST,
	maxBytesForMediaKind,
	mediaKindForContentType,
	type CommunityMediaKind
} from '$lib/communityMedia';

// Photo and video uploads for community posts. The browser uploads straight to S3:
//   1. POST /community/posts/media    → checkMediaUploadRequest + createMediaUploadTicket
//   2. the browser POSTs the file to S3 with the ticket
//   3. POST /community/posts { media } → verifyUploadedMedia, then the post is created
// The server never trusts the browser about a file: step 3 asks S3 what actually landed.

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type MediaUploadTicket = {
	key: string;
	url: string;
	fields: Record<string, string>;
};

export type VerifiedMedia = {
	key: string;
	kind: CommunityMediaKind;
};

export type MediaUploadRequestError = 'bad_type' | 'too_large';

// invalid:      not a list of keys, duplicates, or more than MAX_MEDIA_PER_POST
// bad_key:      a key that isn't one of this therapist's own upload keys
// not_uploaded: S3 has no such file, or it isn't an allowed type or size
// bad_mix:      a video together with anything else
export type MediaVerifyError = 'invalid' | 'bad_key' | 'not_uploaded' | 'bad_mix';

function mediaKeyPrefix(therapistId: string): string {
	return `community/posts/${therapistId}/`;
}

// True only for keys this server made for this therapist: their own prefix plus a UUID.
// Stops anyone attaching another therapist's upload, or any other file in the bucket.
export function isMediaKeyOwnedBy(therapistId: string, key: string): boolean {
	const prefix = mediaKeyPrefix(therapistId);
	if (!key.startsWith(prefix)) {
		return false;
	}
	const rest = key.slice(prefix.length);
	return UUID_PATTERN.test(rest);
}

// Step 1, before rate limiting: is this a file we'd accept at all?
export function checkMediaUploadRequest(
	contentType: unknown,
	sizeBytes: unknown
): { kind: CommunityMediaKind; contentType: string } | { error: MediaUploadRequestError } {
	if (typeof contentType !== 'string') {
		return { error: 'bad_type' };
	}
	const kind = mediaKindForContentType(contentType);
	if (kind === null) {
		return { error: 'bad_type' };
	}

	const isValidSize = typeof sizeBytes === 'number' && Number.isFinite(sizeBytes) && sizeBytes > 0;
	if (!isValidSize) {
		return { error: 'too_large' };
	}
	if (sizeBytes > maxBytesForMediaKind(kind)) {
		return { error: 'too_large' };
	}
	return { kind, contentType };
}

// Step 1, after rate limiting: a fresh key under this therapist's prefix, and a presigned POST
// that S3 only honours for that exact key, that content type and up to that kind's size limit.
export async function createMediaUploadTicket(
	therapistId: string,
	contentType: string,
	kind: CommunityMediaKind
): Promise<MediaUploadTicket> {
	const key = mediaKeyPrefix(therapistId) + randomUUID();
	const post = await presignedPost(key, contentType, maxBytesForMediaKind(kind));
	return { key, url: post.url, fields: post.fields };
}

// The `media` list from a create-post request, as given. Returns the keys in order, or null
// if it isn't a list of unique strings of the allowed length. Missing means no media.
function parseMediaKeyList(raw: unknown): string[] | null {
	if (raw === undefined || raw === null) {
		return [];
	}
	if (!Array.isArray(raw)) {
		return null;
	}
	if (raw.length > MAX_MEDIA_PER_POST) {
		return null;
	}

	const keys: string[] = [];
	for (const item of raw) {
		if (typeof item !== 'string') {
			return null;
		}
		if (keys.includes(item)) {
			return null;
		}
		keys.push(item);
	}
	return keys;
}

// Up to 4 photos, or exactly one video on its own.
function isAllowedMediaMix(media: VerifiedMedia[]): boolean {
	let videoCount = 0;
	for (const item of media) {
		if (item.kind === 'video') {
			videoCount += 1;
		}
	}
	if (videoCount === 0) {
		return true;
	}
	return videoCount === 1 && media.length === 1;
}

// Step 3: checks every key belongs to this therapist and that S3 really holds an allowed file
// there. Each file's kind comes from the content type S3 stored, never from the request.
export async function verifyUploadedMedia(
	therapistId: string,
	rawMedia: unknown
): Promise<{ media: VerifiedMedia[] } | { error: MediaVerifyError }> {
	const keys = parseMediaKeyList(rawMedia);
	if (keys === null) {
		return { error: 'invalid' };
	}

	for (const key of keys) {
		if (!isMediaKeyOwnedBy(therapistId, key)) {
			return { error: 'bad_key' };
		}
	}

	const media: VerifiedMedia[] = [];
	for (const key of keys) {
		const object = await headObject(key);
		if (!object || !object.contentType) {
			return { error: 'not_uploaded' };
		}
		const kind = mediaKindForContentType(object.contentType);
		if (kind === null) {
			return { error: 'not_uploaded' };
		}
		if (object.sizeBytes > maxBytesForMediaKind(kind)) {
			return { error: 'not_uploaded' };
		}
		media.push({ key, kind });
	}

	if (!isAllowedMediaMix(media)) {
		return { error: 'bad_mix' };
	}
	return { media };
}
