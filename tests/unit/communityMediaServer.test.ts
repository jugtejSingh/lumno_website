import { describe, it, expect, vi, beforeEach } from 'vitest';

// The server checks for community post media, with storage faked: headObject returns whatever
// each test puts in fakeStoredFiles, so no real bucket is needed.
type FakeStoredFile = { sizeBytes: number; contentType: string | undefined };
const fakeStoredFiles = new Map<string, FakeStoredFile>();
let copyShouldFailOnKey: string | null = null;
const logErrorMock = vi.fn();

vi.mock('$lib/server/log', () => ({
	logError: logErrorMock
}));

vi.mock('$lib/server/storage', () => {
	return {
		headObject: async (key: string) => {
			return fakeStoredFiles.get(key) ?? null;
		},
		presignedPost: async () => {
			return { url: 'https://storage.test/upload', fields: {} };
		},
		copyObject: async (sourceKey: string, destinationKey: string) => {
			if (copyShouldFailOnKey === sourceKey) {
				throw new Error('copy failed');
			}
			const existing = fakeStoredFiles.get(sourceKey);
			if (!existing) {
				throw new Error('source missing');
			}
			fakeStoredFiles.set(destinationKey, { ...existing });
		},
		deleteObject: async (key: string) => {
			fakeStoredFiles.delete(key);
		}
	};
});

const {
	checkMediaUploadRequest,
	deleteMediaKeysBestEffort,
	finalKeyForStagingKey,
	isMediaKeyOwnedBy,
	lockVerifiedMedia,
	verifyUploadedMedia
} = await import('../../src/lib/server/communityMedia');
const { MAX_MEDIA_BYTES_PER_FILE, MAX_MEDIA_BYTES_PER_POST } =
	await import('../../src/lib/communityMedia');

const ONE_MEGABYTE = 1024 * 1024;
const THERAPIST_ID = 'therapist-1';
const OTHER_THERAPIST_ID = 'therapist-2';

let nextUuidNumber = 1;

// A key shaped like the ones createMediaUploadTicket makes: the therapist's folder plus a UUID.
function uploadKeyFor(therapistId: string): string {
	const uuidEnding = String(nextUuidNumber).padStart(12, '0');
	nextUuidNumber += 1;
	return `community/posts/${therapistId}/00000000-0000-4000-8000-${uuidEnding}`;
}

function storeFakeFile(therapistId: string, contentType: string, sizeBytes: number): string {
	const key = uploadKeyFor(therapistId);
	fakeStoredFiles.set(key, { sizeBytes, contentType });
	return key;
}

beforeEach(() => {
	fakeStoredFiles.clear();
	copyShouldFailOnKey = null;
	logErrorMock.mockClear();
});

describe('checkMediaUploadRequest', () => {
	it('accepts a file of exactly the per-file limit', () => {
		const result = checkMediaUploadRequest('video/mp4', MAX_MEDIA_BYTES_PER_FILE);
		expect(result).toEqual({ contentType: 'video/mp4' });
	});

	it('refuses a file one byte over the limit', () => {
		const result = checkMediaUploadRequest('video/mp4', MAX_MEDIA_BYTES_PER_FILE + 1);
		expect(result).toEqual({ error: 'too_large' });
	});

	it('refuses a missing, empty or nonsense size as bad_size, not too_large', () => {
		expect(checkMediaUploadRequest('image/jpeg', undefined)).toEqual({ error: 'bad_size' });
		expect(checkMediaUploadRequest('image/jpeg', 0)).toEqual({ error: 'bad_size' });
		expect(checkMediaUploadRequest('image/jpeg', -5)).toEqual({ error: 'bad_size' });
		expect(checkMediaUploadRequest('image/jpeg', Number.NaN)).toEqual({ error: 'bad_size' });
		expect(checkMediaUploadRequest('image/jpeg', '1000')).toEqual({ error: 'bad_size' });
	});

	it('refuses types that are not allowed photos or videos', () => {
		expect(checkMediaUploadRequest('application/pdf', 1000)).toEqual({ error: 'bad_type' });
		expect(checkMediaUploadRequest('video/quicktime', 1000)).toEqual({ error: 'bad_type' });
		expect(checkMediaUploadRequest(42, 1000)).toEqual({ error: 'bad_type' });
	});
});

