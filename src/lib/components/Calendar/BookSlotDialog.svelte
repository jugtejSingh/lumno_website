<script lang="ts">
	import { enhance } from '$lib/enhance';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import type { AvailableSlot } from '$lib/server/availability';

	let {
		day,
		year,
		month,
		slots,
		message,
		cancellationPolicy,
		rescheduleAppointmentId,
		onclose
	}: {
		day: number | null;
		year: number;
		month: number;
		slots: AvailableSlot[];
		message?: string;
		cancellationPolicy?: string;
		// when set, picking a slot reschedules this appointment instead of booking a new one
		rescheduleAppointmentId?: string | null;
		onclose: () => void;
	} = $props();

	const title = $derived(
		day !== null
			? new Date(year, month, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
			: ''
	);

	const action = $derived(rescheduleAppointmentId ? '?/rescheduleSession' : '?/bookSession');

	const modalityNote: Record<string, string> = {
		online: 'This is an online day.',
		in_person: 'This is an in-person day.'
	};

	const slotTag: Record<string, string> = {
		online: 'Online',
		in_person: 'In person',
		hybrid: 'Online or in person'
	};

	const allSameModality = $derived(slots.every((slot) => slot.modality === slots[0].modality));
	const anyHybrid = $derived(slots.some((slot) => slot.modality === 'hybrid'));
	// Same-modality days keep the top note; mixed days tag each slot instead.
	const showDayNote = $derived(slots.length > 0 && allSameModality && !anyHybrid);
	let chosenModality = $state<'online' | 'in_person'>('online');
</script>

<Dialog open={day !== null} {title} {onclose}>
	<div class="slot-list">
		{#if showDayNote}
			<div class="modality-note">{modalityNote[slots[0].modality]}</div>
		{/if}
		{#if anyHybrid}
			<div class="modality-picker">
				<span class="field-label">Online or in-person?</span>
				<label>
					<input type="radio" name="modality-choice" value="online" bind:group={chosenModality} />
					Online
				</label>
				<label>
					<input type="radio" name="modality-choice" value="in_person" bind:group={chosenModality} />
					In-Person
				</label>
			</div>
		{/if}
		{#if slots.length === 0}
			<div class="empty">No open times left on this day.</div>
		{/if}
		{#each slots as slot, i (i)}
			<form
				method="POST"
				{action}
				use:enhance={() => {
					return async ({ result, update }) => {
						if (result.type === 'success') onclose();
						await update();
					};
				}}
			>
				<input type="hidden" name="startAt" value={slot.startAt} />
				{#if slot.modality === 'hybrid'}
					<input type="hidden" name="modality" value={chosenModality} />
				{/if}
				{#if rescheduleAppointmentId}
					<input type="hidden" name="appointmentId" value={rescheduleAppointmentId} />
				{/if}
				<button type="submit" class="slot-btn">{slot.label}{#if !allSameModality}<span class="slot-tag">{slotTag[slot.modality]}</span>{/if}</button>
			</form>
		{/each}
		{#if message}
			<div class="form-error">{message}</div>
		{/if}
		{#if cancellationPolicy}
			<div class="policy-note">{cancellationPolicy}</div>
		{/if}
	</div>
</Dialog>

<style>
	.slot-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.slot-btn {
		width: 100%;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		box-shadow: var(--shadow-xs);
		background: var(--surface-card);
		color: var(--text-primary);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		text-align: left;
	}

	.slot-btn:hover {
		background: var(--coral-100);
		box-shadow: var(--shadow-xs);
	}

	.slot-tag {
		font-size: 12px;
		font-weight: 500;
		color: var(--text-muted);
		margin-left: 8px;
	}

	.empty {
		color: var(--text-muted);
		font-size: 14px;
		padding: 8px 0;
	}

	.modality-note {
		font-size: 13px;
		font-weight: 600;
		color: var(--text-secondary);
		margin-bottom: 4px;
	}

	.modality-picker {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 13px;
		color: var(--text-secondary);
		margin-bottom: 4px;
	}

	.modality-picker .field-label {
		font-weight: 600;
	}

	.modality-picker label {
		display: flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
	}

	.form-error {
		color: var(--danger, #b3261e);
		font-size: 13px;
	}

	.policy-note {
		color: var(--text-muted);
		font-size: 12px;
		padding-top: 4px;
	}
</style>