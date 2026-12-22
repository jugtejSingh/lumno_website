<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Textarea from '$lib/components/utils/Textarea.svelte';
	import Button from '$lib/components/utils/Button.svelte';

	let {
		open,
		onclose,
		group
	}: {
		open: boolean;
		onclose: () => void;
		group: {
			id: number;
			name: string;
			description: string;
			rules: string | null;
			tags: string[];
		};
	} = $props();

	let name = $state('');
	let description = $state('');
	let rules = $state('');
	let tags = $state('');
	let submitting = $state(false);
	let error = $state('');

	function fillFieldsFromGroup() {
		name = group.name;
		description = group.description;
		rules = group.rules ?? '';
		tags = group.tags.join(', ');
		error = '';
	}

	// Reset on every open so a cancelled edit doesn't stick around.
	$effect(() => {
		if (open) {
			fillFieldsFromGroup();
		}
	});

	function handleClose() {
		if (submitting) return;
		error = '';
		onclose();
	}

	const submitUpdateGroup: SubmitFunction = () => {
		submitting = true;
		error = '';

		return async ({ result, update }) => {
			if (result.type === 'failure') {
				const message = result.data?.updateGroupError;
				error =
					typeof message === 'string' && message !== ''
						? message
						: "Couldn't save your changes. Please try again.";
				submitting = false;
				return;
			}

			if (result.type === 'error') {
				error = "Couldn't save your changes. Please try again.";
				submitting = false;
				return;
			}

			// update() re-runs the page load so the header shows the new values.
			// reset: false keeps the fields filled, and submitting stays true until it finishes.
			await update({ reset: false });
			submitting = false;
			toast.success('Group updated');
			onclose();
		};
	};
</script>

<Dialog {open} title="Edit group" onclose={handleClose}>
	<form class="form" method="POST" action="?/updateGroup" use:enhance={submitUpdateGroup}>
		<input type="hidden" name="groupId" value={group.id} />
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
				{submitting ? 'Saving…' : 'Save changes'}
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
