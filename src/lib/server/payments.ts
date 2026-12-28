import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import { db, type DbOrTx } from '$lib/server/db';
import {
	payment,
	paymentPack,
	appointment,
	client,
	paymentRefund,
	razorpayReconcileException
} from '$lib/server/db/schema';

// Callers that need pack-consumption or reschedule-link updates to be atomic with an
// appointment insert/update pass their `db.transaction` callback's `tx` here instead of
// letting these functions fall back to the module-level `db`.
type Executor = DbOrTx;

// A session's charge is created when it's booked, but only shows as due (to the therapist
// and the client) from this long before the session starts.
const CHARGE_VISIBLE_BEFORE_MS = 2 * 24 * 60 * 60 * 1000;

// Ad-hoc charges (no appointment) and cancelled sessions (cancellation fee) are always
// visible. The query must left-join `appointment` on payment.appointmentId.
function chargeIsVisible() {
	return or(
		isNull(payment.appointmentId),
		eq(appointment.status, 'cancelled'),
		lte(appointment.startAt, new Date(Date.now() + CHARGE_VISIBLE_BEFORE_MS))
	);
}

// Therapist-side rule: an unpaid session charge only counts as owed once the session has
// started. Ad-hoc charges, pack purchases and cancelled sessions count straight away.
// The client portal keeps chargeIsVisible (2 days ahead). Must left-join `appointment`.
function countsAsUnpaid() {
	return or(isNull(payment.appointmentId), eq(appointment.status, 'cancelled'), lte(appointment.startAt, new Date()));
}

// Join condition for a payment's pending or processed refund. The partial unique index
// allows one per payment, so joining it never multiplies rows.
function liveRefundOnPayment() {
	return and(eq(paymentRefund.paymentId, payment.id), inArray(paymentRefund.status, ['pending', 'processed']));
}

// What the therapist keeps from a payment: its amount minus any pending or processed
// refund. Pending counts as gone, since that money is already on its way back.
// The query must left-join paymentRefund on liveRefundOnPayment().
function keptAmount() {
	return sql`(${payment.amount} - coalesce(${paymentRefund.amount}, 0))`;
}

// Cap of ₹10,00,000, far below the integer column limit.
export const MAX_RUPEES = 1_000_000;

export const RATE_ERROR_MESSAGE = 'Enter a whole number of rupees, up to ₹10,00,000.';

export function parseAmount(raw: FormDataEntryValue | null): number | null {
	const amount = Number(raw);
	// amount is a whole-rupee integer column — a fractional value would otherwise
	// pass through and get silently rounded by Postgres's float->integer cast.
	if (!Number.isInteger(amount) || amount < 1) {
		return null;
	}
	if (amount > MAX_RUPEES) {
		return null;
	}
	return amount;
}

/**
 * Parses a client's session rate from a form field.
 * Blank means "no rate" (null). Otherwise it must be a whole number of rupees
 * from 0 (free client) up to MAX_RUPEES, or the result is 'invalid'.
 */
export function parseRate(raw: string): number | null | 'invalid' {
	const trimmed = raw.trim();
	if (trimmed === '') {
		return null;
	}
	const rate = Number(trimmed);
	if (!Number.isInteger(rate)) {
		return 'invalid';
	}
	if (rate < 0 || rate > MAX_RUPEES) {
		return 'invalid';
	}
	return rate;
}

// ---- single-session / ad-hoc charges ----------------------------------

// exactly one of clientId/customName — same convention as the payment table itself
export type NewPaymentInput =
	| { clientId: string; customName?: never; appointmentId?: string | null; amount: number; note?: string | null }
	| { clientId?: never; customName: string; appointmentId?: string | null; amount: number; note?: string | null };

export async function addCharge(therapistId: string, input: NewPaymentInput, executor: Executor = db) {
	const [row] = await executor
		.insert(payment)
		.values({
			therapistId,
			clientId: input.clientId ?? null,
			customName: input.customName ?? null,
			appointmentId: input.appointmentId ?? null,
			amount: input.amount,
			note: input.note ?? null
		})
		.returning();
	return row;
}

