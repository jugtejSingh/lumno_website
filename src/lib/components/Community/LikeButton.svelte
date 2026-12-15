<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';

	// The heart under a community post. It's a real form posting to the `like` / `unlike`
	// actions in src/routes/(app)/community/+page.server.ts, so it also works without JS.
	// Plan: docs/community_post_likes_plan.md, "Switch to form actions".
	//
	// Like Facebook and Instagram: the heart flips straight away and every tap sends its own
	// request. If a tap's save fails, the heart goes back to how it was before that tap, but
	// only if no newer tap has changed it since (the newer tap's own request decides then).
	// The page owns the post, so changes go out through `onlikechange` instead of mutating props.
	let {
		postId,
		liked,
		onlikechange
	}: {
		postId: number;
		liked: boolean;
		onlikechange: (liked: boolean) => void;
	} = $props();

	const FALLBACK_ERROR_MESSAGE = "Couldn't save your like. Please try again.";

	// Absolute, so the button works on any page, not only /community.
	const formAction = $derived(liked ? '/community?/unlike' : '/community?/like');

	// The message to show for a failed save: the action's `likeMessage` (own post, too many
	// likes, post gone), the error's message (e.g. the site-wide rate limit), or the fallback.
	function readFailureMessage(result: ActionResult): string {
		if (result.type === 'failure') {
			const likeMessage = result.data?.likeMessage;
			if (typeof likeMessage === 'string' && likeMessage !== '') {
				return likeMessage;
			}
		}
		if (result.type === 'error') {
			const errorMessage = result.error?.message;
			if (typeof errorMessage === 'string' && errorMessage !== '') {
				return errorMessage;
			}
		}
		return FALLBACK_ERROR_MESSAGE;
	}

	// SvelteKit reads the form's action before this runs, so the flip below can't change which
	// action this tap posts to.
	const saveLikeWithoutReload: SubmitFunction = () => {
		const likedBeforeTap = liked;
		const likedAfterTap = !likedBeforeTap;
		onlikechange(likedAfterTap);

		return async ({ result }) => {
			// No update() on success: it would reload the whole feed after every like.
			if (result.type === 'success') {
				return;
			}

			// e.g. the session expired and the server sends the user to /login
			if (result.type === 'redirect') {
				await applyAction(result);
				return;
			}

			// 'failure' (from fail()) and 'error' (a thrown error, a 500, the site-wide limit)
			const heartUnchangedSinceTap = liked === likedAfterTap;
			if (heartUnchangedSinceTap) {
				onlikechange(likedBeforeTap);
			}
			toast.error(readFailureMessage(result));
		};
	};
</script>

<form class="like-form" method="POST" action={formAction} use:enhance={saveLikeWithoutReload}>
	<input type="hidden" name="postId" value={postId} />
	<button type="submit" class:liked aria-pressed={liked}>
		<span aria-hidden="true">{liked ? '♥' : '♡'}</span> Like
	</button>
</form>

<style>
	.like-form {
		flex: 1;
		display: flex;
	}

	button {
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

	button:hover {
		background: var(--surface-sunken);
	}

	button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	button.liked {
		color: var(--coral-600);
	}
</style>
