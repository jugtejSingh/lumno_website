<script lang="ts">
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import GroupIcon from './GroupIcon.svelte';
	import type { CommunityGroup } from '$lib/types/community';

	let {
		open,
		groups,
		onclose,
		onjoin
	}: {
		open: boolean;
		groups: CommunityGroup[];
		onclose: () => void;
		// public groups join straight away; private ones become a request
		onjoin: (group: CommunityGroup) => void;
	} = $props();

	let query = $state('');

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return groups;
		return groups.filter((g) => g.name.toLowerCase().includes(q));
	});

	function members(count: number): string {
		return `${count} ${count === 1 ? 'member' : 'members'}`;
	}
</script>

<Dialog {open} title="Groups" width="clamp(300px, 56vw, 640px)" {onclose}>
	<div class="body">
		<Input placeholder="Search groups by name" bind:value={query} />

		{#if filtered.length > 0}
			<ul class="list">
				{#each filtered as group (group.id)}
					<li>
						<GroupIcon name={group.name} id={group.id} size={48} />
						<div class="text">
							<div class="name-row">
								<span class="name">{group.name}</span>
								<Tag color={group.privacy === 'private' ? 'beige' : 'sage'}>
									{group.privacy === 'private' ? 'Private' : 'Public'}
								</Tag>
							</div>
							<div class="description">{group.description}</div>
							<div class="meta">{members(group.memberCount)}</div>
						</div>
						<div class="action">
							{#if group.myStatus === 'member'}
								<Button variant="secondary" size="sm" disabled>Joined</Button>
							{:else if group.myStatus === 'requested'}
								<Button variant="secondary" size="sm" disabled>Requested</Button>
							{:else if group.privacy === 'private'}
								<Button variant="secondary" size="sm" onclick={() => onjoin(group)}>
									Request to join
								</Button>
							{:else}
								<Button size="sm" onclick={() => onjoin(group)}>Join</Button>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="empty">No groups match "{query.trim()}".</p>
		{/if}
	</div>
</Dialog>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.list li {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 14px 0;
		border-top: 1px solid var(--border-subtle);
	}

	.list li:first-child {
		border-top: none;
		padding-top: 0;
	}

	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}

	.name-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.name {
		font-weight: 700;
		color: var(--text-primary);
	}

	.description {
		font-size: 13px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
	}

	.meta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.action {
		flex-shrink: 0;
		align-self: center;
	}

	.empty {
		margin: 0;
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 12px 0;
	}
</style>
