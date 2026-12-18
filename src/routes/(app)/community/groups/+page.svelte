<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';
	import Card from '$lib/components/utils/Card.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import GroupIcon from '$lib/components/Community/GroupIcon.svelte';
	import CreateGroupDialog from '$lib/components/Community/CreateGroupDialog.svelte';
	import { formatMemberCount } from '$lib/community';
	import type {
		CommunityGroupSummary,
		GroupMembershipStatus,
		GroupRole
	} from '$lib/types/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	type JoinedGroupUpdate = {
		groupId: number;
		status: GroupMembershipStatus;
		role: GroupRole;
		memberCount: number;
	};

	let createOpen = $state(false);
	let query = $state('');
	let joiningGroupId = $state<number | null>(null);
	let joinedOverrides = $state<Record<number, JoinedGroupUpdate>>({});

	const yourGroups = $derived.by(() => {
		const existingIds = new Set(data.yourGroups.map((g) => g.id));
		const newlyJoined: CommunityGroupSummary[] = [];
		for (const group of data.exploreGroups) {
			const joined = joinedOverrides[group.id];
			if (joined && !existingIds.has(group.id)) {
				newlyJoined.push({
					...group,
					myStatus: joined.status,
					myRole: joined.role,
					memberCount: joined.memberCount
				});
			}
		}
		return [...data.yourGroups, ...newlyJoined].sort(
			(a, b) => a.name.localeCompare(b.name) || a.id - b.id
		);
	});

	const exploreGroups = $derived(data.exploreGroups.filter((g) => !(g.id in joinedOverrides)));

	const filteredExplore = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return exploreGroups;
		return exploreGroups.filter(
			(g) =>
				g.name.toLowerCase().includes(q) ||
				g.description.toLowerCase().includes(q) ||
				g.tags.some((tag) => tag.toLowerCase().includes(q))
		);
	});

	function roleLabel(group: CommunityGroupSummary): string | null {
		if (group.myRole === 'founder') return 'Founder';
		if (group.myRole === 'admin') return 'Admin';
		return null;
	}

	function readJoinFailureMessage(result: ActionResult): string {
		if (result.type === 'failure') {
			const message = result.data?.joinGroupError;
			if (typeof message === 'string' && message !== '') {
				return message;
			}
		}
		return "Couldn't join group. Please try again.";
	}

	function joinGroupWithoutReload(group: CommunityGroupSummary): SubmitFunction {
		return () => {
			joiningGroupId = group.id;

			return async ({ result }) => {
				joiningGroupId = null;

				if (result.type === 'success') {
					const joined = result.data?.joinedGroup as JoinedGroupUpdate | undefined;
					if (joined) {
						joinedOverrides = { ...joinedOverrides, [group.id]: joined };
					}
					toast.success(`Joined ${group.name}`);
					return;
				}

				if (result.type === 'redirect') {
					await applyAction(result);
					return;
				}

				toast.error(readJoinFailureMessage(result));
			};
		};
	}
</script>

{#snippet groupSummaryContent(
	group: CommunityGroupSummary,
	role: string | null,
	showMemberCount: boolean
)}
	<div class="card-inner">
		<GroupIcon name={group.name} id={group.id} size={44} />
		<div class="card-body">
			<div class="name-row">
				<span class="name">{group.name}</span>
				{#if role}
					<Tag color="plum">{role}</Tag>
				{/if}
			</div>
			<p class="description">{group.description}</p>
			{#if group.tags.length > 0}
				<div class="tags">
					{#each group.tags as tag (tag)}
						<Tag color="sage">{tag}</Tag>
					{/each}
				</div>
			{/if}
			{#if showMemberCount}
				<div class="meta">{formatMemberCount(group.memberCount)}</div>
			{/if}
		</div>
	</div>
{/snippet}

<div class="page">
	<div class="top">
		<div>
			<a class="back" href="/community">← Community</a>
			<h1>Groups</h1>
		</div>
		<Button onclick={() => (createOpen = true)}>Create group</Button>
	</div>

	<section class="section">
		<div class="section-head">
			<h2>Your groups</h2>
			<span class="count">{yourGroups.length}</span>
		</div>

		{#if yourGroups.length > 0}
			<div class="grid">
				{#each yourGroups as group (group.id)}
					<a class="group-card" href="/community/g/{group.slug}">
						<Card>
							{@render groupSummaryContent(group, roleLabel(group), true)}
						</Card>
					</a>
				{/each}
			</div>
		{:else}
			<Card>
				<p class="empty">
					You haven't joined any groups yet. Explore groups below or create your own.
				</p>
			</Card>
		{/if}
	</section>

	<section class="section">
		<div class="section-head">
			<h2>Explore groups</h2>
			<span class="count">{exploreGroups.length}</span>
		</div>

		{#if exploreGroups.length > 0}
			<Input placeholder="Search groups by name or tag" bind:value={query} />
		{/if}

		{#if filteredExplore.length > 0}
			<div class="grid">
				{#each filteredExplore as group (group.id)}
					<div class="explore-card">
						<Card>
							<div class="explore-inner">
								<a class="explore-link" href="/community/g/{group.slug}">
									{@render groupSummaryContent(group, null, false)}
								</a>
								<div class="explore-footer">
									<span class="meta">{formatMemberCount(group.memberCount)}</span>
									{#if group.myStatus === 'banned'}
										<Tag color="coral">Banned</Tag>
									{:else}
										<form
											method="POST"
											action="?/joinGroup"
											use:enhance={joinGroupWithoutReload(group)}
										>
											<input type="hidden" name="groupId" value={group.id} />
											<Button type="submit" size="sm" disabled={joiningGroupId === group.id}>
												{joiningGroupId === group.id ? 'Joining…' : 'Join'}
											</Button>
										</form>
									{/if}
								</div>
							</div>
						</Card>
					</div>
				{/each}
			</div>
		{:else if exploreGroups.length === 0}
			<Card>
				<p class="empty">No other groups to explore yet.</p>
			</Card>
		{:else}
			<Card>
				<p class="empty">No groups match "{query.trim()}".</p>
			</Card>
		{/if}
	</section>
</div>

<CreateGroupDialog open={createOpen} onclose={() => (createOpen = false)} />

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 960px;
	}

	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 16px;
		flex-wrap: wrap;
	}

	.back {
		display: inline-block;
		margin-bottom: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text-link);
		text-decoration: none;
	}

	.back:hover {
		text-decoration: underline;
	}

	h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 28px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.section-head {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 18px;
		font-weight: 600;
		color: var(--text-primary);
	}

	.count {
		font-size: 13px;
		font-weight: 600;
		color: var(--text-muted);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 14px;
	}

	.group-card,
	.explore-card {
		display: block;
		text-decoration: none;
		color: inherit;
		border-radius: var(--radius-xl);
		transition: transform var(--duration-fast) var(--ease-standard);
	}

	.group-card:hover {
		transform: translateY(-1px);
	}

	.group-card:focus-visible,
	.explore-link:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.explore-inner {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.explore-link {
		display: block;
		text-decoration: none;
		color: inherit;
		border-radius: var(--radius-md);
	}

	.explore-link:hover .name {
		text-decoration: underline;
	}

	.explore-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding-top: 8px;
		border-top: 1px solid var(--border-subtle);
	}

	.card-inner {
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}

	.card-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.name-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.name {
		font-weight: 700;
		font-size: 15px;
		color: var(--text-primary);
	}

	.description {
		margin: 0;
		font-size: 13px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.tags {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.meta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.empty {
		margin: 0;
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 8px 0;
	}
</style>