export async function updatePayment(
	therapistId: string,
	paymentId: string,
	input: { amount?: number; note?: string | null }
): Promise<'updated' | 'not_found' | 'paid'> {
	const set: PgUpdateSetSource<typeof payment> = { ...input };
	const conditions = [eq(payment.id, paymentId), eq(payment.therapistId, therapistId)];
	if (input.amount !== undefined) {
		// A paid amount is the record of money received, so only an unpaid charge can be
		// repriced. The check sits in the update itself, so a payment captured in the same
		// moment is kept. Its Razorpay order was minted for the old amount, so drop it and
		// the next "Pay now" creates a fresh one (the orphaned order just expires).
		conditions.push(eq(payment.status, 'unpaid'));
		set.razorpayOrderId = null;
		set.razorpayOrderCreatedAt = null;
	}
	const rows = await db
		.update(payment)
		.set(set)
		.where(and(...conditions))
		.returning({ id: payment.id });
	if (rows.length > 0) {
		return 'updated';
	}

	const [existing] = await db
		.select({ id: payment.id })
		.from(payment)
		.where(and(eq(payment.id, paymentId), eq(payment.therapistId, therapistId)));
	if (existing) {
		return 'paid';
	}
	return 'not_found';
}

// Both return whether a row was actually touched, so the actions can tell a
// stale/foreign id apart from success instead of silently doing nothing.
// Only ever marks paid: a paid row may carry a refund, so there's no going back to unpaid.
export async function setPaymentStatus(therapistId: string, paymentId: string, status: 'paid') {
	const rows = await db
		.update(payment)
		.set({ status, paidAt: new Date() })
		.where(and(eq(payment.id, paymentId), eq(payment.therapistId, therapistId)))
		.returning({ id: payment.id });
	return rows.length > 0;
}

// Only an unpaid charge can be deleted. A paid row is the record of money received, and a
// refunded payment is always still a paid row, so this also keeps refund records intact.
// The status check sits in the delete itself, so a payment captured in the same moment is kept.
export async function deletePayment(
	therapistId: string,
	paymentId: string
): Promise<'deleted' | 'not_found' | 'paid'> {
	const rows = await db
		.delete(payment)
		.where(and(eq(payment.id, paymentId), eq(payment.therapistId, therapistId), eq(payment.status, 'unpaid')))
		.returning({ id: payment.id });
	if (rows.length > 0) {
		return 'deleted';
	}

	const [existing] = await db
		.select({ id: payment.id })
		.from(payment)
		.where(and(eq(payment.id, paymentId), eq(payment.therapistId, therapistId)));
	if (existing) {
		return 'paid';
	}
	return 'not_found';
}

export type ClientPaymentHistoryRow = {
	id: string;
	amount: number;
	note: string | null;
	status: 'unpaid' | 'paid';
	paidVia: 'manual' | 'razorpay';
	createdAt: Date;
	appointmentStartAt: Date | null;
	appointmentModality: 'online' | 'in_person' | null;
	// set while an unresolved cancel_refund flag sits on this (paid) row — see removeSessionChargeOnCancel
	refundDue: number | null;
	refundFlagId: string | null;
};

