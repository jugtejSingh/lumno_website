<script lang="ts">
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import { formatPostTime } from '$lib/community';
	import type { FeedPost } from '$lib/types/community';

	// The top of a post: the author's avatar, name, headline, and when it was posted.
	// Shared by the feed card and the media viewer.
	let { post }: { post: FeedPost } = $props();
</script>

<header class="post-header">
	{#if post.author.slug}
		<a class="author" href="/t/{post.author.slug}">
			<Avatar name={post.author.name} size={44} />
		</a>
	{:else}
		<Avatar name={post.author.name} size={44} />
	{/if}
	<div class="author-text">
		{#if post.author.slug}
			<a class="author-name" href="/t/{post.author.slug}">{post.author.name}</a>
		{:else}
			<span class="author-name">{post.author.name}</span>
		{/if}
		{#if post.group}
			<a class="group-link" href="/community/g/{post.group.slug}">{post.group.name}</a>
		{/if}
		{#if post.author.headline}
			<div class="headline">{post.author.headline}</div>
		{/if}
		<div class="time">
			<time datetime={post.createdAt.toISOString()}>{formatPostTime(post.createdAt)}</time>
			{#if post.edited}· edited{/if}
		</div>
	</div>
</header>

<style>
	.post-header {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		min-width: 0;
	}

	.author {
		display: flex;
		border-radius: var(--radius-pill);
	}

	.author-text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.author-name {
		font-weight: 700;
		color: var(--text-primary);
		text-decoration: none;
	}

	a.author-name:hover {
		text-decoration: underline;
	}

	.group-link {
		font-size: 13px;
		color: var(--text-link);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.group-link:hover {
		text-decoration: underline;
	}

	.headline {
		font-size: 12px;
		color: var(--text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.time {
		font-size: 12px;
		color: var(--text-muted);
	}
</style>
