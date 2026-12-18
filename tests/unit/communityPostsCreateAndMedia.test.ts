import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
	requireCommunityMemberMock,
	postLimitMock,
	selectMock,
	transactionMock,
	headObjectMock,
	copyObjectMock,
	deleteObjectMock,
	signedUrlMock,
	logErrorMock
} = vi.hoisted(() => ({
	requireCommunityMemberMock: vi.fn<(therapistId: string) => Promise<void>>(),
	postLimitMock: vi.fn<() => Promise<{ success: boolean }>>(),
	selectMock: vi.fn(),
	transactionMock: vi.fn(),
	headObjectMock: vi.fn(),
	copyObjectMock: vi.fn(),
	deleteObjectMock: vi.fn(),
	signedUrlMock: vi.fn(),
	logErrorMock: vi.fn()
}));

vi.mock('$app/forms', () => ({
	deserialize: vi.fn()
}));

vi.mock('$lib/server/communityMembership', () => ({
	isCommunityMember: vi.fn(async () => true),
	requireCommunityMember: requireCommunityMemberMock
}));

vi.mock('$lib/server/rateLimit', () => ({
	communityPostRatelimit: { limit: postLimitMock },
	communityPostEditRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityLikeRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentEditRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityGroupCreateRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityGroupMembershipRatelimit: { limit: vi.fn(async () => ({ success: true })) }
}));

vi.mock('$lib/server/storage', () => ({
	headObject: headObjectMock,
	copyObject: copyObjectMock,
	deleteObject: deleteObjectMock,
	signedUrl: signedUrlMock,
	presignedPost: vi.fn(async () => ({ url: 'https://storage.test/upload', fields: {} }))
}));

vi.mock('$lib/server/log', () => ({
	logError: logErrorMock
}));

vi.mock('$lib/server/db', () => ({
	db: {
		select: selectMock,
		transaction: transactionMock
	}
}));

const { checkPostBody, listLatestPosts, MAX_POST_BODY_LENGTH } =
	await import('../../src/lib/server/communityPosts');
const postsEndpoint = await import('../../src/routes/(app)/community/posts/+server');
const mediaEndpoint = await import('../../src/routes/(app)/community/media/[mediaId]/+server');
const { parseS3UploadError, uploadToS3 } = await import('../../src/lib/resourceActionClient');

const THERAPIST_ID = 'therapist-1';
const STAGING_KEY = `community/posts/${THERAPIST_ID}/00000000-0000-4000-8000-000000000001`;
const FINAL_KEY = `community/final/${THERAPIST_ID}/00000000-0000-4000-8000-000000000001`;

function makeCreatePostEvent(body: unknown) {
	const request = new Request('http://localhost/community/posts', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	return {
		locals: {
			therapistId: THERAPIST_ID,
			user: { name: 'Asha' },
			therapist: { slug: 'asha' }
		},
		request
	} as unknown as Parameters<typeof postsEndpoint.POST>[0];
}

function makeGetMediaEvent(mediaId: string) {
	return {
		locals: { therapistId: THERAPIST_ID },
		params: { mediaId }
	} as unknown as Parameters<typeof mediaEndpoint.GET>[0];
}

beforeEach(() => {
	vi.clearAllMocks();
	requireCommunityMemberMock.mockResolvedValue(undefined);
	postLimitMock.mockResolvedValue({ success: true });
	deleteObjectMock.mockResolvedValue(undefined);
	copyObjectMock.mockResolvedValue(undefined);
	signedUrlMock.mockResolvedValue('https://signed.example/media-file');
});

describe('checkPostBody', () => {
	it('allows missing body only when allowMissing is true', () => {
		expect(checkPostBody(undefined, true)).toEqual({ ok: true, body: '' });
		expect(checkPostBody(undefined, false)).toEqual({
			ok: false,
			message: `Post text can be at most ${MAX_POST_BODY_LENGTH} characters`
		});
	});

	it('rejects NUL characters', () => {
		expect(checkPostBody('hello\u0000world', true)).toEqual({
			ok: false,
			message: "Your post contains a character that can't be saved"
		});
	});
});

describe('POST /community/posts', () => {
	it('rejects a body with a NUL character as 400 before rate-limiting or touching storage', async () => {
		await expect(
			postsEndpoint.POST(makeCreatePostEvent({ body: 'hi\u0000there' }))
		).rejects.toMatchObject({
			status: 400,
			body: { message: "Your post contains a character that can't be saved" }
		});
		expect(postLimitMock).not.toHaveBeenCalled();
		expect(headObjectMock).not.toHaveBeenCalled();
	});

	it('copies verified staging media to final keys, creates the post, and deletes staging keys', async () => {
		headObjectMock
			.mockResolvedValueOnce({ sizeBytes: 1024, contentType: 'image/jpeg' })
			.mockResolvedValueOnce(null);

		const createdAt = new Date('2026-12-18T12:00:00.000Z');
		let insertedMediaValues: unknown = null;
		transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
			const tx = {
				insert: () => ({
					values: (vals: unknown) => {
						if (Array.isArray(vals)) {
							insertedMediaValues = vals;
							return Promise.resolve();
						}
						return {
							returning: async () => [{ id: 55, createdAt }]
						};
					}
				})
			};
			return fn(tx);
		});
		selectMock.mockReturnValueOnce({
			from: () => ({
				where: () => ({
					orderBy: async () => [{ id: 91, postId: 55, kind: 'image' }]
				})
			})
		});

		const response = await postsEndpoint.POST(
			makeCreatePostEvent({ body: 'Hello', media: [STAGING_KEY] })
		);
		expect(response.status).toBe(201);
		const payload = await response.json();
		expect(payload.post.media).toEqual([{ kind: 'image', url: '/community/media/91' }]);
		expect(copyObjectMock).toHaveBeenCalledWith(STAGING_KEY, FINAL_KEY);
		expect(insertedMediaValues).toEqual([
			{ postId: 55, kind: 'image', s3Key: FINAL_KEY, position: 0 }
		]);
		expect(deleteObjectMock).toHaveBeenCalledTimes(1);
		expect(deleteObjectMock).toHaveBeenCalledWith(STAGING_KEY);
	});

	it('does not delete final keys on a unique violation, so a concurrent post keeps its media', async () => {
		headObjectMock
			.mockResolvedValueOnce({ sizeBytes: 1024, contentType: 'image/jpeg' })
			.mockResolvedValueOnce(null);
		transactionMock.mockRejectedValueOnce(Object.assign(new Error('duplicate'), { code: '23505' }));

		await expect(
			postsEndpoint.POST(makeCreatePostEvent({ body: 'Hello', media: [STAGING_KEY] }))
		).rejects.toMatchObject({
			status: 400,
			body: { message: 'One of these files is already on another post' }
		});
		expect(deleteObjectMock).not.toHaveBeenCalled();
	});

	it('cleans up newly copied final keys on unexpected database errors', async () => {
		headObjectMock
			.mockResolvedValueOnce({ sizeBytes: 1024, contentType: 'image/jpeg' })
			.mockResolvedValueOnce(null);
		transactionMock.mockRejectedValueOnce(new Error('db down'));

		await expect(
			postsEndpoint.POST(makeCreatePostEvent({ body: 'Hello', media: [STAGING_KEY] }))
		).rejects.toThrow('db down');
		expect(deleteObjectMock).toHaveBeenCalledTimes(1);
		expect(deleteObjectMock).toHaveBeenCalledWith(FINAL_KEY);
	});
});