// The full paid + unpaid charge history for one client, newest first — backs the
// per-client history modal (totals + this list, see getClientPaymentTotals below).
export async function listPaymentsForClientPage(
	therapistId: string,
	clientId: string,
	page: number,
	pageSize: number
): Promise<{ rows: ClientPaymentHistoryRow[]; total: number }> {
	// a future session's charge stays out of the list until it's within the visibility window
	// (a charge already paid in advance is always listed)
	const where = and(
		eq(payment.therapistId, therapistId),
		eq(payment.clientId, clientId),
		or(eq(payment.status, 'paid'), chargeIsVisible())
	);

	const [rows, [countRow]] = await Promise.all([
		db
			.select({
				id: payment.id,
				amount: payment.amount,
				note: payment.note,
				status: payment.status,
				paidVia: payment.paidVia,
				createdAt: payment.createdAt,
				appointmentStartAt: appointment.startAt,
				appointmentModality: appointment.modality,
				refundDue: sql<number | null>`(${razorpayReconcileException.detail})::int`,
				refundFlagId: razorpayReconcileException.id
			})
			.from(payment)
			.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
			// unique on (paymentId, kind), so this never multiplies rows
			.leftJoin(
				razorpayReconcileException,
				and(
					eq(razorpayReconcileException.paymentId, payment.id),
					eq(razorpayReconcileException.kind, 'cancel_refund'),
					isNull(razorpayReconcileException.resolvedAt)
				)
			)
			.where(where)
			// unpaid first across the whole paginated set (false sorts before true in
			// postgres), then newest session first within each group (charge date when there's no session)
			.orderBy(sql`${payment.status} <> 'unpaid'`, desc(sql`coalesce(${appointment.startAt}, ${payment.createdAt})`))
			.limit(pageSize)
			.offset((page - 1) * pageSize),
		db
			.select({ count: sql<number>`count(*)::int` })
			.from(payment)
			.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
			.where(where)
	]);

	return { rows, total: countRow?.count ?? 0 };
}

export type ClientPaymentTotals = { owed: number; paidThisMonth: number; paidThisYear: number };

// Powers the same modal's summary stats. "Owed" mirrors listOutstandingBalancesByClient's
// definition (unpaid payment rows, pack purchases included) but for a single client instead
// of grouped across the whole roster.
export async function getClientPaymentTotals(therapistId: string, clientId: string): Promise<ClientPaymentTotals> {
	const now = new Date();
	const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
	const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

	const kept = keptAmount();
	const [paymentRow] = await db
		.select({
			unpaid: sql<number>`coalesce(sum(${payment.amount}) filter (where ${payment.status} = 'unpaid' and ${chargeIsVisible()}), 0)::int`,
			paidThisMonth: sql<number>`coalesce(sum(${kept}) filter (where ${payment.status} = 'paid' and coalesce(${payment.paidAt}, ${payment.createdAt}) >= ${monthStart.toISOString()}), 0)::int`,
			paidThisYear: sql<number>`coalesce(sum(${kept}) filter (where ${payment.status} = 'paid' and coalesce(${payment.paidAt}, ${payment.createdAt}) >= ${yearStart.toISOString()}), 0)::int`
		})
		.from(payment)
		.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
		.leftJoin(paymentRefund, liveRefundOnPayment())
		.where(and(eq(payment.therapistId, therapistId), eq(payment.clientId, clientId)));

	return {
		owed: paymentRow?.unpaid ?? 0,
		paidThisMonth: paymentRow?.paidThisMonth ?? 0,
		paidThisYear: paymentRow?.paidThisYear ?? 0
	};
}

// Sum of every payment visible to the client via listVisiblePaymentsForClient below — kept
// separate since that list is paginated and can't be summed page-by-page.
export async function getBalanceDueForClient(clientId: string): Promise<number> {
	const [row] = await db
		.select({ owed: sql<number>`coalesce(sum(${payment.amount}), 0)::int` })
		.from(payment)
		.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
		.where(
			and(
				eq(payment.clientId, clientId),
				eq(payment.status, 'unpaid'),
				chargeIsVisible()
			)
		);
	return row?.owed ?? 0;
}

// how long a refunded row stays in the client's list after the therapist marks it refunded
const REFUNDED_VISIBLE_MS = 30 * 24 * 60 * 60 * 1000;

export type ClientVisiblePayment = {
	id: string;
	amount: number;
	note: string | null;
	createdAt: Date;
	appointmentStartAt: Date | null;
	status: 'unpaid' | 'paid';
	// only on a paid row whose session was cancelled: what's owed back, and when it was sent
	refundDue: number | null;
	refundedAt: Date | null;
	// the therapist's actual refund on this payment (pending or processed), if any
	refundAmount: number | null;
	refundStatus: 'pending' | 'processed' | 'failed' | null;
};

