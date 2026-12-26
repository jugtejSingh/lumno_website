import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '$lib/server/auth';
import { describeAuthError } from '$lib/server/authErrors';

function isClientFrom(value: string | null | undefined): boolean {
	return value === 'client';
}

export const load: PageServerLoad = async ({ url }) => {
	const token = url.searchParams.get('token') ?? '';
	const errorCode = url.searchParams.get('error');
	const linkInvalid = !token || errorCode === 'INVALID_TOKEN';
	const isClient = isClientFrom(url.searchParams.get('from'));

	return { token, linkInvalid, isClient };
};

export const actions: Actions = {
	resetPassword: async (event) => {
		const formData = await event.request.formData();
		const token = formData.get('token')?.toString() ?? '';
		const from = formData.get('from')?.toString() ?? '';
		const password = formData.get('password')?.toString() ?? '';
		const confirmPassword = formData.get('confirmPassword')?.toString() ?? '';

		if (!token) {
			return fail(400, { message: 'This link has expired. Request a new one.' });
		}
		if (!password) {
			return fail(400, { message: 'Enter a new password.' });
		}
		if (password !== confirmPassword) {
			return fail(400, { message: "Passwords don't match." });
		}

		try {
			await auth.api.resetPassword({
				body: { newPassword: password, token },
				headers: event.request.headers
			});
		} catch (error) {
			const failure = describeAuthError(
				'login.resetPassword',
				error,
				'Could not reset your password. Please try again.'
			);
			return fail(failure.status, { message: failure.message });
		}

		// redirect throws, so it stays outside the try/catch
		let destination = '/login?passwordReset=1';
		if (isClientFrom(from)) {
			destination = '/login/client?passwordReset=1';
		}
		redirect(302, destination);
	}
};
