<script lang="ts">
	import { linkify } from '$lib/linkify';

	// A post's text with its URLs turned into links. Line breaks are kept. Shared by the feed
	// card and the media viewer.
	let { text }: { text: string } = $props();

	const segments = $derived(linkify(text));
</script>

<p class="post-text">
	{#each segments as segment, i (i)}
		{#if segment.kind === 'link'}
			<a href={segment.href} target="_blank" rel="noopener noreferrer nofollow">{segment.text}</a>
		{:else}
			{segment.text}
		{/if}
	{/each}
</p>

<style>
	.post-text {
		margin: 0;
		font-size: 15px;
		line-height: var(--lh-relaxed);
		color: var(--text-primary);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.post-text a {
		color: var(--text-link);
		font-weight: 600;
	}
</style>