// The client-facing version of the above: what they still owe, plus refunds owed back to
// them. An unpaid charge becomes visible 2 days before the session it's for (see
// chargeIsVisible); ad-hoc charges (no appointment) and cancelled sessions don't wait on anything.
// A paid charge is only shown while it carries a cancellation refund — pending, or marked
// refunded within the last 30 days — or a refund the therapist sent (pending, or settled
// within the same 30 days).
export async function listVisiblePaymentsForClient(
	clientId: string,
	page: number,
	pageSize: number
): Promise<{ rows: ClientVisiblePayment[]; total: number }> {
	const refundedCutoff = new Date(Date.now() - REFUNDED_VISIBLE_MS);
	const where = and(
		eq(payment.clientId, clientId),
		or(
			and(
				eq(payment.status, 'unpaid'),
				chargeIsVisible()
			),
			and(
				isNotNull(razorpayReconcileException.id),
				or(isNull(razorpayReconcileException.resolvedAt), gte(razorpayReconcileException.resolvedAt, refundedCutoff))
			),
			and(
				isNotNull(paymentRefund.id),
				or(eq(paymentRefund.status, 'pending'), gte(paymentRefund.updatedAt, refundedCutoff))
			)
		)
	);
	const liveRefund = liveRefundOnPayment();
	// unique on (paymentId, kind), so this never multiplies rows
	const refundFlag = and(
		eq(razorpayReconcileException.paymentId, payment.id),
		eq(razorpayReconcileException.kind, 'cancel_refund')
	);

	const [rows, [countRow]] = await Promise.all([
		db
			.select({
				id: payment.id,
				amount: payment.amount,
				note: payment.note,
				createdAt: payment.createdAt,
				appointmentStartAt: appointment.startAt,
				status: payment.status,
				refundDue: sql<number | null>`(${razorpayReconcileException.detail})::int`,
				refundedAt: razorpayReconcileException.resolvedAt,
				refundAmount: paymentRefund.amount,
				refundStatus: paymentRefund.status
			})
			.from(payment)
			.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
			.leftJoin(razorpayReconcileException, refundFlag)
			.leftJoin(paymentRefund, liveRefund)
			.where(where)
			// newest session first; charge date when there's no session
			.orderBy(desc(sql`coalesce(${appointment.startAt}, ${payment.createdAt})`))
			.limit(pageSize)
			.offset((page - 1) * pageSize),
		db
			.select({ count: sql<number>`count(*)::int` })
			.from(payment)
			.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
			.leftJoin(razorpayReconcileException, refundFlag)
			.leftJoin(paymentRefund, liveRefund)
			.where(where)
	]);

	return { rows, total: countRow?.count ?? 0 };
}

// ---- packs --------------------------------------------------------------

export type NewPackInput = {
	clientId: string;
	sessionCount: number;
	amount: number;
	// false = therapist is still waiting on the money; the pack is usable either way
	paid: boolean;
};

// The pack is active immediately. One active pack per client (unique index), so this
// refuses while the client still has credit left on the current one.
export async function createPack(therapistId: string, input: NewPackInput) {
	const [owned] = await db
		.select({ id: client.id })
		.from(client)
		.where(and(eq(client.id, input.clientId), eq(client.therapistId, therapistId)));
	if (!owned) {
		return { error: 'client_not_found' as const };
	}

	const activePack = await getActivePackForClient(input.clientId);
	if (activePack) {
		return { error: 'client_has_active_pack' as const, remaining: activePack.remaining };
	}

	// The pack and its price go in together: the payment row is what history, the totals
	// and Razorpay checkout see, and packId is the link back to the session count.
	const row = await db.transaction(async (tx) => {
		const [pack] = await tx
			.insert(paymentPack)
			.values({
				therapistId,
				clientId: input.clientId,
				sessionCount: input.sessionCount,
				status: 'active'
			})
			.returning();
		await tx.insert(payment).values({
			therapistId,
			clientId: input.clientId,
			packId: pack.id,
			amount: input.amount,
			note: `Pack: ${input.sessionCount} ${input.sessionCount === 1 ? 'session' : 'sessions'}`,
			status: input.paid ? 'paid' : 'unpaid',
			paidAt: input.paid ? new Date() : null
		});
		return pack;
	});
	return { pack: row };
}

