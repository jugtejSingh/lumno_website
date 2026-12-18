<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import GroupIcon from '$lib/components/Community/GroupIcon.svelte';
	import { formatMemberCount } from '$lib/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const roleLabel = $derived.by(() => {
		if (data.group.myStatus !== 'active') return null;
		if (data.group.myRole === 'founder') return 'Founder';
		if (data.group.myRole === 'admin') return 'Admin';
		return 'Member';
	});
</script>

<div class="page">
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href="/community">Community</a>
		<span aria-hidden="true">/</span>
		<a href="/community/groups">Groups</a>
	</nav>

	<Card>
		<header class="header">
			<GroupIcon name={data.group.name} id={data.group.id} size={56} />
			<div class="header-body">
				<div class="title-row">
					<h1>{data.group.name}</h1>
					{#if roleLabel}
						<Tag color="plum">{roleLabel}</Tag>
					{/if}
				</div>
				<div class="meta">{formatMemberCount(data.group.memberCount)}</div>
				<p class="description">{data.group.description}</p>
				{#if data.group.tags.length > 0}
					<div class="tags">
						{#each data.group.tags as tag (tag)}
							<Tag color="sage">{tag}</Tag>
						{/each}
					</div>
				{/if}
			</div>
		</header>

		{#if data.group.rules}
			<div class="rules">
				<h2>Group rules</h2>
				<p>{data.group.rules}</p>
			</div>
		{/if}
	</Card>

	<Card>
		<p class="coming-soon">Joining, leaving, and group posts are coming in the next steps.</p>
	</Card>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 16px;
		max-width: 760px;
	}

	.crumbs {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text-muted);
	}

	.crumbs a {
		color: var(--text-link);
		text-decoration: none;
	}

	.crumbs a:hover {
		text-decoration: underline;
	}

	.header {
		display: flex;
		gap: 16px;
		align-items: flex-start;
	}

	.header-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 24px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.meta {
		font-size: 13px;
		color: var(--text-muted);
	}

	.description {
		margin: 4px 0 0;
		font-size: 15px;
		line-height: var(--lh-relaxed);
		color: var(--text-primary);
		white-space: pre-line;
	}

	.tags {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: 4px;
	}

	.rules {
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--border-subtle);
	}

	.rules h2 {
		margin: 0 0 6px;
		font-family: var(--font-display);
		font-size: 15px;
		font-weight: 600;
		color: var(--text-primary);
	}

	.rules p {
		margin: 0;
		font-size: 14px;
		line-height: var(--lh-relaxed);
		color: var(--text-secondary);
		white-space: pre-line;
	}

	.coming-soon {
		margin: 0;
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 12px 0;
	}
</style>
