<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import PostHeader from '$lib/components/Community/PostHeader.svelte';
	import PostText from '$lib/components/Community/PostText.svelte';
	import MediaViewer from '$lib/components/Community/MediaViewer.svelte';
	import LikeButton from '$lib/components/Community/LikeButton.svelte';
	import PostLikesButton from '$lib/components/Community/PostLikesButton.svelte';
	import PostComments from '$lib/components/Community/PostComments.svelte';
	import { mediaKindLabel } from '$lib/communityMedia';
	import type { FeedPost, LatestPostMedia } from '$lib/types/community';

	let {
		post,
		onlikechange
	}: {
		post: FeedPost;
		// the heart was set to `liked` (a tap, or a rollback after a failed save)
		onlikechange: (liked: boolean) => void;
	} = $props();

	// A post has up to 4 items, photos and videos in any mix, shown in one grid in the order
	// they were attached. A video tile looks like a photo with a play icon; clicking any tile
	// opens the media viewer at that item.
	const MAX_TILES = 4;
	const tiles = $derived(post.media.slice(0, MAX_TILES));

	// the Comment button shows or hides the comments under the post
	let commentsOpen = $state(false);

	function toggleComments() {
		commentsOpen = !commentsOpen;
	}

	// null while the viewer is closed
	let viewerStartIndex = $state<number | null>(null);

	function openViewer(index: number) {
		viewerStartIndex = index;
	}

	function closeViewer() {
		viewerStartIndex = null;
	}

	function tileLabel(item: LatestPostMedia, index: number, total: number): string {
		const what = mediaKindLabel(item.kind);
		if (total === 1) {
			return `Open ${what}`;
		}
		return `Open ${what} ${index + 1} of ${total}`;
	}

	// "#t=0.1" makes browsers draw a frame from the start of the video instead of a blank box,
	// without loading the whole file.
	function videoTileSource(url: string): string {
		return `${url}#t=0.1`;
	}
</script>

<Card>
	<article class="post">
		<PostHeader {post} />

		{#if post.body}
			<PostText text={post.body} />
		{/if}

		{#if tiles.length > 0}
			<div class="media count-{tiles.length}">
				{#each tiles as item, i (i)}
					<button
						type="button"
						class="tile"
						onclick={() => openViewer(i)}
						aria-label={tileLabel(item, i, tiles.length)}
					>
						{#if item.kind === 'video'}
							<video
								src={videoTileSource(item.url)}
								muted
								playsinline
								preload="metadata"
								tabindex="-1"
								aria-hidden="true"
							></video>
							<span class="play-icon" aria-hidden="true">▶</span>
						{:else}
							<img src={item.url} alt="" loading="lazy" />
						{/if}
					</button>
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
			<!-- you can't like your own post; you see who liked it instead -->
			{#if post.isMine}
				<PostLikesButton postId={post.id} />
			{:else}
				<LikeButton postId={post.id} liked={post.likedByMe} {onlikechange} />
			{/if}
			<button type="button" onclick={toggleComments} aria-expanded={commentsOpen}>
				<span aria-hidden="true">💬</span> Comment
			</button>
		</div>

		{#if commentsOpen}
			<PostComments postId={post.id} />
		{/if}
	</article>
</Card>

{#if viewerStartIndex !== null}
	<MediaViewer {post} startIndex={viewerStartIndex} onclose={closeViewer} {onlikechange} />
{/if}

<style>
	.post {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.media {
		display: grid;
		gap: 4px;
		border-radius: var(--radius-md);
		overflow: hidden;
		margin: 0 -4px;
	}

	.tile {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: none;
		background: var(--surface-sunken);
		cursor: zoom-in;
	}

	.tile:focus-visible {
		outline: none;
		box-shadow: inset var(--shadow-focus);
	}

	/* We don't store photo or video dimensions, so every tile is cropped to fill its cell. */
	.tile img,
	.tile video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		pointer-events: none;
	}

	.play-icon {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: 56px;
		height: 56px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding-left: 4px;
		box-sizing: border-box;
		border-radius: var(--radius-pill);
		background: rgba(0, 0, 0, 0.55);
		color: #fff;
		font-size: 22px;
	}

	.media.count-1 .tile img,
	.media.count-1 .tile video {
		max-height: 480px;
	}

	/* a lone video has no frame size until its first frame loads; this keeps the tile from
	   collapsing in the meantime */
	.media.count-1 .tile video {
		min-height: 240px;
		background: #000;
	}

	.media.count-2 {
		grid-template-columns: 1fr 1fr;
	}

	.media.count-2 > *,
	.media.count-4 > * {
		aspect-ratio: 1 / 1;
	}

	.media.count-3 {
		grid-template-columns: 2fr 1fr;
		grid-template-rows: 1fr 1fr;
		aspect-ratio: 3 / 2;
	}

	.media.count-3 > * {
		min-height: 0;
	}

	.media.count-3 > :first-child {
		grid-row: span 2;
	}

	.media.count-4 {
		grid-template-columns: 1fr 1fr;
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
</style>
