import { invalidateAll } from '$app/navigation';
import { toast } from 'svelte-sonner';

// Razorpay "Pay now" for the portal payments page (automatic mode only).

export type InvoiceCheckout = {
	orderId: string;
	key: string;
	amountMinor: number;
	therapistName: string;
};

export const PAY_ERRORS: Record<string, string> = {
	invoice_not_found: 'That invoice could not be found.',
	not_payable: 'That invoice is no longer payable.',
	currency_unsupported: 'Online payment is not available for this practice.',
	payments_unavailable: 'Your practitioner is not set up to take payments right now.',
	checkout_failed: 'Could not start checkout. Please try again.'
};

function loadCheckoutScript(): Promise<void> {
	return new Promise((resolve, reject) => {
		if (window.Razorpay) {
			resolve();
			return;
		}
		const script = document.createElement('script');
		script.src = 'https://checkout.razorpay.com/v1/checkout.js';
		script.onload = () => resolve();
		script.onerror = () => reject(new Error('failed to load checkout script'));
		document.head.appendChild(script);
	});
}

// Webhook usually lands a few seconds after Checkout closes.
const SECOND_REFRESH_DELAY_MS = 5000;
// A timer firing this much late means the phone was asleep.
const LATE_TIMER_THRESHOLD_MS = 5000;
// Gives the network time to come back after the phone wakes.
const WAKE_UP_WAIT_MS = 2000;

// Why: iPhones fire paused timers the moment the page is visible, before the network is
// back, so an immediate refresh fails and SvelteKit shows the error page.
function refreshAfterPaymentWhenReady() {
	const refresh = () => {
		invalidateAll();
	};
	const scheduledAt = Date.now();

	setTimeout(() => {
		const lateByMs = Date.now() - scheduledAt - SECOND_REFRESH_DELAY_MS;

		if (!navigator.onLine) {
			window.addEventListener('online', () => setTimeout(refresh, WAKE_UP_WAIT_MS), { once: true });
			return;
		}
		if (lateByMs > LATE_TIMER_THRESHOLD_MS) {
			setTimeout(refresh, WAKE_UP_WAIT_MS);
			return;
		}
		refresh();
	}, SECOND_REFRESH_DELAY_MS);
}

// onclosed runs when checkout finishes or is dismissed, so the page can clear its
// "Opening…" state.
export async function openInvoiceCheckout(checkout: InvoiceCheckout, onclosed: () => void) {
	try {
		await loadCheckoutScript();
		new window.Razorpay({
			key: checkout.key,
			order_id: checkout.orderId,
			amount: checkout.amountMinor,
			currency: 'INR',
			name: checkout.therapistName,
			// The webhook flips the invoice to paid; this is just UX feedback.
			handler: () => {
				toast.success('Payment received — updating your invoice…');
				onclosed();
				invalidateAll();
				// The webhook usually lands a few seconds after Checkout closes, so
				// the first refresh often still sees "unpaid". One more catches it.
				// shortcut: fixed delays, no check that the invoice is paid; poll until paid if this proves flaky.
				refreshAfterPaymentWhenReady();
			},
			modal: { ondismiss: () => onclosed() }
		}).open();
	} catch {
		toast.error('Could not open checkout. Please try again.');
		onclosed();
	}
}
