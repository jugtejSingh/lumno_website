<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import GroupIcon from './GroupIcon.svelte';
	import type { CommunityGroup } from '$lib/types/community';

	let { groups, onbrowse }: { groups: CommunityGroup[]; onbrowse: () => void } = $props();

	function members(count: number): string {
		return `${count} ${count === 1 ? 'member' : 'members'}`;
	}
</script>

<Card>
	<div class="groups">
		<div class="title">Your groups</div>
		{#if groups.length > 0}
			<ul class="list">
				{#each groups as group (group.id)}
					<li>
						<GroupIcon name={group.name} id={group.id} size={36} />
						<div class="text">
							<div class="name">{group.name}</div>
							<div class="meta">
								{members(group.memberCount)}{#if group.privacy === 'private'}&nbsp;· Private{/if}
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="empty">You haven't joined any groups yet.</p>
		{/if}
		<Button variant="secondary" size="sm" onclick={onbrowse}>Browse all groups</Button>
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
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-self: stretch;
	}

	.list li {
		display: flex;
		gap: 10px;
		align-items: center;
		min-width: 0;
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
