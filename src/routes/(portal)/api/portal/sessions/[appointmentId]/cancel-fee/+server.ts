import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appointment, client } from '$lib/server/db/schema';
import { getPaymentSettings } from '$lib/server/paymentSettings';
import { resolvePolicyOutcome } from '$lib/server/paymentPolicy';

export async function GET({ locals, params }) {
	if (!locals.clientId) {
		error(401, 'Please sign in');
	}

	// Filtering on appointment.clientId is the ownership check.
	const [row] = await db
		.select({
			startAt: appointment.startAt,
			packId: appointment.packId,
			therapistId: appointment.therapistId,
			rate: client.rate
		})
		.from(appointment)
		.innerJoin(client, eq(appointment.clientId, client.id))
		.where(and(eq(appointment.id, params.appointmentId), eq(appointment.clientId, locals.clientId)));
	if (!row) {
		error(404, 'That session could not be found');
	}

	const settings = await getPaymentSettings(row.therapistId);
	const outcome = resolvePolicyOutcome(row.startAt, settings, row.rate ?? 0);

	// Pack rule mirrors cancelAppointment in appointments.ts.
	if (row.packId !== null) {
		return json({ feeAmount: 0, packCreditsUsed: outcome.tier === 'full' ? 1 : 0 });
	}
	return json({ feeAmount: outcome.feeAmount, packCreditsUsed: 0 });
}
