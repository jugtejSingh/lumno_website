<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Badge from '$lib/components/utils/Badge.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import RescheduleChargeDialog from '$lib/components/Calendar/RescheduleChargeDialog.svelte';
	import ConfirmDialog from '$lib/components/utils/ConfirmDialog.svelte';
	import { deserialize } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';
	import { formatCurrency } from '$lib/format';

	// The client's upcoming sessions with Reschedule / Cancel. Cancel first loads the fee from
	// ?/cancelFee, then confirms in a dialog that posts to ?/cancelSession on whichever page this
	// sits on; Reschedule hands the id to the page, after the regular-rate charge warning when that applies.
	let {
		sessions,
		therapistName,
		currency,
		timezoneNote = null,
		onreschedule
	}: {
		sessions: {
			id: string;
			when: string;
			type: string;
			status: string;
			tone: 'success';
			meetLink: string | null;
			rescheduleChargesRegularRate: boolean;
		}[];
		therapistName: string;
		currency: string;
		timezoneNote?: string | null;
		onreschedule: (appointmentId: string) => void;
	} = $props();

	let pendingRescheduleId = $state<string | null>(null);

	function requestReschedule(appointmentId: string, chargesRegularRate: boolean) {
		if (chargesRegularRate) {
			pendingRescheduleId = appointmentId;
			return;
		}
		onreschedule(appointmentId);
	}

	function confirmPendingReschedule() {
		const appointmentId = pendingRescheduleId;
		pendingRescheduleId = null;
		if (appointmentId !== null) {
			onreschedule(appointmentId);
		}
	}

	let cancelAppointmentId = $state<string | null>(null);
	let cancelFee = $state<{ feeAmount: number; packCreditsUsed: number } | null>(null);
	let cancelling = $state(false);
	let cancelError = $state('');

	async function openCancel(appointmentId: string) {
		const body = new FormData();
		body.append('appointmentId', appointmentId);
		const response = await fetch('?/cancelFee', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const result = deserialize(await response.text());

		if (result.type === 'success') {
			cancelFee = result.data?.cancelFee as { feeAmount: number; packCreditsUsed: number };
			cancelAppointmentId = appointmentId;
			return;
		}

		let message = 'Could not load the cancellation fee';
		if (result.type === 'failure' && result.data?.message) {
			message = result.data.message as string;
		}
		toast.error(message);
	}

	function closeCancel() {
		cancelAppointmentId = null;
		cancelFee = null;
		cancelError = '';
	}

	const cancelSession: SubmitFunction = () => {
		cancelling = true;
		cancelError = '';

		return async ({ result, update }) => {
			cancelling = false;

			if (result.type === 'success') {
				closeCancel();
				await update();
				return;
			}

			cancelError = 'Could not cancel this session';
			if (result.type === 'failure' && result.data?.message) {
				cancelError = result.data.message as string;
			}
		};
	};
</script>

{#if timezoneNote && sessions.length > 0}
	<div class="timezone-note">{timezoneNote}</div>
{/if}
{#each sessions as s (s.id)}
	<Card>
		<div class="row">
			<Avatar name={therapistName} size={36} />
			<div class="row-info">
				<div class="row-title">{s.when}</div>
				<div class="row-sub">{s.type}</div>
				{#if s.meetLink}
					<a class="row-meet" href={s.meetLink} target="_blank" rel="noreferrer">Join Google Meet</a
					>
				{/if}
			</div>
			<Badge tone={s.tone}>{s.status}</Badge>
			<div class="row-actions">
				<Button
					variant="secondary"
					size="sm"
					onclick={() => requestReschedule(s.id, s.rescheduleChargesRegularRate)}>Reschedule</Button
				>
				<Button variant="secondary" size="sm" onclick={() => openCancel(s.id)}>Cancel</Button>
			</div>
		</div>
	</Card>
{/each}

{#if pendingRescheduleId}
	<RescheduleChargeDialog
		onconfirm={confirmPendingReschedule}
		oncancel={() => (pendingRescheduleId = null)}
	/>
{/if}

<ConfirmDialog
	open={cancelFee !== null}
	title="Cancel session"
	action="?/cancelSession"
	submit={cancelSession}
	busy={cancelling}
	error={cancelError}
	onclose={closeCancel}
	confirmLabel="Cancel session"
	busyLabel="Cancelling…"
	cancelLabel="Keep my session"
>
	<input type="hidden" name="appointmentId" value={cancelAppointmentId} />
	{#if cancelFee}
		{#if cancelFee.packCreditsUsed > 0}
			This will use up 1 session from your pack.
		{:else if cancelFee.feeAmount > 0}
			You'll be charged {formatCurrency(cancelFee.feeAmount, currency)} for this cancellation.
		{:else}
			You won't be charged anything for this cancellation.
		{/if}
		<br />
		Do you wish to cancel?
	{/if}
</ConfirmDialog>

<style>
	.timezone-note {
		font-size: 13px;
		color: var(--text-muted);
	}

	.row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px 14px;
	}

	.row-info {
		flex: 1;
		min-width: 140px;
	}

	.row-title {
		font-weight: 700;
		color: var(--text-primary);
	}

	.row-sub {
		font-size: 13px;
		color: var(--text-muted);
	}

	.row-meet {
		display: inline-block;
		font-size: 13px;
		margin-top: 4px;
		color: var(--sage-600, var(--text-primary));
	}

	.row-actions {
		display: flex;
		gap: 8px;
		flex-shrink: 0;
	}
</style>
