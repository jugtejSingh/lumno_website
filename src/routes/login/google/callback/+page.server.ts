import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { auth } from '$lib/server/auth';
import { destinationFor, destinationForRole } from '$lib/server/destination';

export const load: PageServerLoad = async (event) => {
	// Fail safe: only an exact 'Therapist' round-trips to the practitioner side below. A
	// missing/mangled/replayed param defaults to Client, which never creates anything (see
	// signInGoogleAction in $lib/server/loginActions).
	let role: 'Therapist' | 'Client';
	if (event.url.searchParams.get('role') === 'Therapist') {
		role = 'Therapist';
	} else {
		role = 'Client';
	}

	if (!event.locals.user) {
		if (role === 'Client') {
			return redirect(302, '/login/client');
		}
		return redirect(302, '/login');
	}

	if (role === 'Client') {
		const clientDestination = await destinationForRole(event.locals.user.id, 'Client');
		if (clientDestination) {
			return redirect(302, clientDestination);
		}
		// signed in fine, but nobody has invited this Google account as a client —
		// drop the session, or /login/client would wave it through as a therapist
		await auth.api.signOut({ headers: event.request.headers });
		return redirect(302, '/login/client?error=no_client_profile');
	}

	// From the Log in tab, a practice goes to /dashboard and a client who only wanted to log in
	// goes to their portal. From Register, only a practice counts, so a client who wants to
	// become a practitioner too gets the question.
	const startedOnLoginTab = event.url.searchParams.get('from') === 'login';
	let destination: '/dashboard' | '/portal' | null;
	if (startedOnLoginTab) {
		destination = await destinationFor(event.locals.user.id);
	} else {
		destination = await destinationForRole(event.locals.user.id, 'Therapist');
	}
	if (destination) {
		return redirect(302, destination);
	}

	// No practice yet (usually the first Google sign-in). Nothing is created here: the person
	// says whether they're a practitioner first, and only that answer creates the practice.
	return redirect(302, '/login/who-are-you');
};
