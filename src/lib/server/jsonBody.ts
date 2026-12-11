import { error } from '@sveltejs/kit';

// The JSON object a request was sent with. Anything else (bad JSON, an array, a bare value)
// is answered with a 400, so callers can read fields straight off the result.
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
	let parsed: unknown;
	try {
		parsed = await request.json();
	} catch {
		error(400, 'Invalid JSON body');
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		error(400, 'Invalid JSON body');
	}
	return parsed as Record<string, unknown>;
}
