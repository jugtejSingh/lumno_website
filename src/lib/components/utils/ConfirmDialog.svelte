<script lang="ts">
	// Presentational only: callers own busy/error and the submit logic, so each one handles its own result.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import type { Snippet } from 'svelte';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Button from '$lib/components/utils/Button.svelte';

	let {
		open,
		title,
		onclose,
		action,
		submit,
		busy,
		error,
		confirmLabel = 'Delete',
		busyLabel = 'Deleting…',
		cancelLabel = 'Cancel',
		children
	}: {
		open: boolean;
		title: string;
		onclose: () => void;
		// form action URL, e.g. "/community?/deletePost"
		action: string;
		submit: SubmitFunction;
		busy: boolean;
		// empty string means no error
		error: string;
		confirmLabel?: string;
		busyLabel?: string;
		cancelLabel?: string;
		// callers pass the message text (plain text or inline markup like <strong>) plus any hidden inputs; the dialog styles it
		children: Snippet;
	} = $props();

	function handleClose() {
		if (busy) {
			return;
		}
		onclose();
	}
</script>

<Dialog {open} {title} onclose={handleClose}>
	<form class="form" method="POST" {action} use:enhance={submit} aria-busy={busy}>
		<div class="confirm-message">{@render children()}</div>

		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}

		<div class="actions">
			<Button variant="secondary" onclick={handleClose} disabled={busy}>{cancelLabel}</Button>
			<Button type="submit" variant="danger" disabled={busy}>
				{busy ? busyLabel : confirmLabel}
			</Button>
		</div>
	</form>
</Dialog>

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.confirm-message {
		margin: 0;
		font-size: 15px;
		color: var(--text-primary);
		line-height: var(--lh-relaxed);
	}

	.error {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--danger);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		padding-top: 4px;
	}
</style>
