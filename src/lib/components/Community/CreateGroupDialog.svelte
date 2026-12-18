<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Textarea from '$lib/components/utils/Textarea.svelte';
	import Button from '$lib/components/utils/Button.svelte';

	let {
		open,
		onclose
	}: {
		open: boolean;
		onclose: () => void;
	} = $props();

	let name = $state('');
	let description = $state('');
	let rules = $state('');
	let tags = $state('');
	let submitting = $state(false);
	let error = $state('');

	function handleClose() {
		if (submitting) return;
		error = '';
		onclose();
	}

	const submitCreateGroup: SubmitFunction = () => {
		submitting = true;
		error = '';

		return async ({ result }) => {
			submitting = false;

			if (result.type === 'failure') {
				const message = result.data?.createGroupError;
				error =
					typeof message === 'string' && message !== ''
						? message
						: "Couldn't create your group. Please try again.";
				return;
			}

			if (result.type === 'error') {
				error = "Couldn't create your group. Please try again.";
				return;
			}

			await applyAction(result);
		};
	};
</script>

<Dialog {open} title="Create a group" onclose={handleClose}>
	<form class="form" method="POST" action="?/createGroup" use:enhance={submitCreateGroup}>
		<Input label="Group name" name="name" placeholder="e.g. CBT Practitioners" bind:value={name} />
		<Textarea
			label="Description"
			name="description"
			rows={3}
			placeholder="What is this group about?"
			bind:value={description}
		/>
		<Textarea
			label="Rules (optional)"
			name="rules"
			rows={3}
			placeholder="Guidelines for members in this group"
			bind:value={rules}
		/>
		<Input
			label="Tags (optional)"
			name="tags"
			placeholder="e.g. CBT, Supervision, Pune"
			info="Up to 5 tags, separated by commas"
			bind:value={tags}
		/>

		{#if error}
			<p class="error" role="alert">{error}</p>
		{/if}

		<div class="actions">
			<Button variant="secondary" onclick={handleClose} disabled={submitting}>Cancel</Button>
			<Button type="submit" disabled={submitting}>
				{submitting ? 'Creating…' : 'Create group'}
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
