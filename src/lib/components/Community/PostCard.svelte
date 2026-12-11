<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import { linkify } from '$lib/linkify';
	import type { FeedPost } from '$lib/types/community';

	let {
		post,
		onlike,
		oncomment
	}: {
		post: FeedPost;
		onlike?: () => void;
		oncomment?: () => void;
	} = $props();

	const segments = $derived(linkify(post.body));

	// A post has up to 4 photos, or exactly one video on its own.
	const photos = $derived(post.media.filter((item) => item.kind === 'image'));
	const video = $derived(post.media.find((item) => item.kind === 'video') ?? null);

	function timeAgo(date: Date): string {
		const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
		if (seconds < 60) return 'Just now';
		const minutes = Math.floor(seconds / 60);
		if (minutes < 60) return `${minutes}m`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d`;
		return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	}
</script>

<Card>
	<article class="post">
		<header class="post-head">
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
				{#if post.author.headline}
					<div class="headline">{post.author.headline}</div>
				{/if}
				<div class="time">
					<time datetime={post.createdAt.toISOString()}>{timeAgo(post.createdAt)}</time>
					{#if post.edited}· edited{/if}
				</div>
			</div>
		</header>

		{#if post.body}
			<p class="body">
				{#each segments as seg, i (i)}
					{#if seg.kind === 'link'}
						<a href={seg.href} target="_blank" rel="noopener noreferrer nofollow">{seg.text}</a>
					{:else}
						{seg.text}
					{/if}
				{/each}
			</p>
		{/if}

		{#if video}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video class="video" src={video.url} controls preload="metadata" playsinline></video>
		{:else if photos.length > 0}
			<div class="images count-{Math.min(photos.length, 4)}">
				{#each photos.slice(0, 4) as photo, i (i)}
					<img src={photo.url} alt="" loading="lazy" />
				{/each}
			</div>
		{/if}

		{#if post.likeCount > 0 || post.commentCount > 0}
			<div class="counts">
				<span
					>{#if post.likeCount > 0}♥ {post.likeCount}{/if}</span
				>
				<span>
					{#if post.commentCount > 0}
						{post.commentCount}
						{post.commentCount === 1 ? 'comment' : 'comments'}
					{/if}
				</span>
			</div>
		{/if}

		<div class="actions">
			<button
				type="button"
				class:liked={post.likedByMe}
				aria-pressed={post.likedByMe}
				onclick={onlike}
			>
				<span aria-hidden="true">{post.likedByMe ? '♥' : '♡'}</span> Like
			</button>
			<button type="button" onclick={oncomment}>
				<span aria-hidden="true">💬</span> Comment
			</button>
		</div>
	</article>
</Card>

<style>
	.post {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.post-head {
		display: flex;
		gap: 12px;
		align-items: flex-start;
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

	.body {
		margin: 0;
		font-size: 15px;
		line-height: var(--lh-relaxed);
		color: var(--text-primary);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.body a {
		color: var(--text-link);
		font-weight: 600;
	}

	.images {
		display: grid;
		gap: 4px;
		border-radius: var(--radius-md);
		overflow: hidden;
		margin: 0 -4px;
	}

	/* We don't store photo dimensions, so every photo is cropped to fill its cell. */
	.images img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		background: var(--surface-sunken);
	}

	.images.count-1 img {
		max-height: 480px;
	}

	.images.count-2 {
		grid-template-columns: 1fr 1fr;
	}

	.images.count-2 > *,
	.images.count-4 > * {
		aspect-ratio: 1 / 1;
	}

	.images.count-3 {
		grid-template-columns: 2fr 1fr;
		grid-template-rows: 1fr 1fr;
		aspect-ratio: 3 / 2;
	}

	.images.count-3 > * {
		min-height: 0;
	}

	.images.count-3 > :first-child {
		grid-row: span 2;
	}

	.images.count-4 {
		grid-template-columns: 1fr 1fr;
	}

	.video {
		display: block;
		width: calc(100% + 8px);
		max-height: 520px;
		margin: 0 -4px;
		border-radius: var(--radius-md);
		background: #000;
	}

	.counts {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		gap: 4px;
		border-top: 1px solid var(--border-subtle);
		padding-top: 8px;
		margin-bottom: -8px;
	}

	.actions button {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border: none;
		background: transparent;
		padding: 10px 12px;
		border-radius: var(--radius-md);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
		transition: background var(--duration-fast) var(--ease-standard);
	}

	.actions button:hover {
		background: var(--surface-sunken);
	}

	.actions button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.actions button.liked {
		color: var(--coral-600);
	}
</style>