describe('listLatestPosts media URLs', () => {
	it('returns permanent /community/media/<id> URLs without signing eagerly', async () => {
		const createdAt = new Date('2026-12-18T10:00:00.000Z');
		selectMock
			.mockReturnValueOnce({
				from: () => ({
					innerJoin: () => ({
						innerJoin: () => ({
							where: () => ({
								orderBy: () => ({
									limit: async () => [
										{
											id: 10,
											body: 'Photo post',
											createdAt,
											editedAt: null,
											authorName: 'Asha',
											authorSlug: 'asha'
										}
									]
								})
							})
						})
					})
				})
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						orderBy: async () => [{ id: 301, postId: 10, kind: 'image' }]
					})
				})
			});

		const posts = await listLatestPosts();
		expect(posts[0].media).toEqual([{ kind: 'image', url: '/community/media/301' }]);
		expect(signedUrlMock).not.toHaveBeenCalled();
	});
});

describe('GET /community/media/[mediaId]', () => {
	it('returns 400 for an invalid media id', async () => {
		await expect(mediaEndpoint.GET(makeGetMediaEvent('abc'))).rejects.toMatchObject({
			status: 400
		});
		expect(selectMock).not.toHaveBeenCalled();
	});

	it('returns 404 when the media row or visible post is missing', async () => {
		selectMock.mockReturnValueOnce({
			from: () => ({
				innerJoin: () => ({
					where: async () => []
				})
			})
		});

		await expect(mediaEndpoint.GET(makeGetMediaEvent('12'))).rejects.toMatchObject({
			status: 404
		});
		expect(signedUrlMock).not.toHaveBeenCalled();
	});

	it('redirects with private no-store cache headers to a fresh signed URL', async () => {
		selectMock.mockReturnValueOnce({
			from: () => ({
				innerJoin: () => ({
					where: async () => [{ s3Key: FINAL_KEY }]
				})
			})
		});

		const response = await mediaEndpoint.GET(makeGetMediaEvent('12'));
		expect(response.status).toBe(302);
		expect(response.headers.get('Location')).toBe('https://signed.example/media-file');
		expect(response.headers.get('Cache-Control')).toBe('private, no-store');
		expect(signedUrlMock).toHaveBeenCalledWith(FINAL_KEY);
	});
});

describe('S3 upload error parsing', () => {
	it('maps 413 and EntityTooLarge XML to a size error message', () => {
		expect(parseS3UploadError(413, '')).toBe('This file is bigger than storage allows.');
		expect(
			parseS3UploadError(
				400,
				'<Error><Code>EntityTooLarge</Code><Message>Your proposed upload exceeds the maximum allowed size</Message></Error>'
			)
		).toBe('This file is bigger than storage allows.');
	});

	it('extracts JSON messages and S3 XML <Message> text', () => {
		expect(parseS3UploadError(400, JSON.stringify({ message: 'Invalid mime type' }))).toBe(
			'Invalid mime type'
		);
		expect(
			parseS3UploadError(
				403,
				'<Error><Code>AccessDenied</Code><Message>Policy expired &amp; invalid</Message></Error>'
			)
		).toBe('Policy expired & invalid');
	});

	it('returns the parsed error message from uploadToS3 on failure', async () => {
		const originalFetch = globalThis.fetch;
		globalThis.fetch = vi.fn(
			async () =>
				new Response(JSON.stringify({ message: 'The object exceeded the maximum allowed size' }), {
					status: 400
				})
		) as unknown as typeof fetch;

		try {
			const result = await uploadToS3(
				{ key: 'k', url: 'https://storage.test/upload', fields: { key: 'k' } },
				new File(['x'], 'photo.jpg', { type: 'image/jpeg' })
			);
			expect(result).toEqual({
				ok: false,
				message: 'The object exceeded the maximum allowed size'
			});
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});
