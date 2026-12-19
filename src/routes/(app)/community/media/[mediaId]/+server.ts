import { error } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { communityGroup, communityPost, communityPostMedia } from '$lib/server/db/community.schema';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { postGroupIsVisible } from '$lib/server/community/permissions';
import { parsePostId } from '$lib/server/communityLikes';
import { signedUrl } from '$lib/server/storage';

// GET /community/media/<mediaId>
// Redirects to a fresh short-lived signed S3 URL for a post's photo or video so open feed tabs
// keep working past the 1-hour S3 signature expiry.
export const GET: RequestHandler = async ({ locals, params }) => {
	await requireCommunityMember(locals.therapistId!);

	const mediaId = parsePostId(params.mediaId);
	if (mediaId === null) {
		error(400, 'Invalid media id');
	}

	const [row] = await db
		.select({ s3Key: communityPostMedia.s3Key })
		.from(communityPostMedia)
		.innerJoin(communityPost, eq(communityPost.id, communityPostMedia.postId))
		.leftJoin(communityGroup, eq(communityGroup.id, communityPost.groupId))
		.where(
			and(
				eq(communityPostMedia.id, mediaId),
				isNull(communityPost.deletedAt),
				isNull(communityPost.hiddenAt),
				postGroupIsVisible()
			)
		);
	if (!row) {
		error(404, 'Media not found');
	}

	const url = await signedUrl(row.s3Key);
	return new Response(null, {
		status: 302,
		headers: {
			Location: url,
			'Cache-Control': 'private, no-store'
		}
	});
};
