import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isActionFailure } from '@sveltejs/kit';

const { isCommunityMemberMock, postEditLimitMock, transactionMock, selectMock } = vi.hoisted(
	() => ({
		isCommunityMemberMock: vi.fn<(therapistId: string) => Promise<boolean>>(),
		postEditLimitMock: vi.fn<() => Promise<{ success: boolean }>>(),
		transactionMock: vi.fn(),
		selectMock: vi.fn()
	})
);

vi.mock('$lib/server/communityMembership', () => ({
	isCommunityMember: isCommunityMemberMock
}));

vi.mock('$lib/server/storage', () => ({
	deleteObject: vi.fn(async () => undefined),
	signedUrl: vi.fn(async (key: string) => `https://signed.test/${key}`)
}));

vi.mock('$lib/server/log', () => ({
	logError: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	db: {
		transaction: transactionMock,
		select: selectMock
	}
}));

vi.mock('$lib/server/rateLimit', () => ({
	communityLikeRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentEditRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityPostEditRatelimit: { limit: postEditLimitMock },
	communityGroupCreateRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityGroupMembershipRatelimit: { limit: vi.fn(async () => ({ success: true })) }
}));

const { editPost, listLatestPosts, MAX_POST_BODY_LENGTH } =
	await import('../../src/lib/server/communityPosts');
const communityPage = await import('../../src/routes/(app)/community/+page.server');

const editPostAction = communityPage.actions.editPost;
type ActionEvent = Parameters<typeof editPostAction>[0];

type EditTxConfig = {
	ownPostRows?: { id: number }[];
	mediaRows?: { id: number }[];
	updatedRows?: { body: string; editedAt: Date }[];
};

function mockEditTransaction(config: EditTxConfig) {
	transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
		let selectCalls = 0;
		const tx = {
			select: () => {
				selectCalls += 1;
				if (selectCalls === 1) {
					return {
						from: () => ({
							where: async () => config.ownPostRows ?? []
						})
					};
				}
				return {
					from: () => ({
						where: () => ({
							limit: async () => config.mediaRows ?? []
						})
					})
				};
			},
			update: () => ({
				set: () => ({
					where: () => ({
						returning: async () => config.updatedRows ?? []
					})
				})
			})
		};
		return fn(tx);
	});
}

function makeEditEvent(
	therapistId: string,
	fields: { postId?: string; body?: string }
): ActionEvent {
	const form = new FormData();
	if (fields.postId !== undefined) {
		form.set('postId', fields.postId);
	}
	if (fields.body !== undefined) {
		form.set('body', fields.body);
	}
	const request = new Request('http://localhost/community?/editPost', {
		method: 'POST',
		body: form
	});
	return { locals: { therapistId }, request } as unknown as ActionEvent;
}

beforeEach(() => {
	vi.clearAllMocks();
	isCommunityMemberMock.mockResolvedValue(true);
	postEditLimitMock.mockResolvedValue({ success: true });
});

