import type { PageServerLoad } from './$types';
import { listSharedNotesForClient } from '$lib/server/notes';
import { parsePageParam } from '$lib/server/pageParam';

const PAGE_SIZE = 5;

export const load: PageServerLoad = async (event) => {
	const { client } = await event.parent();

	const page = parsePageParam(event.url.searchParams.get('page'));
	const sharedNotes = await listSharedNotesForClient(client.id, page, PAGE_SIZE);

	const notes = sharedNotes.rows.map((n) => ({
		id: n.id,
		date: n.createdAt.toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		}),
		text: n.body // markdown source, rendered client-side
	}));

	return {
		sharedNotes: notes,
		page,
		totalPages: Math.max(1, Math.ceil(sharedNotes.total / PAGE_SIZE))
	};
};