export async function updatePack(therapistId: string, packId: string, input: { sessionCount?: number }) {
	if (input.sessionCount !== undefined) {
		const remaining = await getPackConsumedCount(packId);
		if (input.sessionCount < remaining) {
			return { error: 'below_consumed' as const };
		}
	}
	await db
		.update(paymentPack)
		.set(input)
		.where(and(eq(paymentPack.id, packId), eq(paymentPack.therapistId, therapistId)));
	return {};
}

// A cancelled pack is no longer owed: its unpaid purchase row goes with it. A paid row stays
// as the record of money received, and a row with a Razorpay order is left for the payment
// reconcile, since that order may still go through.
export async function cancelPack(therapistId: string, packId: string) {
	await db.transaction(async (tx) => {
		const cancelled = await tx
			.update(paymentPack)
			.set({ status: 'cancelled' })
			.where(and(eq(paymentPack.id, packId), eq(paymentPack.therapistId, therapistId)))
			.returning({ id: paymentPack.id });
		if (cancelled.length === 0) {
			return;
		}
		await tx
			.delete(payment)
			.where(
				and(eq(payment.packId, packId), eq(payment.status, 'unpaid'), isNull(payment.razorpayOrderId))
			);
	});
}

async function getPackConsumedCount(packId: string, executor: Executor = db): Promise<number> {
	const [row] = await executor
		.select({ count: sql<number>`count(*)::int` })
		.from(appointment)
		.where(eq(appointment.packId, packId));
	return row?.count ?? 0;
}

export async function getActivePackForClient(clientId: string) {
	const [pack] = await db
		.select()
		.from(paymentPack)
		.where(and(eq(paymentPack.clientId, clientId), eq(paymentPack.status, 'active')));
	if (!pack) return null;

	const consumed = await getPackConsumedCount(pack.id);
	return { ...pack, remaining: pack.sessionCount - consumed };
}

export async function listPacksForClient(therapistId: string, clientId: string) {
	return db
		.select()
		.from(paymentPack)
		.where(and(eq(paymentPack.therapistId, therapistId), eq(paymentPack.clientId, clientId)))
		.orderBy(paymentPack.createdAt);
}

export type PackWithClient = {
	id: string;
	clientId: string;
	clientName: string;
	sessionCount: number;
	status: 'pending_payment' | 'active' | 'completed' | 'cancelled';
	remaining: number;
	createdAt: Date;
};

// Every pack across every client, for the "session packs" overview — listPacksForClient
// (above) is scoped to one client, this is the therapist's full-roster view.
export async function listPacksForTherapist(therapistId: string): Promise<PackWithClient[]> {
	const packs = await db
		.select({
			id: paymentPack.id,
			clientId: paymentPack.clientId,
			clientName: client.name,
			sessionCount: paymentPack.sessionCount,
			status: paymentPack.status,
			createdAt: paymentPack.createdAt
		})
		.from(paymentPack)
		.innerJoin(client, eq(paymentPack.clientId, client.id))
		.where(eq(paymentPack.therapistId, therapistId))
		.orderBy(desc(paymentPack.createdAt));

	if (packs.length === 0) return [];

	const consumedRows = await db
		.select({ packId: appointment.packId, count: sql<number>`count(*)::int` })
		.from(appointment)
		.where(
			inArray(
				appointment.packId,
				packs.map((p) => p.id)
			)
		)
		.groupBy(appointment.packId);
	const consumedByPack = new Map(consumedRows.map((r) => [r.packId, r.count]));

	return packs.map((p) => ({ ...p, remaining: p.sessionCount - (consumedByPack.get(p.id) ?? 0) }));
}

export async function hasOutstandingBalance(therapistId: string, clientId: string): Promise<boolean> {
	const [unpaid] = await db
		.select({ id: payment.id })
		.from(payment)
		.where(and(eq(payment.therapistId, therapistId), eq(payment.clientId, clientId), eq(payment.status, 'unpaid')))
		.limit(1);
	return !!unpaid;
}

