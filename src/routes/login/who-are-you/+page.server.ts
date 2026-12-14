import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { clientFor, therapistFor } from '$lib/server/destination';
import { createTherapistProfile } from '$lib/server/therapistProfile';

// "Who are you?" for someone who is logged in but has no practice yet: usually their first
// Google sign-in, since better-auth creates the login before our code runs. Nothing turns
// a login into a practice until the person picks "I'm a practitioner" here. Clients who found
// the practitioner sign-up by mistake pick "My practitioner invited me" instead.

async function isAlreadyPractitioner(userId: string): Promise<boolean> {
	const therapistRow = await therapistFor(userId);
	return therapistRow !== null;
}

async function isAlreadyClient(userId: string): Promise<boolean> {
	const clientRow = await clientFor(userId);
	return clientRow !== null;
}

// therapist.user_id is unique, so a second click (or two tabs) racing the first one fails
// with Postgres' unique-violation code. The practice exists either way.
function isUniqueViolation(error: unknown): boolean {
	if (!(error instanceof Error)) {
		return false;
	}
	const cause = error.cause;
	if (!(cause instanceof Error) || !('code' in cause)) {
		return false;
	}
	return cause.code === '23505';
}

// The same practice the Google callback used to create straight away, with the Google photo.
async function createPracticeForGoogleUser(userId: string, photoUrl: string | null) {
	try {
		await createTherapistProfile(userId, { photoUrl });
	} catch (error) {
		if (isUniqueViolation(error)) {
			return;
		}
		throw error;
	}
}

export const load: PageServerLoad = async (event) => {
	const signedInUser = event.locals.user;
	if (!signedInUser) {
		return redirect(302, '/login');
	}
	// people who already have a practice never see the question
	if (await isAlreadyPractitioner(signedInUser.id)) {
		return redirect(302, '/dashboard');
	}
	return {};
};

export const actions: Actions = {
	practitioner: async (event) => {
		const signedInUser = event.locals.user;
		if (!signedInUser) {
			return redirect(302, '/login');
		}
		// a double-click lands here twice; the second one just goes on to the dashboard
		if (!(await isAlreadyPractitioner(signedInUser.id))) {
			const photoUrl = signedInUser.image ?? null;
			await createPracticeForGoogleUser(signedInUser.id, photoUrl);
		}
		return redirect(302, '/dashboard');
	},

	invited: async (event) => {
		const signedInUser = event.locals.user;
		if (!signedInUser) {
			return redirect(302, '/login/client');
		}
		// a practitioner never sees this page (load sends them on), but a stale tab or the back
		// button can still post here; don't log them out
		if (await isAlreadyPractitioner(signedInUser.id)) {
			return redirect(302, '/dashboard');
		}
		// already a client of someone: nothing to wait for, so straight to their portal
		if (await isAlreadyClient(signedInUser.id)) {
			return redirect(302, '/portal');
		}
		// They stay logged in: when they open the invite link in this browser, the invite page
		// sees the same email and goes straight to "Join", with no second sign-in.
		return redirect(302, '/login/client?invited=1');
	}
};
