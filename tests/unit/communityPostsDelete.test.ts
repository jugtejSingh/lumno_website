import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isActionFailure } from '@sveltejs/kit';

const { isCommunityMemberMock, deleteObjectMock, logErrorMock, transactionMock } = vi.hoisted(
	() => ({
		isCommunityMemberMock: vi.fn<(therapistId: string) => Promise<boolean>>(),
		deleteObjectMock: vi.fn<(key: string) => Promise<void>>(),
		logErrorMock: vi.fn(),
		transactionMock: vi.fn()
	})
);

vi.mock('$lib/server/communityMembership', () => ({
	isCommunityMember: isCommunityMemberMock
}));

vi.mock('$lib/server/storage', () => ({
	deleteObject: deleteObjectMock,
	signedUrl: vi.fn(async (key: string) => `https://signed.test/${key}`)
}));

vi.mock('$lib/server/log', () => ({
	logError: logErrorMock
}));

vi.mock('$lib/server/db', () => ({
	db: {
		transaction: transactionMock
	}
}));

vi.mock('$lib/server/rateLimit', () => ({
	communityLikeRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityCommentEditRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityPostEditRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityGroupCreateRatelimit: { limit: vi.fn(async () => ({ success: true })) },
	communityGroupMembershipRatelimit: { limit: vi.fn(async () => ({ success: true })) }
}));

const { deletePost } = await import('../../src/lib/server/communityPosts');
const communityPage = await import('../../src/routes/(app)/community/+page.server');

const deletePostAction = communityPage.actions.deletePost;
type ActionEvent = Parameters<typeof deletePostAction>[0];

function mockTransactionResult(mediaKeys: string[], deletedRows: { id: number }[]) {
	transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
		const tx = {
			select: () => ({
				from: () => ({
					innerJoin: () => ({
						where: async () => mediaKeys.map((s3Key) => ({ s3Key }))
					})
				})
			}),
			delete: () => ({
				where: () => ({
					returning: async () => deletedRows
				})
			})
		};
		return fn(tx);
	});
}

function makeDeleteEvent(therapistId: string, postId?: string): ActionEvent {
	const form = new FormData();
	if (postId !== undefined) {
		form.set('postId', postId);
	}
	const request = new Request('http://localhost/community?/deletePost', {
		method: 'POST',
		body: form
	});
	return { locals: { therapistId }, request } as unknown as ActionEvent;
}

beforeEach(() => {
	vi.clearAllMocks();
	isCommunityMemberMock.mockResolvedValue(true);
	deleteObjectMock.mockResolvedValue(undefined);
});

describe('deletePost', () => {
	it('returns 403 for a non-member before touching the database', async () => {
		isCommunityMemberMock.mockResolvedValueOnce(false);

		const result = await deletePost('therapist-1', '12');

		expect(result).toEqual({ ok: false, status: 403, message: 'Join the community first' });
		expect(transactionMock).not.toHaveBeenCalled();
		expect(deleteObjectMock).not.toHaveBeenCalled();
	});

	it('returns 400 for invalid post ids', async () => {
		for (const badId of ['', 'abc', '0', '-5', '1.5']) {
			const result = await deletePost('therapist-1', badId);
			expect(result).toEqual({ ok: false, status: 400, message: 'Invalid post id' });
		}
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 404 when the post is missing or belongs to another author', async () => {
		mockTransactionResult([], []);

		const result = await deletePost('therapist-1', '42');

		expect(result).toEqual({ ok: false, status: 404, message: 'Post not found' });
		expect(deleteObjectMock).not.toHaveBeenCalled();
	});

	it('hard-deletes a post with no media', async () => {
		mockTransactionResult([], [{ id: 42 }]);

		const result = await deletePost('therapist-1', '42');

		expect(result).toEqual({ ok: true });
		expect(deleteObjectMock).not.toHaveBeenCalled();
	});

	it('hard-deletes a post and removes all attached media objects from storage', async () => {
		const keys = ['community/posts/t1/a', 'community/posts/t1/b'];
		mockTransactionResult(keys, [{ id: 42 }]);

		const result = await deletePost('therapist-1', '42');

		expect(result).toEqual({ ok: true });
		expect(deleteObjectMock).toHaveBeenCalledTimes(2);
		expect(deleteObjectMock).toHaveBeenNthCalledWith(1, keys[0]);
		expect(deleteObjectMock).toHaveBeenNthCalledWith(2, keys[1]);
	});

	it('still succeeds and logs if deleting a storage object fails', async () => {
		const keys = ['community/posts/t1/a', 'community/posts/t1/b'];
		mockTransactionResult(keys, [{ id: 42 }]);
		const storageErr = new Error('S3 unavailable');
		deleteObjectMock.mockRejectedValueOnce(storageErr).mockResolvedValueOnce(undefined);

		const result = await deletePost('therapist-1', '42');

		expect(result).toEqual({ ok: true });
		expect(logErrorMock).toHaveBeenCalledWith('communityPosts.delete', storageErr, {
			postId: 42,
			key: keys[0]
		});
		expect(deleteObjectMock).toHaveBeenCalledTimes(2);
	});
});

describe('deletePost form action', () => {
	it('returns { deletedPost: true } when deleting succeeds', async () => {
		mockTransactionResult([], [{ id: 7 }]);

		const result = await deletePostAction(makeDeleteEvent('therapist-1', '7'));

		expect(result).toEqual({ deletedPost: true });
	});

	it('returns fail(status, { postMessage }) on failure or missing postId', async () => {
		const badResult = await deletePostAction(makeDeleteEvent('therapist-1'));
		expect(isActionFailure(badResult)).toBe(true);
		if (isActionFailure(badResult)) {
			expect(badResult.status).toBe(400);
			expect(badResult.data).toEqual({ postMessage: 'Invalid post id' });
		}

		mockTransactionResult([], []);
		const notFoundResult = await deletePostAction(makeDeleteEvent('therapist-1', '999'));
		expect(isActionFailure(notFoundResult)).toBe(true);
		if (isActionFailure(notFoundResult)) {
			expect(notFoundResult.status).toBe(404);
			expect(notFoundResult.data).toEqual({ postMessage: 'Post not found' });
		}
	});
});