describe('editPost', () => {
	it('returns 403 for a non-member before checking id, rate limit, or database', async () => {
		isCommunityMemberMock.mockResolvedValueOnce(false);

		const result = await editPost('therapist-1', '12', 'Updated');

		expect(result).toEqual({ ok: false, status: 403, message: 'Join the community first' });
		expect(postEditLimitMock).not.toHaveBeenCalled();
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 400 for invalid post ids without consuming rate limit', async () => {
		for (const badId of ['', 'abc', '0', '-5', '1.5']) {
			const result = await editPost('therapist-1', badId, 'Updated');
			expect(result).toEqual({ ok: false, status: 400, message: 'Invalid post id' });
		}
		expect(postEditLimitMock).not.toHaveBeenCalled();
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 400 when body exceeds max length or contains a NUL character', async () => {
		const tooLong = 'a'.repeat(MAX_POST_BODY_LENGTH + 1);
		const longResult = await editPost('therapist-1', '12', tooLong);
		expect(longResult).toEqual({
			ok: false,
			status: 400,
			message: `Post text can be at most ${MAX_POST_BODY_LENGTH} characters`
		});

		const nulResult = await editPost('therapist-1', '12', 'hello\u0000world');
		expect(nulResult).toEqual({
			ok: false,
			status: 400,
			message: "Your post contains a character that can't be saved"
		});

		expect(postEditLimitMock).not.toHaveBeenCalled();
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 429 when rate limited', async () => {
		postEditLimitMock.mockResolvedValueOnce({ success: false });

		const result = await editPost('therapist-1', '12', 'Updated');

		expect(result).toEqual({
			ok: false,
			status: 429,
			message: "You're editing too quickly. Please wait a minute and try again."
		});
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 404 when the post is missing, hidden, deleted, or belongs to another author', async () => {
		mockEditTransaction({ updatedRows: [] });

		const result = await editPost('therapist-1', '42', 'Updated');

		expect(result).toEqual({ ok: false, status: 404, message: 'Post not found' });
	});

	it('returns 404 for empty body on someone else’s post instead of leaking media presence', async () => {
		mockEditTransaction({ ownPostRows: [] });

		const result = await editPost('therapist-1', '42', '   ');

		expect(result).toEqual({ ok: false, status: 404, message: 'Post not found' });
	});

	it('returns 400 when clearing the body on a text-only post', async () => {
		mockEditTransaction({ ownPostRows: [{ id: 42 }], mediaRows: [] });

		const result = await editPost('therapist-1', '42', '   ');

		expect(result).toEqual({
			ok: false,
			status: 400,
			message: 'Add some text before saving'
		});
	});

	it('allows clearing the body on a post with attached media', async () => {
		const editedAt = new Date('2026-12-18T12:00:00.000Z');
		mockEditTransaction({
			ownPostRows: [{ id: 42 }],
			mediaRows: [{ id: 9 }],
			updatedRows: [{ body: '', editedAt }]
		});

		const result = await editPost('therapist-1', '42', '   ');

		expect(result).toEqual({
			ok: true,
			id: 42,
			body: '',
			editedAt: editedAt.toISOString()
		});
	});

	it('trims and saves updated text and returns editedAt', async () => {
		const editedAt = new Date('2026-12-18T12:30:00.000Z');
		mockEditTransaction({
			updatedRows: [{ body: 'Edited text', editedAt }]
		});

		const result = await editPost('therapist-1', '42', '  Edited text  ');

		expect(result).toEqual({
			ok: true,
			id: 42,
			body: 'Edited text',
			editedAt: editedAt.toISOString()
		});
	});
});

describe('listLatestPosts edited flag', () => {
	it('sets edited based on whether editedAt is non-null', async () => {
		const createdAt = new Date('2026-12-18T10:00:00.000Z');
		const editedAt = new Date('2026-12-18T11:00:00.000Z');

		selectMock
			.mockReturnValueOnce({
				from: () => ({
					innerJoin: () => ({
						innerJoin: () => ({
							where: () => ({
								orderBy: () => ({
									limit: async () => [
										{
											id: 2,
											body: 'Edited post',
											createdAt,
											editedAt,
											authorName: 'Asha',
											authorSlug: 'asha'
										},
										{
											id: 1,
											body: 'Fresh post',
											createdAt,
											editedAt: null,
											authorName: 'Bala',
											authorSlug: 'bala'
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
						orderBy: async () => []
					})
				})
			});

		const posts = await listLatestPosts();

		expect(posts.map((post) => ({ id: post.id, edited: post.edited }))).toEqual([
			{ id: 2, edited: true },
			{ id: 1, edited: false }
		]);
	});
});

describe('editPost form action', () => {
	it('returns { editedPost } when editing succeeds', async () => {
		const editedAt = new Date('2026-12-18T13:00:00.000Z');
		mockEditTransaction({
			updatedRows: [{ body: 'Updated body', editedAt }]
		});

		const result = await editPostAction(
			makeEditEvent('therapist-1', { postId: '7', body: 'Updated body' })
		);

		expect(result).toEqual({
			editedPost: {
				id: 7,
				body: 'Updated body',
				editedAt: editedAt.toISOString()
			}
		});
	});

	it('returns fail(status, { postMessage }) on failure', async () => {
		const badResult = await editPostAction(makeEditEvent('therapist-1', { body: 'Updated' }));
		expect(isActionFailure(badResult)).toBe(true);
		if (isActionFailure(badResult)) {
			expect(badResult.status).toBe(400);
			expect(badResult.data).toEqual({ postMessage: 'Invalid post id' });
		}

		mockEditTransaction({ updatedRows: [] });
		const notFoundResult = await editPostAction(
			makeEditEvent('therapist-1', { postId: '999', body: 'Updated' })
		);
		expect(isActionFailure(notFoundResult)).toBe(true);
		if (isActionFailure(notFoundResult)) {
			expect(notFoundResult.status).toBe(404);
			expect(notFoundResult.data).toEqual({ postMessage: 'Post not found' });
		}
	});
});