// Called once a booking has been made against a pack — flips the pack to
// 'completed' if that booking used the last remaining credit.
export async function completePackIfExhausted(packId: string, executor: Executor = db) {
	const [pack] = await executor.select().from(paymentPack).where(eq(paymentPack.id, packId));
	if (!pack) return;
	const consumed = await getPackConsumedCount(packId, executor);
	if (consumed >= pack.sessionCount) {
		await executor.update(paymentPack).set({ status: 'completed' }).where(eq(paymentPack.id, packId));
	}
}

// Called after a free cancellation cleared an appointment's packId. A pack that was already
// exhausted is 'completed' and invisible to booking, so the returned credit would be stranded.
// Only one pack per client may be active, so: if the client has a newer active pack the credit
// moves onto it (one session off the old pack, one onto the new); otherwise the old pack
// reopens.
export async function returnPackCredit(packId: string, executor: Executor = db) {
	const [pack] = await executor.select().from(paymentPack).where(eq(paymentPack.id, packId));
	if (!pack || pack.status !== 'completed') {
		return;
	}

	const [activePack] = await executor
		.select({ id: paymentPack.id })
		.from(paymentPack)
		.where(and(eq(paymentPack.clientId, pack.clientId), eq(paymentPack.status, 'active')));

	if (activePack) {
		await executor
			.update(paymentPack)
			.set({ sessionCount: sql`${paymentPack.sessionCount} + 1` })
			.where(eq(paymentPack.id, activePack.id));
		await executor
			.update(paymentPack)
			.set({ sessionCount: sql`${paymentPack.sessionCount} - 1` })
			.where(eq(paymentPack.id, pack.id));
		return;
	}

	await executor.update(paymentPack).set({ status: 'active' }).where(eq(paymentPack.id, pack.id));
}

// The new session of a reschedule whose pack credit was lost (100% window). It is paid for
// like a fresh booking: the client's next pack credit if there is one, otherwise the regular
// rate as an unpaid charge. Walk-ins have no packs and no rate, so nothing to do for them.
export async function payForReplacementSession(
	therapistId: string,
	newAppointment: { id: string; clientId: string | null },
	executor: Executor = db
) {
	if (!newAppointment.clientId) {
		return;
	}
	const clientId = newAppointment.clientId;

	const [activePack] = await executor
		.select()
		.from(paymentPack)
		.where(and(eq(paymentPack.clientId, clientId), eq(paymentPack.status, 'active')));
	if (activePack) {
		const consumed = await getPackConsumedCount(activePack.id, executor);
		if (activePack.sessionCount - consumed > 0) {
			await executor.update(appointment).set({ packId: activePack.id }).where(eq(appointment.id, newAppointment.id));
			await completePackIfExhausted(activePack.id, executor);
			return;
		}
	}

	const [clientRow] = await executor.select({ rate: client.rate }).from(client).where(eq(client.id, clientId));
	await addCharge(
		therapistId,
		{ clientId, appointmentId: newAppointment.id, amount: clientRow?.rate ?? 0 },
		executor
	);
}

// Cancelling a session: its own charge is the OLDEST row linked to it — anything later is a
// fee (e.g. a late reschedule) that stays owed. An unpaid charge is deleted and the caller
// adds the cancellation fee row in its place. A paid one is kept (it's the record of money
// actually received) and flagged on /payments for a refund of paid − fee; the caller then
// adds no fee row, since the fee is already covered by what was paid.
// ponytail: deleting an unpaid charge with an open Razorpay order means a checkout completed
// in the same moment lands on no row (webhook ignores it) — add a guard if that ever happens.
export async function removeSessionChargeOnCancel(
	appointmentId: string,
	feeAmount: number,
	executor: Executor = db
): Promise<'removed' | 'paid' | 'none'> {
	const [charge] = await executor
		.select({ id: payment.id, status: payment.status, amount: payment.amount })
		.from(payment)
		.where(eq(payment.appointmentId, appointmentId))
		.orderBy(asc(payment.createdAt))
		.limit(1);
	if (!charge) {
		return 'none';
	}

	if (charge.status === 'unpaid') {
		await executor.delete(payment).where(eq(payment.id, charge.id));
		return 'removed';
	}

	const refund = charge.amount - feeAmount;
	if (refund > 0) {
		await executor
			.insert(razorpayReconcileException)
			.values({ paymentId: charge.id, kind: 'cancel_refund', detail: String(refund) })
			.onConflictDoNothing({
				target: [razorpayReconcileException.paymentId, razorpayReconcileException.kind]
			});
	}
	return 'paid';
}

