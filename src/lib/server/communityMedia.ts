import { randomUUID } from 'node:crypto';
import { copyObject, deleteObject, headObject, presignedPost } from '$lib/server/storage';
import { logError } from '$lib/server/log';
import {
	MAX_MEDIA_BYTES_PER_FILE,
	MAX_MEDIA_PER_POST,
	isWithinPostMediaSizeLimit,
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

// bad_type:  not an allowed photo or video type
// bad_size:  the size is missing, not a number, or 0 (an empty file)
// too_large: bigger than MAX_MEDIA_BYTES_PER_FILE
export type MediaUploadRequestError = 'bad_type' | 'bad_size' | 'too_large';

// invalid:         not a list of keys, duplicates, or more than MAX_MEDIA_PER_POST
// bad_key:         a key that isn't one of this therapist's own upload keys
// not_uploaded:    S3 has no such file, it isn't an allowed type, or S3 didn't report a size
// too_large_total: the files together are bigger than MAX_MEDIA_BYTES_PER_POST
export type MediaVerifyError = 'invalid' | 'bad_key' | 'not_uploaded' | 'too_large_total';

function mediaKeyPrefix(therapistId: string): string {
	return `community/posts/${therapistId}/`;
}

function finalMediaKeyPrefix(therapistId: string): string {
	return `community/final/${therapistId}/`;
}

export function finalKeyForStagingKey(therapistId: string, stagingKey: string): string {
	const prefix = mediaKeyPrefix(therapistId);
	const uuid = stagingKey.slice(prefix.length);
	return finalMediaKeyPrefix(therapistId) + uuid;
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

// Step 1, before rate limiting: is this a file we'd accept at all? A single file can be as big
// as a whole post's allowance (MAX_MEDIA_BYTES_PER_FILE); the total across the post's files is
// checked in step 3.
export function checkMediaUploadRequest(
	contentType: unknown,
	sizeBytes: unknown
): { contentType: string } | { error: MediaUploadRequestError } {
	if (typeof contentType !== 'string') {
		return { error: 'bad_type' };
	}
	const kind = mediaKindForContentType(contentType);
	if (kind === null) {
		return { error: 'bad_type' };
	}

	const isValidSize = typeof sizeBytes === 'number' && Number.isFinite(sizeBytes) && sizeBytes > 0;
	if (!isValidSize) {
		return { error: 'bad_size' };
	}
	if (sizeBytes > MAX_MEDIA_BYTES_PER_FILE) {
		return { error: 'too_large' };
	}
	return { contentType };
}

// Step 1, after rate limiting: a fresh key under this therapist's prefix, and a presigned POST
// that S3 only honours for that exact key, that content type and up to the per-file limit.
export async function createMediaUploadTicket(
	therapistId: string,
	contentType: string
): Promise<MediaUploadTicket> {
	const key = mediaKeyPrefix(therapistId) + randomUUID();
	const post = await presignedPost(key, contentType, MAX_MEDIA_BYTES_PER_FILE);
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

// Step 3: checks every key belongs to this therapist, that S3 really holds an allowed file
// there, and that the files together fit in one post. Each file's kind and size come from what
// S3 stored, never from the request. Photos and videos can be mixed freely.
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
	const fileSizesInBytes: number[] = [];
	for (const key of keys) {
		const object = await headObject(key);
		if (!object || !object.contentType) {
			return { error: 'not_uploaded' };
		}
		const kind = mediaKindForContentType(object.contentType);
		if (kind === null) {
			return { error: 'not_uploaded' };
		}
		// A real upload is never empty (the upload pass needs at least 1 byte), so 0 means S3
		// didn't report a size. Refused rather than counted as free towards the post's total.
		if (object.sizeBytes <= 0) {
			return { error: 'not_uploaded' };
		}
		media.push({ key, kind });
		fileSizesInBytes.push(object.sizeBytes);
	}

	if (!isWithinPostMediaSizeLimit(fileSizesInBytes)) {
		return { error: 'too_large_total' };
	}
	return { media };
}

export async function deleteMediaKeysBestEffort(keys: string[], context: string): Promise<void> {
	for (const key of keys) {
		try {
			await deleteObject(key);
		} catch (err) {
			logError(context, err, { key });
		}
	}
}

export type LockMediaResult =
	| { ok: true; media: VerifiedMedia[]; stagingKeys: string[]; finalKeys: string[] }
	| { ok: false; error: 'already_used' };

// Copies verified staging uploads into a locked final prefix (`community/final/...`) that no
// presigned POST can target, preventing post-verification overwrites during the upload ticket's
// 5-minute window.
export async function lockVerifiedMedia(
	therapistId: string,
	verifiedMedia: VerifiedMedia[]
): Promise<LockMediaResult> {
	const lockedMedia: VerifiedMedia[] = [];
	const stagingKeys: string[] = [];
	const finalKeys: string[] = [];

	try {
		for (const item of verifiedMedia) {
			const finalKey = finalKeyForStagingKey(therapistId, item.key);
			const existing = await headObject(finalKey);
			if (existing !== null) {
				await deleteMediaKeysBestEffort(finalKeys, 'communityMedia.lockRollback');
				return { ok: false, error: 'already_used' };
			}
			await copyObject(item.key, finalKey);
			finalKeys.push(finalKey);
			stagingKeys.push(item.key);
			lockedMedia.push({ key: finalKey, kind: item.kind });
		}
	} catch (err) {
		await deleteMediaKeysBestEffort(finalKeys, 'communityMedia.lockRollback');
		throw err;
	}

	return { ok: true, media: lockedMedia, stagingKeys, finalKeys };
}
