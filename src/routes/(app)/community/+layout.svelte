<script lang="ts">
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();

	const TABS = [
		{ href: '/community', label: 'Feed' },
		{ href: '/community/directory', label: 'Directory' }
	];

	const showTabs = $derived(page.url.pathname !== '/community/join');
</script>

{#if showTabs}
	<nav class="tabs" aria-label="Community">
		{#each TABS as tab (tab.href)}
			<a
				href={tab.href}
				class:active={page.url.pathname === tab.href}
				aria-current={page.url.pathname === tab.href ? 'page' : undefined}>{tab.label}</a
			>
		{/each}
	</nav>
{/if}

{@render children()}

<style>
	.tabs {
		display: flex;
		gap: 4px;
		margin-bottom: 20px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.tabs a {
		padding: 10px 14px;
		font-weight: 700;
		font-size: 14px;
		color: var(--text-secondary);
		text-decoration: none;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
	}

	.tabs a:hover {
		color: var(--text-primary);
	}

	.tabs a.active {
		color: var(--text-primary);
		border-bottom-color: var(--accent-primary);
	}
</style>