// A reschedule never mutates the old appointment row — this moves whatever was
// financially attached to it onto the new row, so the old (now-inert) row carries
// nothing and the new row is the single source of truth going forward.
export async function moveFinancialLinksOnReschedule(
	oldAppointmentId: string,
	newAppointmentId: string,
	executor: Executor = db
) {
	await executor
		.update(payment)
		.set({ appointmentId: newAppointmentId })
		.where(eq(payment.appointmentId, oldAppointmentId));

	const [oldAppt] = await executor
		.select({ packId: appointment.packId })
		.from(appointment)
		.where(eq(appointment.id, oldAppointmentId));
	if (oldAppt?.packId) {
		await executor.update(appointment).set({ packId: oldAppt.packId }).where(eq(appointment.id, newAppointmentId));
		await executor.update(appointment).set({ packId: null }).where(eq(appointment.id, oldAppointmentId));
	}
}

// ---- the "who hasn't paid" view -----------------------------------------

// clientId is null for a walk-in (customName) charge — grouped by name instead, since
// there's no client row to key on.
export type ClientBalanceSummary = { key: string; clientId: string | null; name: string; owed: number };

// Sum of unpaid `payment` rows per client. Pack purchases are payment rows too, so they
// are already in here.
export async function listOutstandingBalancesByClient(therapistId: string): Promise<ClientBalanceSummary[]> {
	const paymentRows = await db
		.select({
			clientId: payment.clientId,
			name: sql<string>`coalesce(${client.name}, ${payment.customName})`,
			owed: sql<number>`coalesce(sum(${payment.amount}), 0)::int`
		})
		.from(payment)
		.leftJoin(client, eq(payment.clientId, client.id))
		.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
		.where(and(eq(payment.therapistId, therapistId), eq(payment.status, 'unpaid'), countsAsUnpaid()))
		.groupBy(payment.clientId, client.name, payment.customName);

	const byKey = new Map<string, ClientBalanceSummary>();
	for (const row of paymentRows) {
		const key = row.clientId ?? `walkin:${row.name}`;
		const existing = byKey.get(key);
		if (existing) {
			existing.owed += row.owed;
		} else {
			byKey.set(key, { key, clientId: row.clientId, name: row.name, owed: row.owed });
		}
	}
	return [...byKey.values()].sort((a, b) => b.owed - a.owed);
}

export type PaymentSummary = { paid: number; unpaid: number; total: number };

// Every charge is placed by its session date; booking and payment dates never matter.
// Charges with no session use the date they were added. `end` null = no upper bound, so a
// prepaid future session already shows as paid in the rolling windows.
export async function getPaymentSummary(therapistId: string, start: Date, end: Date | null): Promise<PaymentSummary> {
	const placedAt = sql`coalesce(${appointment.startAt}, ${payment.createdAt})`;
	let inPeriod = sql`${placedAt} >= ${start.toISOString()}`;
	if (end !== null) {
		inPeriod = sql`${inPeriod} and ${placedAt} < ${end.toISOString()}`;
	}

	const [row] = await db
		.select({
			paid: sql<number>`coalesce(sum(${keptAmount()}) filter (where ${payment.status} = 'paid' and ${inPeriod}), 0)::int`,
			unpaid: sql<number>`coalesce(sum(${payment.amount}) filter (where ${payment.status} = 'unpaid' and ${countsAsUnpaid()} and ${inPeriod}), 0)::int`
		})
		.from(payment)
		.leftJoin(appointment, eq(payment.appointmentId, appointment.id))
		.leftJoin(paymentRefund, liveRefundOnPayment())
		.where(eq(payment.therapistId, therapistId));

	const paid = row?.paid ?? 0;
	const unpaid = row?.unpaid ?? 0;
	return { paid, unpaid, total: paid + unpaid };
}
