import type { PageServerLoad } from './$types';
import { listReferralTherapists } from '$lib/server/referrals';
import { parsePageParam } from '$lib/server/pageParam';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	// wait for the membership redirect in +layout.server.ts before loading any member data
	await parent();

	const page = parsePageParam(url.searchParams.get('page'));
	const q = url.searchParams.get('q') ?? '';

	const result = await listReferralTherapists(locals.therapistId!, { page, q });
	return { ...result, q };
};
