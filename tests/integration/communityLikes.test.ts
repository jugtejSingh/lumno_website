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
const likeRoute = await import('../../src/routes/(app)/community/posts/[postId]/like/+server');
const { resetDb, mkTherapist, mkSettings } = await import('./helpers');

type LikeEvent = Parameters<typeof likeRoute.PUT>[0];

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

function likeEvent(therapistId: string, postId: string | number): LikeEvent {
	return {
		locals: { therapistId },
		params: { postId: String(postId) }
	} as unknown as LikeEvent;
}

// The status of the error a handler throws (SvelteKit's error() throws an HttpError).
async function statusOf(promise: unknown): Promise<number> {
	try {
		await promise;
	} catch (err) {
		return (err as { status: number }).status;
	}
	throw new Error('expected the handler to throw');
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

		const first = await likeRoute.PUT(likeEvent(liker.id, postId));
		const second = await likeRoute.PUT(likeEvent(liker.id, postId));

		expect(await first.json()).toEqual({ liked: true });
		expect(await second.json()).toEqual({ liked: true });
		expect(await countLikeRows(postId, liker.id)).toBe(1);
	});

	it('unlikes, and unliking something never liked is fine', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const postId = await mkPost(author.id);

		const neverLiked = await likeRoute.DELETE(likeEvent(liker.id, postId));
		expect(await neverLiked.json()).toEqual({ liked: false });

		await likeRoute.PUT(likeEvent(liker.id, postId));
		await likeRoute.DELETE(likeEvent(liker.id, postId));
		expect(await countLikeRows(postId, liker.id)).toBe(0);
	});

	it("refuses a like on the author's own post", async () => {
		const author = await mkMember();
		const postId = await mkPost(author.id);

		expect(await statusOf(likeRoute.PUT(likeEvent(author.id, postId)))).toBe(400);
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

		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, deletedPostId)))).toBe(404);
		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, hiddenPostId)))).toBe(404);
		expect(await statusOf(likeRoute.DELETE(likeEvent(liker.id, hiddenPostId)))).toBe(404);
		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, 999999)))).toBe(404);
	});

	it('gives 400 for a post id that is not a positive whole number', async () => {
		const liker = await mkMember();

		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, 'abc')))).toBe(400);
		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, '0')))).toBe(400);
		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, '1.5')))).toBe(400);
	});

	it('gives 403 to someone who is not in the community', async () => {
		const author = await mkMember();
		const outsider = await mkTherapist();
		const postId = await mkPost(author.id);

		expect(await statusOf(likeRoute.PUT(likeEvent(outsider.id, postId)))).toBe(403);
	});

	it('gives 429 when the rate limit is used up, without saving the like', async () => {
		const author = await mkMember();
		const liker = await mkMember();
		const postId = await mkPost(author.id);
		likeLimit.mockResolvedValueOnce({ success: false });

		expect(await statusOf(likeRoute.PUT(likeEvent(liker.id, postId)))).toBe(429);
		expect(await countLikeRows(postId, liker.id)).toBe(0);
	});
});
