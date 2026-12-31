<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Tag from '$lib/components/utils/Tag.svelte';
	import ConfirmDialog from '$lib/components/utils/ConfirmDialog.svelte';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { RESOURCE_TAG_LABELS, type ResourceRow, type ResourceUploader } from '$lib/types/resources';

	// viewer: who is looking. Delete only shows on rows they uploaded — the server
	// enforces the same rule.
	let {
		resources,
		viewer,
		clientId,
		ondeleted
	}: {
		resources: ResourceRow[];
		viewer: ResourceUploader;
		clientId?: string;
		ondeleted: () => void;
	} = $props();

	const DELETE_FALLBACK_ERROR = "Couldn't delete this resource. Please try again.";

	let resourceToDelete = $state<ResourceRow | null>(null);
	let deleting = $state(false);
	let deleteError = $state('');

	function formatDate(value: Date | string): string {
		// Date from a page load, ISO string from the JSON endpoint
		return new Date(value).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		});
	}

	function uploaderLabel(uploadedBy: ResourceUploader): string {
		if (uploadedBy === viewer) {
			return 'Added by you';
		}
		if (uploadedBy === 'therapist') {
			return 'Added by your practitioner';
		}
		return 'Added by client';
	}

	const submitDelete: SubmitFunction = () => {
		deleting = true;
		deleteError = '';
		// no update(): the parent refreshes the list through ondeleted
		return async ({ result }) => {
			deleting = false;
			if (result.type === 'success') {
				resourceToDelete = null;
				toast.success('Resource deleted');
				ondeleted();
			} else if (result.type === 'failure') {
				const message = result.data?.resourceMessage;
				if (typeof message === 'string') {
					deleteError = message;
				} else {
					deleteError = DELETE_FALLBACK_ERROR;
				}
			} else {
				deleteError = DELETE_FALLBACK_ERROR;
			}
		};
	};

	function closeDeleteDialog() {
		resourceToDelete = null;
		deleteError = '';
	}
</script>

{#if resources.length === 0}
	<p class="empty">No resources yet.</p>
{:else}
	<ul class="list">
		{#each resources as resource (resource.id)}
			<li class="item">
				<div class="main">
					<a class="name" href={resource.href} target="_blank" rel="noopener noreferrer">
						{resource.name}
					</a>
					<span class="meta">
						{#if resource.kind === 'link'}Link · {/if}{uploaderLabel(resource.uploadedBy)} · {formatDate(
							resource.createdAt
						)}
					</span>
				</div>
				<Tag color="beige">{RESOURCE_TAG_LABELS[resource.tag]}</Tag>
				{#if resource.uploadedBy === viewer}
					<button
						type="button"
						class="delete"
						onclick={() => (resourceToDelete = resource)}
					>
						Delete
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if resourceToDelete}
	<ConfirmDialog
		open={true}
		title="Delete resource"
		action="?/deleteResource"
		submit={submitDelete}
		busy={deleting}
		error={deleteError}
		onclose={closeDeleteDialog}
	>
		<input type="hidden" name="resourceId" value={resourceToDelete.id} />
		{#if clientId}
			<input type="hidden" name="clientId" value={clientId} />
		{/if}
		Delete "<strong>{resourceToDelete.name}</strong>"? This can't be undone.
	</ConfirmDialog>
{/if}

<style>
	.empty {
		margin: 0;
		font-size: 14px;
		color: var(--text-secondary);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.item {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--surface-card);
	}

	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.name {
		font-weight: 700;
		color: var(--text-primary);
		overflow-wrap: anywhere;
	}

	.meta {
		font-size: 12px;
		color: var(--text-secondary);
	}

	.delete {
		background: none;
		border: none;
		padding: 4px;
		font: inherit;
		font-size: 13px;
		font-weight: 700;
		color: var(--text-secondary);
		cursor: pointer;
	}

	.delete:hover {
		color: var(--text-primary);
		text-decoration: underline;
	}

	@media (max-width: 600px) {
		.item {
			flex-wrap: wrap;
		}
	}
</style>