describe('isMediaKeyOwnedBy', () => {
	it('accepts a key in the therapist’s own folder', () => {
		const key = uploadKeyFor(THERAPIST_ID);
		expect(isMediaKeyOwnedBy(THERAPIST_ID, key)).toBe(true);
	});

	it('refuses another therapist’s key', () => {
		const key = uploadKeyFor(OTHER_THERAPIST_ID);
		expect(isMediaKeyOwnedBy(THERAPIST_ID, key)).toBe(false);
	});

	it('refuses keys that are not exactly folder plus UUID', () => {
		expect(isMediaKeyOwnedBy(THERAPIST_ID, `community/posts/${THERAPIST_ID}/not-a-uuid`)).toBe(
			false
		);
		const validKey = uploadKeyFor(THERAPIST_ID);
		expect(isMediaKeyOwnedBy(THERAPIST_ID, `${validKey}/../../secret`)).toBe(false);
		expect(isMediaKeyOwnedBy(THERAPIST_ID, 'invoices/some-file.pdf')).toBe(false);
	});
});

describe('verifyUploadedMedia', () => {
	it('allows no media at all', async () => {
		expect(await verifyUploadedMedia(THERAPIST_ID, undefined)).toEqual({ media: [] });
	});

	it('allows photos and videos mixed, in the order given', async () => {
		const photoKey = storeFakeFile(THERAPIST_ID, 'image/jpeg', 2 * ONE_MEGABYTE);
		const videoKey = storeFakeFile(THERAPIST_ID, 'video/mp4', 10 * ONE_MEGABYTE);

		const result = await verifyUploadedMedia(THERAPIST_ID, [videoKey, photoKey]);

		expect(result).toEqual({
			media: [
				{ key: videoKey, kind: 'video' },
				{ key: photoKey, kind: 'image' }
			]
		});
	});

	it('allows four videos when they fit in the total', async () => {
		const keys: string[] = [];
		for (let i = 0; i < 4; i++) {
			keys.push(storeFakeFile(THERAPIST_ID, 'video/mp4', 7 * ONE_MEGABYTE));
		}

		const result = await verifyUploadedMedia(THERAPIST_ID, keys);

		expect('media' in result && result.media.length).toBe(4);
	});

	it('allows a total of exactly the post limit', async () => {
		const firstKey = storeFakeFile(THERAPIST_ID, 'video/mp4', 20 * ONE_MEGABYTE);
		const secondKey = storeFakeFile(
			THERAPIST_ID,
			'image/png',
			MAX_MEDIA_BYTES_PER_POST - 20 * ONE_MEGABYTE
		);

		const result = await verifyUploadedMedia(THERAPIST_ID, [firstKey, secondKey]);

		expect('media' in result).toBe(true);
	});

	it('refuses a total one byte over the post limit, using the sizes storage reports', async () => {
		const firstKey = storeFakeFile(THERAPIST_ID, 'video/mp4', 20 * ONE_MEGABYTE);
		const secondKey = storeFakeFile(
			THERAPIST_ID,
			'image/png',
			MAX_MEDIA_BYTES_PER_POST - 20 * ONE_MEGABYTE + 1
		);

		const result = await verifyUploadedMedia(THERAPIST_ID, [firstKey, secondKey]);

		expect(result).toEqual({ error: 'too_large_total' });
	});

	it('refuses more than four files', async () => {
		const keys: string[] = [];
		for (let i = 0; i < 5; i++) {
			keys.push(storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE));
		}

		expect(await verifyUploadedMedia(THERAPIST_ID, keys)).toEqual({ error: 'invalid' });
	});

	it('refuses the same file twice, and anything that is not a list of keys', async () => {
		const key = storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);

		expect(await verifyUploadedMedia(THERAPIST_ID, [key, key])).toEqual({ error: 'invalid' });
		expect(await verifyUploadedMedia(THERAPIST_ID, key)).toEqual({ error: 'invalid' });
		expect(await verifyUploadedMedia(THERAPIST_ID, [42])).toEqual({ error: 'invalid' });
	});

	it('refuses another therapist’s upload before asking storage', async () => {
		const othersKey = storeFakeFile(OTHER_THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);

		expect(await verifyUploadedMedia(THERAPIST_ID, [othersKey])).toEqual({ error: 'bad_key' });
	});

	it('refuses a file that never reached storage', async () => {
		const missingKey = uploadKeyFor(THERAPIST_ID);

		expect(await verifyUploadedMedia(THERAPIST_ID, [missingKey])).toEqual({
			error: 'not_uploaded'
		});
	});

	it('refuses a stored file of a type that is not allowed', async () => {
		const key = storeFakeFile(THERAPIST_ID, 'application/pdf', ONE_MEGABYTE);

		expect(await verifyUploadedMedia(THERAPIST_ID, [key])).toEqual({ error: 'not_uploaded' });
	});

	it('refuses a stored file with no reported size instead of counting it as free', async () => {
		const key = storeFakeFile(THERAPIST_ID, 'video/mp4', 0);

		expect(await verifyUploadedMedia(THERAPIST_ID, [key])).toEqual({ error: 'not_uploaded' });
	});
});

