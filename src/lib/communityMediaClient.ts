import { uploadToS3 } from '$lib/resourceActionClient';
import type { LatestPost } from '$lib/types/community';

// Browser side of community posts with photos and videos. See $lib/server/communityMedia for
// the whole flow:
//   1. POST /community/posts/media    → an upload ticket for one file
//   2. POST the file straight to S3 with that ticket
//   3. POST /community/posts { body, media: [keys] } → the post is created
// The file itself never goes through our server.

// What POST /community/posts/media returns. Same shape as the server's MediaUploadTicket.
type MediaUploadTicket = {
	key: string;
	url: string;
	fields: Record<string, string>;
};

const GENERIC_ERROR_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_ERROR_MESSAGE = 'Network error — please try again';

// SvelteKit's error(400, '...') in a +server.ts sends back { "message": "..." }.
async function readErrorMessage(response: Response): Promise<string> {
	try {
		const errorBody = await response.json();
		if (errorBody && typeof errorBody.message === 'string') {
			return errorBody.message;
		}
	} catch {
		// not JSON, fall through to the generic message
	}
	return GENERIC_ERROR_MESSAGE;
}

async function postJson(url: string, payload: unknown): Promise<Response | null> {
	try {
		return await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
	} catch {
		return null;
	}
}

// Step 1: asks the server for permission to upload this one file.
async function requestMediaUploadTicket(
	file: File
): Promise<{ ticket: MediaUploadTicket } | { error: string }> {
	const response = await postJson('/community/posts/media', {
		contentType: file.type,
		sizeBytes: file.size
	});
	if (response === null) {
		return { error: NETWORK_ERROR_MESSAGE };
	}
	if (!response.ok) {
		return { error: await readErrorMessage(response) };
	}
	const ticket: MediaUploadTicket = await response.json();
	return { ticket };
}

// Steps 1 and 2 for one file. Returns the S3 key to send when creating the post.
export async function uploadMediaFile(file: File): Promise<{ key: string } | { error: string }> {
	const ticketResult = await requestMediaUploadTicket(file);
	if ('error' in ticketResult) {
		return ticketResult;
	}

	const uploaded = await uploadToS3(ticketResult.ticket, file);
	if (!uploaded.ok) {
		return { error: uploaded.message };
	}
	return { key: ticketResult.ticket.key };
}

// Step 3: creates the post. mediaKeys are in the order the media should show.
export async function createCommunityPost(
	body: string,
	mediaKeys: string[],
	groupId?: number
): Promise<{ post: LatestPost } | { error: string }> {
	// groupId is left out entirely for the main feed; the server rejects an empty one
	const payload: { body: string; media: string[]; groupId?: number } = { body, media: mediaKeys };
	if (groupId !== undefined) {
		payload.groupId = groupId;
	}
	const response = await postJson('/community/posts', payload);
	if (response === null) {
		return { error: NETWORK_ERROR_MESSAGE };
	}
	if (!response.ok) {
		return { error: await readErrorMessage(response) };
	}
	const result: { post: LatestPost } = await response.json();
	return { post: result.post };
}
