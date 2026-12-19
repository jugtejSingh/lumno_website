import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import { findGroupForPosting } from '$lib/server/communityGroups';
import { checkPostBody, createPost, listLatestPosts } from '$lib/server/communityPosts';
import {
	deleteMediaKeysBestEffort,
	lockVerifiedMedia,
	verifyUploadedMedia,
	type MediaVerifyError
} from '$lib/server/communityMedia';
import { MAX_MEDIA_BYTES_PER_POST, MAX_MEDIA_PER_POST, formatMegabytes } from '$lib/communityMedia';
import { communityPostRatelimit } from '$lib/server/rateLimit';
import { readJsonObject } from '$lib/server/jsonBody';
import { isUniqueViolation } from '$lib/server/dbErrors';

const MEDIA_ERROR_MESSAGES: Record<MediaVerifyError, string> = {
	invalid: `Attach up to ${MAX_MEDIA_PER_POST} photos or videos`,
	bad_key: "One of the files couldn't be found. Please upload it again.",
	not_uploaded: "One of the files didn't finish uploading or isn't a supported photo or video",
	too_large_total: `The photos and videos on a post can add up to at most ${formatMegabytes(MAX_MEDIA_BYTES_PER_POST, 'down')}`
};

// GET /community/posts
// The newest posts for the viewer (main feed plus their groups), with their photos and videos.
export const GET: RequestHandler = async ({ locals }) => {
	await requireCommunityMember(locals.therapistId!);

	const posts = await listLatestPosts(locals.therapistId!);
	return json({ posts });
};

// POST /community/posts   { "body"?: "...", "media"?: ["<key>", ...], "groupId"?: 12 }
// Creates a post in the main feed, or in a group when groupId is given (you must be an active
// member of it: 400 for a bad id, 403 otherwise). Needs text, media, or both. media keys come from
// POST /community/posts/media, in the order they should show. Returns 201 { post }.
// Validation runs before the limiter so a bad request doesn't use up the hour's posts.
export const POST: RequestHandler = async ({ locals, request }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	const requestBody = await readJsonObject(request);

	const bodyCheck = checkPostBody(requestBody.body, true);
	if (!bodyCheck.ok) {
		error(400, bodyCheck.message);
	}
	const postText = bodyCheck.body;

	const mediaResult = await verifyUploadedMedia(therapistId, requestBody.media);
	if ('error' in mediaResult) {
		error(400, MEDIA_ERROR_MESSAGES[mediaResult.error]);
	}
	const media = mediaResult.media;

	if (postText === '' && media.length === 0) {
		error(400, 'Add some text or a photo or video');
	}

	let group = null;
	const rawGroupId = requestBody.groupId;
	if (rawGroupId !== undefined && rawGroupId !== null) {
		const groupResult = await findGroupForPosting(therapistId, rawGroupId);
		if (!groupResult.ok) {
			error(groupResult.status, groupResult.message);
		}
		group = groupResult.group;
	}

	const { success } = await communityPostRatelimit.limit(therapistId);
	if (!success) {
		error(429, "You've posted a lot in the last hour. Please try again later.");
	}

	const locked = await lockVerifiedMedia(therapistId, media);
	if (!locked.ok) {
		error(400, 'One of these files is already on another post');
	}

	const author = {
		therapistId,
		name: locals.user!.name,
		slug: locals.therapist!.slug
	};

	let post;
	try {
		post = await createPost(author, postText, locked.media, group);
	} catch (err) {
		// the same upload key sent again, e.g. a double-clicked Post button
		if (isUniqueViolation(err)) {
			error(400, 'One of these files is already on another post');
		}
		await deleteMediaKeysBestEffort(locked.finalKeys, 'communityPosts.createCleanup');
		throw err;
	}

	await deleteMediaKeysBestEffort(locked.stagingKeys, 'communityPosts.stagingCleanup');
	return json({ post }, { status: 201 });
};
