import { describe, it, expect, beforeEach, vi } from 'vitest';

// Upstash is replaced: these tests check the database side of liking
const { likeLimit } = vi.hoisted(() => ({
	likeLimit: vi.fn(async () => ({ success: true }))
}));
vi.mock('$lib/server/rateLimit', () => ({
	communityLikeRatelimit: { limit: likeLimit }
}));

const { db } = await import('$lib/server/db');
const { eq, and } = await import('drizzle-orm');
const { communityPost, communityPostLike } = await import('$lib/server/db/community.schema');
const { isActionFailure } = await import('@sveltejs/kit');
const communityPage = await import('../../src/routes/(app)/community/+page.server');
const { resetDb, mkTherapist, mkSettings } = await import('./helpers');

type ActionEvent = Parameters<(typeof communityPage.actions)['like']>[0];

const likeAction = communityPage.actions.like;
const unlikeAction = communityPage.actions.unlike;

beforeEach(async () => {
	await resetDb();
	vi.clearAllMocks();
});

async function mkMember() {
	const therapist = await mkTherapist();
	await mkSettings(therapist.id, { referralVisible: true });
	return therapist;
}

async function mkPost(authorTherapistId: string) {
	const [row] = await db
		.insert(communityPost)
		.values({ therapistId: authorTherapistId, body: 'Hello colleagues' })
		.returning({ id: communityPost.id });
	return row.id;
}

// A like/unlike form post from this therapist. A new Request each time: a body is read once.
function likeEvent(therapistId: string, postId: string | number): ActionEvent {
	const form = new FormData();
	form.set('postId', String(postId));
	const request = new Request('http://localhost/community', { method: 'POST', body: form });
	return { locals: { therapistId }, request } as unknown as ActionEvent;
}

// The status an action answered with: the fail() status, or 200 when it succeeded.
async function statusOf(promise: unknown): Promise<number> {
	const result = await promise;
	if (isActionFailure(result)) {
		return result.status;
	}
	return 200;
}

async function countLikeRows(postId: number, therapistId: string): Promise<number> {
	const rows = await db
		.select()
		.from(communityPostLike)
		.where(
			and(eq(communityPostLike.postId, postId), eq(communityPostLike.therapistId, therapistId))
		);
	return rows.length;
}

describe('liking and unliking', () => {
	it('likes once even when sent twice', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const postId = await mkPost(author.id);

		const first = await likeAction(likeEvent(liker.id, postId));
		const second = await likeAction(likeEvent(liker.id, postId));

		expect(first).toEqual({ liked: true });
		expect(second).toEqual({ liked: true });
		expect(await countLikeRows(postId, liker.id)).toBe(1);
	});

	it('unlikes, and unliking something never liked is fine', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const postId = await mkPost(author.id);

		const neverLiked = await unlikeAction(likeEvent(liker.id, postId));
		expect(neverLiked).toEqual({ liked: false });

		await likeAction(likeEvent(liker.id, postId));
		await unlikeAction(likeEvent(liker.id, postId));
		expect(await countLikeRows(postId, liker.id)).toBe(0);
	});

	it("refuses a like on the author's own post", async () => {
		const author = await mkMember();
		const postId = await mkPost(author.id);

		expect(await statusOf(likeAction(likeEvent(author.id, postId)))).toBe(400);
		expect(await countLikeRows(postId, author.id)).toBe(0);
	});

	it('gives 404 for deleted, hidden and missing posts', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const deletedPostId = await mkPost(author.id);
		const hiddenPostId = await mkPost(author.id);
		await db
			.update(communityPost)
			.set({ deletedAt: new Date() })
			.where(eq(communityPost.id, deletedPostId));
		await db
			.update(communityPost)
			.set({ hiddenAt: new Date() })
			.where(eq(communityPost.id, hiddenPostId));

		expect(await statusOf(likeAction(likeEvent(liker.id, deletedPostId)))).toBe(404);
		expect(await statusOf(likeAction(likeEvent(liker.id, hiddenPostId)))).toBe(404);
		expect(await statusOf(unlikeAction(likeEvent(liker.id, hiddenPostId)))).toBe(404);
		expect(await statusOf(likeAction(likeEvent(liker.id, 999999)))).toBe(404);
	});

	it('gives 400 for a post id that is not a positive whole number', async () => {
		const liker = await mkMember();

		expect(await statusOf(likeAction(likeEvent(liker.id, 'abc')))).toBe(400);
		expect(await statusOf(likeAction(likeEvent(liker.id, '0')))).toBe(400);
		expect(await statusOf(likeAction(likeEvent(liker.id, '1.5')))).toBe(400);
	});

	it('gives 403 to someone who is not in the community', async () => {
		const author = await mkMember();
		const outsider = await mkTherapist();
		const postId = await mkPost(author.id);

		expect(await statusOf(likeAction(likeEvent(outsider.id, postId)))).toBe(403);
	});

	it('gives 429 when the rate limit is used up, without saving the like', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const postId = await mkPost(author.id);
		likeLimit.mockResolvedValueOnce({ success: false });

		expect(await statusOf(likeAction(likeEvent(liker.id, postId)))).toBe(429);
		expect(await countLikeRows(postId, liker.id)).toBe(0);
	});
});
