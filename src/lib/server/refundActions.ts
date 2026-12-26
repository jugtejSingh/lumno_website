import { fail, type RequestEvent } from '@sveltejs/kit';
import { parseAmount } from '$lib/server/payments';
import { dismissDoubleCharge } from '$lib/server/sessionPayments';
import { recordManualRefund, refundViaRazorpay } from '$lib/server/paymentRefunds';

// Shared by /payments and /clients/[clientId], which both show the payment history list.
export function refundActions() {
	return {
		dismissDoubleCharge: async (event: RequestEvent) => {
			const therapistId = event.locals.therapistId!;
			const formData = await event.request.formData();
			const exceptionId = formData.get('exceptionId')?.toString() ?? '';
			const found = await dismissDoubleCharge(therapistId, exceptionId);
			if (!found) {
				return fail(404, { message: 'That alert could not be found. Refresh and try again.' });
			}
		},

		refundRazorpay: async (event: RequestEvent) => {
			const therapistId = event.locals.therapistId!;
			const formData = await event.request.formData();
			const paymentId = formData.get('paymentId')?.toString() ?? '';
			const amount = parseAmount(formData.get('amount'));
			if (amount === null) {
				return fail(400, { message: 'Enter the refund as a whole number of rupees.' });
			}
			const outcome = await refundViaRazorpay(therapistId, paymentId, amount);
			if (!outcome.ok) {
				return fail(400, { message: outcome.message });
			}
			return { refundStatus: outcome.status };
		},

		refundManual: async (event: RequestEvent) => {
			const therapistId = event.locals.therapistId!;
			const formData = await event.request.formData();
			const paymentId = formData.get('paymentId')?.toString() ?? '';
			const amount = parseAmount(formData.get('amount'));
			if (amount === null) {
				return fail(400, { message: 'Enter the refund as a whole number of rupees.' });
			}
			const outcome = await recordManualRefund(therapistId, paymentId, amount);
			if (!outcome.ok) {
				return fail(400, { message: outcome.message });
			}
			return { refundStatus: outcome.status };
		}
	};
}
