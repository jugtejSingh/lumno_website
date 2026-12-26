import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { auth } from '$lib/server/auth';
import { isValidEmail } from '$lib/isValidEmail';
import { logError } from '$lib/server/log';

export const actions: Actions = {
	requestReset: async (event) => {
		const formData = await event.request.formData();
		const email = formData.get('email')?.toString().trim() ?? '';

		if (!email || !isValidEmail(email)) {
			return fail(400, { message: 'Enter a valid email address.' });
		}

		// Only the exact value 'client' counts; anything else is treated as a therapist.
		const from = formData.get('from')?.toString();
		let redirectTo = '/login/reset-password';
		if (from === 'client') {
			redirectTo = '/login/reset-password?from=client';
		}

		try {
			await auth.api.requestPasswordReset({
				body: { email, redirectTo },
				headers: event.request.headers
			});
		} catch (error) {
			// Never shown to the user: a visible failure would reveal whether the account exists.
			logError('login.forgotPassword', error);
		}

		return { sent: true };
	}
};
