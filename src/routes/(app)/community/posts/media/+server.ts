import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireCommunityMember } from '$lib/server/communityMembership';
import {
	checkMediaUploadRequest,
	createMediaUploadTicket,
	type MediaUploadRequestError
} from '$lib/server/communityMedia';
import { communityMediaUploadRatelimit } from '$lib/server/rateLimit';
import { readJsonObject } from '$lib/server/jsonBody';

const UPLOAD_ERROR_MESSAGES: Record<MediaUploadRequestError, string> = {
	bad_type: 'Only JPEG, PNG or WebP photos and MP4 videos can be shared',
	too_large: 'Photos can be up to 10 MB and videos up to 100 MB'
};

// POST /community/posts/media   { "contentType": "image/jpeg", "sizeBytes": 123456 }
// Step 1 of attaching a photo or video: returns 201 { key, url, fields }. The browser then
// POSTs the file to `url` with `fields` (S3 only accepts that key, type and size), and sends
// `key` in the media list when creating the post. The ticket expires after 5 minutes.
export const POST: RequestHandler = async ({ locals, request }) => {
	const therapistId = locals.therapistId!;
	await requireCommunityMember(therapistId);

	const requestBody = await readJsonObject(request);

	const checked = checkMediaUploadRequest(requestBody.contentType, requestBody.sizeBytes);
	if ('error' in checked) {
		error(400, UPLOAD_ERROR_MESSAGES[checked.error]);
	}

	const { success } = await communityMediaUploadRatelimit.limit(therapistId);
	if (!success) {
		error(429, "You've uploaded a lot in the last hour. Please try again later.");
	}

	const ticket = await createMediaUploadTicket(therapistId, checked.contentType, checked.kind);
	return json(ticket, { status: 201 });
};
