<script lang="ts">
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import { formatPostTime } from '$lib/community';
	import type { PostLiker, PostLikersPage } from '$lib/types/community';

	// Shown instead of the Like button on your own posts. Opens a modal listing who liked the
	// post, newest first, 20 at a time with "Show more". The list comes from
	// GET /community/posts/<id>/likes, which only answers the post's author.
	// Plan: docs/community_post_likes_plan.md, flow 4.
	let { postId }: { postId: number } = $props();

	let open = $state(false);
	let likers = $state<PostLiker[]>([]);
	let hasMore = $state(false);
	let loading = $state(false);
	let loadFailed = $state(false);

	// Loads the next 20 likers after the ones already shown. Any failure (network, server error,
	// or an expired session sending back the login page instead of JSON) shows "Try again".
	async function loadNextLikers() {
		loading = true;
		loadFailed = false;
		try {
			const offset = likers.length;
			const response = await fetch(`/community/posts/${postId}/likes?offset=${offset}`);
			if (!response.ok) {
				loadFailed = true;
				return;
			}
			const page: PostLikersPage = await response.json();
			addNewLikers(page.likers);
			hasMore = page.hasMore;
		} catch {
			loadFailed = true;
		} finally {
			loading = false;
		}
	}

	// A new like while the modal is open pushes everyone down one place, so the next page can
	// repeat a name. Svelte's keyed list throws on a repeated slug, so skip ones already shown.
	function addNewLikers(pageLikers: PostLiker[]) {
		const shownSlugs = new Set(likers.map((liker) => liker.slug));
		for (const liker of pageLikers) {
			if (!shownSlugs.has(liker.slug)) {
				likers.push(liker);
			}
		}
	}

	// Every open starts fresh, so new likes since last time show up.
	function openLikes() {
		likers = [];
		hasMore = false;
		open = true;
		loadNextLikers();
	}

	function closeLikes() {
		open = false;
	}

	// While the modal is open, Escape closes only the modal and the arrow keys do nothing.
	// Without this, inside the media viewer Escape would close the viewer too and the arrows
	// would change the photo behind the modal. This runs in the capture phase on window, before
	// the viewer's own window listener, and stops the key from reaching it.
	function handleKeysWhileOpen(event: KeyboardEvent) {
		if (!open) {
			return;
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeLikes();
			return;
		}
		const isArrowKey = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
		if (isArrowKey) {
			event.stopPropagation();
		}
	}
</script>

<svelte:window onkeydowncapture={handleKeysWhileOpen} />

<button type="button" class="likes-button" onclick={openLikes}>
	<span aria-hidden="true">♥</span> Likes
</button>

<Dialog {open} title="Likes" onclose={closeLikes} width="clamp(300px, 32vw, 420px)">
	{#if likers.length > 0}
		<ul class="likers">
			{#each likers as liker (liker.slug)}
				<li class="liker">
					<Avatar name={liker.name} size={36} />
					<a class="liker-name" href="/t/{liker.slug}">{liker.name}</a>
					<time class="liker-time" datetime={liker.likedAt}
						>{formatPostTime(new Date(liker.likedAt))}</time
					>
				</li>
			{/each}
		</ul>
	{/if}

	{#if loading}
		<p class="status">Loading…</p>
	{:else if loadFailed}
		<p class="status">
			Couldn't load likes.
			<button type="button" class="link-button" onclick={loadNextLikers}>Try again</button>
		</p>
	{:else if likers.length === 0}
		<p class="status">No likes yet.</p>
	{:else if hasMore}
		<button type="button" class="show-more" onclick={loadNextLikers}>Show more</button>
	{/if}
</Dialog>

<style>
	.likes-button {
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

	.likes-button:hover {
		background: var(--surface-sunken);
	}

	.likes-button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.likers {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.liker {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.liker-name {
		flex: 1;
		font-weight: 600;
		color: var(--text-primary);
		text-decoration: none;
	}

	.liker-name:hover {
		text-decoration: underline;
	}

	.liker-time {
		font-size: 13px;
		color: var(--text-muted);
	}

	.status {
		margin: 12px 0 0;
		color: var(--text-muted);
		font-size: 14px;
	}

	.link-button {
		border: none;
		background: transparent;
		padding: 0;
		font: inherit;
		color: var(--coral-600);
		font-weight: 600;
		cursor: pointer;
	}

	.show-more {
		margin-top: 16px;
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--outline);
		border-radius: var(--radius-md);
		background: transparent;
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
	}

	.show-more:hover {
		background: var(--surface-sunken);
	}
</style>
