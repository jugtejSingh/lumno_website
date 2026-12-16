<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
	import { onMount } from 'svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { formatPostTime } from '$lib/community';
	import type { PostComment } from '$lib/types/community';

	// The comments open under a post card: a box to write a comment, then the post's comments,
	// newest first. The list comes from GET /community/posts/<id>/comments and a new comment is
	// posted to the `comment` action in src/routes/(app)/community/+page.server.ts.
	// Plan: docs/community_post_comments_plan.md, flow 1.
	let { postId }: { postId: number } = $props();

	const FALLBACK_ERROR_MESSAGE = "Couldn't post your comment. Please try again.";
	const DELETE_FALLBACK_ERROR_MESSAGE = "Couldn't delete your comment. Please try again.";

	let comments = $state<PostComment[]>([]);
	let loading = $state(true);
	let loadFailed = $state(false);

	let body = $state('');
	let submitting = $state(false);
	// Shown under this box only, so a failed comment never shows on other posts' boxes.
	let errorMessage = $state('');

	// One delete at a time is enough: the id being deleted, and the one failed delete's message
	// (shown under that comment only).
	let deletingCommentId = $state<number | null>(null);
	let deleteError = $state<{ commentId: number; message: string } | null>(null);

	// Any failure (network, server error, or an expired session sending back the login page
	// instead of JSON) shows "Try again".
	async function loadComments() {
		loading = true;
		loadFailed = false;
		try {
			const response = await fetch(`/community/posts/${postId}/comments`);
			if (!response.ok) {
				loadFailed = true;
				return;
			}
			comments = await response.json();
		} catch {
			loadFailed = true;
		} finally {
			loading = false;
		}
	}

	onMount(loadComments);

	function readFailureMessage(
		result: ActionResult,
		fallbackMessage: string = FALLBACK_ERROR_MESSAGE
	): string {
		if (result.type === 'failure') {
			const commentMessage = result.data?.commentMessage;
			if (typeof commentMessage === 'string' && commentMessage !== '') {
				return commentMessage;
			}
		}
		return fallbackMessage;
	}

	const postCommentWithoutReload: SubmitFunction = () => {
		submitting = true;
		errorMessage = '';

		return async ({ result }) => {
			submitting = false;

			// No update() on success: it would reload the whole feed after every comment.
			if (result.type === 'success') {
				const newComment = result.data?.comment as PostComment | undefined;
				if (newComment) {
					comments.unshift(newComment);
				}
				body = '';
				return;
			}

			// e.g. the session expired and the server sends the user to /login
			if (result.type === 'redirect') {
				await applyAction(result);
				return;
			}

			// what the user typed stays in the box
			errorMessage = readFailureMessage(result);
		};
	};

	function deleteCommentWithoutReload(commentId: number): SubmitFunction {
		return ({ cancel }) => {
			if (!confirm('Delete this comment?')) {
				cancel();
				return;
			}

			deletingCommentId = commentId;
			deleteError = null;

			return async ({ result }) => {
				deletingCommentId = null;

				// No update() on success: it would reload the whole feed.
				if (result.type === 'success') {
					comments = comments.filter((comment) => comment.id !== commentId);
					return;
				}

				if (result.type === 'redirect') {
					await applyAction(result);
					return;
				}

				// the comment stays in the list
				deleteError = {
					commentId,
					message: readFailureMessage(result, DELETE_FALLBACK_ERROR_MESSAGE)
				};
			};
		};
	}
</script>

<div class="comments">
	<form method="POST" action="/community?/comment" use:enhance={postCommentWithoutReload}>
		<input type="hidden" name="postId" value={postId} />
		<label class="visually-hidden" for="comment-body-{postId}">Write a comment</label>
		<textarea
			id="comment-body-{postId}"
			name="body"
			rows="2"
			maxlength="2000"
			required
			placeholder="Write a comment…"
			bind:value={body}></textarea>
		{#if errorMessage}
			<p class="error" role="alert">{errorMessage}</p>
		{/if}
		<div class="form-actions">
			<Button type="submit" size="sm" disabled={submitting}>Post</Button>
		</div>
	</form>

	{#if comments.length > 0}
		<ul class="comment-list">
			{#each comments as comment (comment.id)}
				<li class="comment">
					<Avatar name={comment.name} size={32} />
					<div class="comment-content">
						<div class="comment-meta">
							<a class="comment-name" href="/t/{comment.slug}">{comment.name}</a>
							<time class="comment-time" datetime={comment.createdAt}
								>{formatPostTime(new Date(comment.createdAt))}</time
							>
						</div>
						<p class="comment-body">{comment.body}</p>
						{#if comment.isMine}
							<form
								class="delete-form"
								method="POST"
								action="/community?/deleteComment"
								use:enhance={deleteCommentWithoutReload(comment.id)}
							>
								<input type="hidden" name="commentId" value={comment.id} />
								<button
									type="submit"
									class="link-button delete-button"
									disabled={deletingCommentId === comment.id}>Delete</button
								>
							</form>
							{#if deleteError?.commentId === comment.id}
								<p class="error" role="alert">{deleteError.message}</p>
							{/if}
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}

	{#if loading}
		<p class="status">Loading…</p>
	{:else if loadFailed}
		<p class="status">
			Couldn't load comments.
			<button type="button" class="link-button" onclick={loadComments}>Try again</button>
		</p>
	{:else if comments.length === 0}
		<p class="status">No comments yet.</p>
	{/if}
</div>

<style>
	.comments {
		display: flex;
		flex-direction: column;
		gap: 16px;
		border-top: 1px solid var(--border-subtle);
		padding-top: 12px;
		margin-top: 8px;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	textarea {
		width: 100%;
		box-sizing: border-box;
		resize: vertical;
		padding: 10px 12px;
		border: 1px solid var(--outline);
		border-radius: var(--radius-md);
		background: var(--surface-card);
		font-family: var(--font-body);
		font-size: 14px;
		color: var(--text-primary);
	}

	textarea:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.error {
		margin: 0;
		font-size: 13px;
		color: var(--danger);
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
	}

	.comment-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.comment {
		display: flex;
		gap: 10px;
	}

	.comment-content {
		flex: 1;
		min-width: 0;
	}

	.comment-meta {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 4px 8px;
	}

	.comment-name {
		font-weight: 600;
		font-size: 14px;
		color: var(--text-primary);
		text-decoration: none;
	}

	.comment-name:hover {
		text-decoration: underline;
	}

	.comment-time {
		font-size: 13px;
		color: var(--text-muted);
	}

	.comment-body {
		margin: 2px 0 0;
		font-size: 14px;
		color: var(--text-primary);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.delete-form {
		margin-top: 2px;
		align-items: flex-start;
	}

	.status {
		margin: 0;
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

	.delete-button {
		font-size: 13px;
	}

	.delete-button:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
