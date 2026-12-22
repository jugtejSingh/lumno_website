<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
	import { onMount } from 'svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import ConfirmDialog from '$lib/components/utils/ConfirmDialog.svelte';
	import { formatPostTime } from '$lib/community';
	import type { PostComment, PostCommentPage, PostCommentThread } from '$lib/types/community';

	// The comments open under a post card: a box to write a comment, then the post's comments,
	// newest first. The list comes from GET /community/posts/<id>/comments and a new comment is
	// posted to the `comment` action in src/routes/(app)/community/+page.server.ts.
	// Plan: docs/community_post_comments_plan.md, flow 1.
	let { postId }: { postId: number } = $props();

	const FALLBACK_ERROR_MESSAGE = "Couldn't post your comment. Please try again.";
	const DELETE_FALLBACK_ERROR_MESSAGE = "Couldn't delete your comment. Please try again.";
	const REPLY_FALLBACK_ERROR_MESSAGE = "Couldn't post your reply. Please try again.";
	const EDIT_FALLBACK_ERROR_MESSAGE = "Couldn't save your changes. Please try again.";
	const REPLIES_PER_PAGE = 5;

	let comments = $state<PostCommentThread[]>([]);
	let loading = $state(true);
	let loadFailed = $state(false);

	// The "Show more comments" request, kept apart from the first load above.
	let hasMoreComments = $state(false);
	let loadingMoreComments = $state(false);
	let loadMoreFailed = $state(false);

	let body = $state('');
	let submitting = $state(false);
	// Shown under this box only, so a failed comment never shows on other posts' boxes.
	let errorMessage = $state('');

	// One delete at a time is enough. The comment being confirmed is kept here while the dialog is
	// open; parentCommentId is set when it is a reply.
	let commentToDelete = $state<{ comment: PostComment; parentCommentId: number | null } | null>(
		null
	);
	let deletingComment = $state(false);
	let deleteError = $state('');

	// Only one reply box is open at a time, so one set of reply state is enough. It is reset
	// whenever the box opens or moves to another comment.
	let replyingToCommentId = $state<number | null>(null);
	let replyBody = $state('');
	let replySubmitting = $state(false);
	let replyError = $state('');

	// Only one edit box is open at a time across the whole list (comments and replies).
	let editingCommentId = $state<number | null>(null);
	let editBody = $state('');
	let editSubmitting = $state(false);
	let editError = $state('');

	// How many replies are showing per top-level comment id; missing means REPLIES_PER_PAGE.
	let shownReplyCounts = $state<Record<number, number>>({});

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
			const page: PostCommentPage = await response.json();
			comments = page.comments;
			hasMoreComments = page.hasMore;
		} catch {
			loadFailed = true;
		} finally {
			loading = false;
		}
	}

	// Separate state from loadComments, so a failure here leaves the list showing.
	async function loadMoreComments() {
		const oldestShownComment = comments[comments.length - 1];
		if (!oldestShownComment) {
			return;
		}

		loadingMoreComments = true;
		loadMoreFailed = false;
		try {
			const query = new URLSearchParams({
				beforeId: String(oldestShownComment.id)
			});
			const response = await fetch(`/community/posts/${postId}/comments?${query}`);
			if (!response.ok) {
				loadMoreFailed = true;
				return;
			}
			const page: PostCommentPage = await response.json();
			comments.push(...page.comments);
			hasMoreComments = page.hasMore;
		} catch {
			loadMoreFailed = true;
		} finally {
			loadingMoreComments = false;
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
					comments.unshift({ ...newComment, replies: [] });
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

	function buildDeleteConfirmMessage(comment: PostComment, parentCommentId: number | null): string {
		if (parentCommentId !== null) {
			return 'Delete this comment?';
		}
		const thread = comments.find((candidate) => candidate.id === comment.id);
		const hasReplies = thread !== undefined && thread.replies.length > 0;
		return hasReplies ? 'Delete this comment and its replies?' : 'Delete this comment?';
	}

	function readShownReplyCount(commentId: number): number {
		return shownReplyCounts[commentId] ?? REPLIES_PER_PAGE;
	}

	function showMoreReplies(commentId: number) {
		shownReplyCounts[commentId] = readShownReplyCount(commentId) + REPLIES_PER_PAGE;
	}

	function openReplyBox(commentId: number) {
		replyingToCommentId = commentId;
		replyBody = '';
		replyError = '';
	}

	function closeReplyBox() {
		replyingToCommentId = null;
		replyBody = '';
		replyError = '';
	}

	function openEditBox(comment: PostComment) {
		// Clicking Edit again on the open box must not wipe what was typed.
		if (editingCommentId === comment.id) {
			return;
		}
		editingCommentId = comment.id;
		editBody = comment.body;
		editError = '';
	}

	function closeEditBox() {
		editingCommentId = null;
		editBody = '';
		editError = '';
	}

	// parentCommentId is set when the comment being edited is a reply.
	function findCommentToUpdate(
		commentId: number,
		parentCommentId: number | null
	): PostComment | undefined {
		if (parentCommentId === null) {
			return comments.find((comment) => comment.id === commentId);
		}
		const parentComment = comments.find((comment) => comment.id === parentCommentId);
		return parentComment?.replies.find((reply) => reply.id === commentId);
	}

	function editCommentWithoutReload(
		commentId: number,
		parentCommentId: number | null
	): SubmitFunction {
		return () => {
			editSubmitting = true;
			editError = '';

			return async ({ result }) => {
				editSubmitting = false;

				// No update() on success: it would reload the whole feed after every edit.
				if (result.type === 'success') {
					const editedComment = result.data?.editedComment as { body: string } | undefined;
					const commentToUpdate = findCommentToUpdate(commentId, parentCommentId);
					if (editedComment && commentToUpdate) {
						commentToUpdate.body = editedComment.body;
						commentToUpdate.edited = true;
					}
					closeEditBox();
					return;
				}

				if (result.type === 'redirect') {
					await applyAction(result);
					return;
				}

				// what the user typed stays in the box
				editError = readFailureMessage(result, EDIT_FALLBACK_ERROR_MESSAGE);
			};
		};
	}

	function postReplyWithoutReload(parentComment: PostCommentThread): SubmitFunction {
		return () => {
			replySubmitting = true;
			replyError = '';

			return async ({ result }) => {
				replySubmitting = false;

				// No update() on success: it would reload the whole feed after every reply.
				if (result.type === 'success') {
					const newReply = result.data?.comment as PostComment | undefined;
					if (newReply) {
						parentComment.replies.push(newReply);
						// the new reply is last, so it may be past the shown ones
						const shownCount = readShownReplyCount(parentComment.id);
						if (shownCount < parentComment.replies.length) {
							shownReplyCounts[parentComment.id] = parentComment.replies.length;
						}
					}
					closeReplyBox();
					return;
				}

				if (result.type === 'redirect') {
					await applyAction(result);
					return;
				}

				// what the user typed stays in the box
				replyError = readFailureMessage(result, REPLY_FALLBACK_ERROR_MESSAGE);
			};
		};
	}

	// parentCommentId is set when the comment being deleted is a reply.
	function removeDeletedComment(commentId: number, parentCommentId: number | null) {
		if (parentCommentId === null) {
			comments = comments.filter((comment) => comment.id !== commentId);
			return;
		}

		const parentComment = comments.find((comment) => comment.id === parentCommentId);
		if (parentComment) {
			parentComment.replies = parentComment.replies.filter((reply) => reply.id !== commentId);
		}
	}

	function openDeleteDialog(comment: PostComment, parentCommentId: number | null) {
		deleteError = '';
		commentToDelete = { comment, parentCommentId };
	}

	function closeDeleteDialog() {
		if (deletingComment) {
			return;
		}
		deleteError = '';
		commentToDelete = null;
	}

	const deleteCommentWithoutReload: SubmitFunction = () => {
		// The form only exists while commentToDelete is set, so null means nothing to do.
		if (commentToDelete === null) {
			return;
		}

		// Captured now: commentToDelete is cleared on success, before the list is updated.
		const commentId = commentToDelete.comment.id;
		const parentCommentId = commentToDelete.parentCommentId;

		deletingComment = true;
		deleteError = '';

		return async ({ result }) => {
			deletingComment = false;

			// No update() on success: it would reload the whole feed.
			if (result.type === 'success') {
				commentToDelete = null;
				removeDeletedComment(commentId, parentCommentId);
				return;
			}

			if (result.type === 'redirect') {
				await applyAction(result);
				return;
			}

			// the dialog stays open and the comment stays in the list
			deleteError = readFailureMessage(result, DELETE_FALLBACK_ERROR_MESSAGE);
		};
	};
</script>

{#snippet commentRow(comment: PostComment, parentCommentId: number | null, avatarSize: number)}
	<div class="comment">
		<Avatar name={comment.name} size={avatarSize} />
		<div class="comment-content">
			<div class="comment-meta">
				<a class="comment-name" href="/t/{comment.slug}">{comment.name}</a>
				<time class="comment-time" datetime={comment.createdAt}
					>{formatPostTime(new Date(comment.createdAt))}</time
				>
				{#if comment.edited}<span class="comment-time">· edited</span>{/if}
			</div>
			{#if editingCommentId === comment.id}
				<form
					class="edit-form"
					method="POST"
					action="/community?/editComment"
					use:enhance={editCommentWithoutReload(comment.id, parentCommentId)}
				>
					<input type="hidden" name="commentId" value={comment.id} />
					<textarea
						name="body"
						rows="2"
						maxlength="2000"
						required
						aria-label="Edit your comment"
						bind:value={editBody}></textarea>
					{#if editError}
						<p class="error" role="alert">{editError}</p>
					{/if}
					<div class="form-actions">
						<button type="button" class="link-button" onclick={closeEditBox}>Cancel</button>
						<Button type="submit" size="sm" disabled={editSubmitting}>Save</Button>
					</div>
				</form>
			{:else}
				<p class="comment-body">{comment.body}</p>
			{/if}
			<div class="comment-actions">
				<!-- Replies get no Reply button: replies are one level deep. -->
				{#if parentCommentId === null}
					<button
						type="button"
						class="link-button action-button"
						onclick={() => openReplyBox(comment.id)}>Reply</button
					>
				{/if}
				{#if comment.isMine}
					<button
						type="button"
						class="link-button action-button"
						onclick={() => openEditBox(comment)}>Edit</button
					>
					<button
						type="button"
						class="link-button delete-button"
						onclick={() => openDeleteDialog(comment, parentCommentId)}>Delete</button
					>
				{/if}
			</div>
		</div>
	</div>
{/snippet}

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
				{@const shownReplies = comment.replies.slice(0, readShownReplyCount(comment.id))}
				<li class="comment-thread">
					{@render commentRow(comment, null, 32)}

					{#if shownReplies.length > 0}
						<ul class="reply-list">
							{#each shownReplies as reply (reply.id)}
								<li class="comment">{@render commentRow(reply, comment.id, 24)}</li>
							{/each}
						</ul>
					{/if}

					{#if comment.replies.length > shownReplies.length}
						<div class="thread-indent">
							<button type="button" class="link-button" onclick={() => showMoreReplies(comment.id)}
								>Show more replies</button
							>
						</div>
					{/if}

					{#if replyingToCommentId === comment.id}
						<form
							class="reply-form thread-indent"
							method="POST"
							action="/community?/comment"
							use:enhance={postReplyWithoutReload(comment)}
						>
							<input type="hidden" name="postId" value={postId} />
							<input type="hidden" name="parentCommentId" value={comment.id} />
							<textarea
								name="body"
								rows="2"
								maxlength="2000"
								required
								aria-label="Write a reply"
								placeholder="Write a reply…"
								bind:value={replyBody}></textarea>
							{#if replyError}
								<p class="error" role="alert">{replyError}</p>
							{/if}
							<div class="form-actions">
								<button type="button" class="link-button" onclick={closeReplyBox}>Cancel</button>
								<Button type="submit" size="sm" disabled={replySubmitting}>Reply</Button>
							</div>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if loadMoreFailed}
		<p class="status">
			Couldn't load more comments.
			<button type="button" class="link-button" onclick={loadMoreComments}>Try again</button>
		</p>
	{:else if hasMoreComments}
		<div>
			<button
				type="button"
				class="link-button"
				disabled={loadingMoreComments}
				onclick={loadMoreComments}
				>{loadingMoreComments ? 'Loading…' : 'Show more comments'}</button
			>
		</div>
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

{#if commentToDelete}
	<ConfirmDialog
		open={true}
		title="Delete comment"
		action="/community?/deleteComment"
		submit={deleteCommentWithoutReload}
		busy={deletingComment}
		error={deleteError}
		onclose={closeDeleteDialog}
	>
		<input type="hidden" name="commentId" value={commentToDelete.comment.id} />
		{buildDeleteConfirmMessage(commentToDelete.comment, commentToDelete.parentCommentId)}
	</ConfirmDialog>
{/if}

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
		align-items: center;
		gap: 12px;
	}

	.comment-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.comment-thread {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.comment {
		display: flex;
		gap: 10px;
	}

	.reply-list {
		list-style: none;
		margin: 0;
		padding: 0 0 0 36px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.thread-indent {
		margin-left: 36px;
	}

	.comment-actions {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		margin-top: 2px;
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

	.action-button,
	.delete-button {
		font-size: 13px;
	}

	.delete-button:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