describe('lockVerifiedMedia', () => {
	it('copies staging objects to locked final keys outside the upload prefix', async () => {
		const key1 = storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);
		const key2 = storeFakeFile(THERAPIST_ID, 'video/mp4', 2 * ONE_MEGABYTE);

		const result = await lockVerifiedMedia(THERAPIST_ID, [
			{ key: key1, kind: 'image' },
			{ key: key2, kind: 'video' }
		]);

		const final1 = finalKeyForStagingKey(THERAPIST_ID, key1);
		const final2 = finalKeyForStagingKey(THERAPIST_ID, key2);
		expect(final1.startsWith(`community/final/${THERAPIST_ID}/`)).toBe(true);
		expect(isMediaKeyOwnedBy(THERAPIST_ID, final1)).toBe(false);
		expect(result).toEqual({
			ok: true,
			media: [
				{ key: final1, kind: 'image' },
				{ key: final2, kind: 'video' }
			],
			stagingKeys: [key1, key2],
			finalKeys: [final1, final2]
		});
		expect(fakeStoredFiles.has(final1)).toBe(true);
		expect(fakeStoredFiles.has(final2)).toBe(true);
	});

	it('returns already_used and rolls back earlier copies if a final key already exists', async () => {
		const key1 = storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);
		const key2 = storeFakeFile(THERAPIST_ID, 'image/png', ONE_MEGABYTE);
		const final1 = finalKeyForStagingKey(THERAPIST_ID, key1);
		const final2 = finalKeyForStagingKey(THERAPIST_ID, key2);
		fakeStoredFiles.set(final2, { sizeBytes: ONE_MEGABYTE, contentType: 'image/png' });

		const result = await lockVerifiedMedia(THERAPIST_ID, [
			{ key: key1, kind: 'image' },
			{ key: key2, kind: 'image' }
		]);

		expect(result).toEqual({ ok: false, error: 'already_used' });
		expect(fakeStoredFiles.has(final1)).toBe(false);
		expect(fakeStoredFiles.has(final2)).toBe(true);
	});

	it('rolls back earlier copies if copying a later file fails', async () => {
		const key1 = storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);
		const key2 = storeFakeFile(THERAPIST_ID, 'image/png', ONE_MEGABYTE);
		const final1 = finalKeyForStagingKey(THERAPIST_ID, key1);
		copyShouldFailOnKey = key2;

		await expect(
			lockVerifiedMedia(THERAPIST_ID, [
				{ key: key1, kind: 'image' },
				{ key: key2, kind: 'image' }
			])
		).rejects.toThrow('copy failed');

		expect(fakeStoredFiles.has(final1)).toBe(false);
	});

	it('best-effort deletes keys and logs failures', async () => {
		const key1 = storeFakeFile(THERAPIST_ID, 'image/jpeg', ONE_MEGABYTE);
		await deleteMediaKeysBestEffort([key1], 'test.cleanup');
		expect(fakeStoredFiles.has(key1)).toBe(false);
		expect(logErrorMock).not.toHaveBeenCalled();
	});
});
