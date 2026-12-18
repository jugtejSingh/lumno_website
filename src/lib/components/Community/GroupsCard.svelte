<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import GroupIcon from './GroupIcon.svelte';
	import { formatMemberCount } from '$lib/community';
	import type { CommunityGroupSummary } from '$lib/types/community';

	let { groups }: { groups: CommunityGroupSummary[] } = $props();
</script>

<Card>
	<div class="groups">
		<div class="title">Your groups</div>
		{#if groups.length > 0}
			<ul class="list">
				{#each groups as group (group.id)}
					<li>
						<a class="group-link" href="/community/g/{group.slug}">
							<GroupIcon name={group.name} id={group.id} size={36} />
							<div class="text">
								<div class="name">{group.name}</div>
								<div class="meta">{formatMemberCount(group.memberCount)}</div>
							</div>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="empty">You haven't joined any groups yet.</p>
		{/if}
		<Button variant="secondary" size="sm" href="/community/groups">Groups</Button>
	</div>
</Card>

<style>
	.groups {
		display: flex;
		flex-direction: column;
		gap: 12px;
		align-items: flex-start;
	}

	.title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 16px;
		color: var(--text-primary);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0 4px 0 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
		align-self: stretch;
		max-height: 220px;
		overflow-y: auto;
	}

	.group-link {
		display: flex;
		gap: 10px;
		align-items: center;
		min-width: 0;
		padding: 6px;
		margin: 0 -6px;
		border-radius: var(--radius-md);
		text-decoration: none;
		transition: background var(--duration-fast) var(--ease-standard);
	}

	.group-link:hover {
		background: var(--surface-sunken);
	}

	.group-link:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.text {
		min-width: 0;
	}

	.name {
		font-weight: 700;
		font-size: 14px;
		color: var(--text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.empty {
		margin: 0;
		font-size: 13px;
		color: var(--text-muted);
	}
</style>
