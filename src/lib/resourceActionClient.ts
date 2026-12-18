import { deserialize } from '$app/forms';
import type { ResourceUploadTicket } from '$lib/types/resources';

// Browser side of the resource form actions (see $lib/server/resourceActions).
// Posts to ?/<action> on the current page, so it works on both /clients and /portal.

type ActionOutcome = { ok: true; data: Record<string, unknown> } | { ok: false; message: string };

export async function postResourceAction(
	action: string,
	fields: Record<string, string>
): Promise<ActionOutcome> {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		body.append(key, value);
	}

	let response: Response;
	try {
		response = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
	} catch {
		return { ok: false, message: 'Network error — please try again' };
	}

	const result = deserialize(await response.text());
	if (result.type === 'success') {
		return { ok: true, data: result.data ?? {} };
	}
	if (result.type === 'failure') {
		const message = result.data?.resourceMessage;
		if (typeof message === 'string') {
			return { ok: false, message };
		}
	}
	return { ok: false, message: 'Something went wrong. Please try again.' };
}

export type UploadToS3Result = { ok: true } | { ok: false; message: string };

const DEFAULT_UPLOAD_ERROR_MESSAGE = "The file couldn't be uploaded. Please try again.";
const FILE_TOO_LARGE_ERROR_MESSAGE = 'This file is bigger than storage allows.';

function decodeXmlEntities(text: string): string {
	return text
		.replaceAll('&amp;', '&')
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&apos;', "'");
}

function extractXmlTag(xml: string, tagName: string): string | null {
	const match = xml.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, 'i'));
	if (!match) {
		return null;
	}
	const decoded = decodeXmlEntities(match[1].trim());
	return decoded === '' ? null : decoded;
}

// Reads an S3 or Supabase Storage error body (JSON or XML) into a user-facing message.
export function parseS3UploadError(status: number, rawBody: string): string {
	if (status === 413) {
		return FILE_TOO_LARGE_ERROR_MESSAGE;
	}

	const trimmed = rawBody.trim();
	if (trimmed !== '') {
		try {
			const parsed = JSON.parse(trimmed) as { message?: unknown; error?: unknown };
			if (typeof parsed.message === 'string' && parsed.message.trim() !== '') {
				return parsed.message.trim();
			}
			if (typeof parsed.error === 'string' && parsed.error.trim() !== '') {
				return parsed.error.trim();
			}
		} catch {
			// not JSON; try S3 XML below
		}

		const code = extractXmlTag(trimmed, 'Code');
		if (code === 'EntityTooLarge' || code === 'MaxSizeExceeded') {
			return FILE_TOO_LARGE_ERROR_MESSAGE;
		}
		const xmlMessage = extractXmlTag(trimmed, 'Message');
		if (xmlMessage !== null) {
			return xmlMessage;
		}
	}

	return DEFAULT_UPLOAD_ERROR_MESSAGE;
}

// The browser → S3 leg. Field order matters: S3 requires `file` to come last.
export async function uploadToS3(
	ticket: ResourceUploadTicket,
	file: File
): Promise<UploadToS3Result> {
	const body = new FormData();
	for (const [key, value] of Object.entries(ticket.fields)) {
		body.append(key, value);
	}
	body.append('file', file);

	let response: Response;
	try {
		response = await fetch(ticket.url, { method: 'POST', body });
	} catch {
		return { ok: false, message: 'Network error — please try again' };
	}

	if (response.ok) {
		return { ok: true };
	}

	let errorText = '';
	try {
		errorText = await response.text();
	} catch {
		// fall through to status-based / default message
	}
	return { ok: false, message: parseS3UploadError(response.status, errorText) };
}
