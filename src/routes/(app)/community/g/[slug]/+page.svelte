<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';
	import Button from '$lib/components/utils/Button.svelte';
	import Card from '$lib/components/utils/Card.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import GroupIcon from '$lib/components/Community/GroupIcon.svelte';
	import PostComposer from '$lib/components/Community/PostComposer.svelte';
	import PostCard from '$lib/components/Community/PostCard.svelte';
	import ConfirmDialog from '$lib/components/utils/ConfirmDialog.svelte';
	import EditGroupDialog from '$lib/components/Community/EditGroupDialog.svelte';
	import { formatMemberCount } from '$lib/community';
	import { untrack } from 'svelte';
	import type { FeedPost, GroupMembershipStatus, GroupRole } from '$lib/types/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	type MembershipUpdate = {
		groupId: number;
		status: GroupMembershipStatus;
		role: GroupRole;
		memberCount: number;
	};

	let membershipOverride = $state<MembershipUpdate | null>(null);
	let submitting = $state(false);

	// Posts from the load, copied into local state so likes/edits/deletes update without a reload.
	let posts = $state<FeedPost[]>(untrack(() => structuredClone(data.posts)));

	// Re-copy after the page data reloads (e.g. after posting), so new posts show up.
	$effect(() => {
		posts = structuredClone(data.posts);
	});

	// Sets the heart and moves the count shown on the page with it. LikeButton calls this on a
	// tap and again on a rollback; it does the saving itself. The count only changes on the
	// page; a reload shows the loaded count again.
	function setLikeOnPage(post: FeedPost, liked: boolean) {
		if (post.likedByMe === liked) {
			return;
		}
		post.likedByMe = liked;
		if (liked) {
			post.likeCount += 1;
		} else {
			post.likeCount -= 1;
		}
	}

	function removePostFromPage(postId: number) {
		posts = posts.filter((post) => post.id !== postId);
	}

	function updatePostOnPage(post: FeedPost, body: string) {
		post.body = body;
		post.edited = true;
	}

	const group = $derived.by(() => {
		if (membershipOverride && membershipOverride.groupId === data.group.id) {
			return {
				...data.group,
				myStatus: membershipOverride.status,
				myRole: membershipOverride.role,
				memberCount: membershipOverride.memberCount
			};
		}
		return data.group;
	});

	let editOpen = $state(false);

	const canEdit = $derived(
		group.myStatus === 'active' && (group.myRole === 'founder' || group.myRole === 'admin')
	);

	const canDelete = $derived(group.myStatus === 'active' && group.myRole === 'founder');
	let deleting = $state(false);
	let deleteOpen = $state(false);
	let deleteError = $state('');

	function openDeleteDialog() {
		deleteError = '';
		deleteOpen = true;
	}

	function closeDeleteDialog() {
		if (deleting) {
			return;
		}
		deleteError = '';
		deleteOpen = false;
	}

	const roleLabel = $derived.by(() => {
		if (group.myStatus !== 'active') return null;
		if (group.myRole === 'founder') return 'Founder';
		if (group.myRole === 'admin') return 'Admin';
		return 'Member';
	});

	function readErrorMessage(result: ActionResult, fallback: string): string {
		if (result.type === 'failure') {
			const message = result.data?.groupMessage;
			if (typeof message === 'string' && message !== '') {
				return message;
			}
		}
		return fallback;
	}

	function submitMembership(successText: string, fallbackError: string): SubmitFunction {
		return () => {
			submitting = true;

			return async ({ result }) => {
				submitting = false;

				if (result.type === 'success') {
					const membership = result.data?.membership as MembershipUpdate | undefined;
					if (membership) {
						membershipOverride = membership;
					}
					toast.success(successText);
					return;
				}

				if (result.type === 'redirect') {
					await applyAction(result);
					return;
				}

				toast.error(readErrorMessage(result, fallbackError));
			};
		};
	}

	const submitDeleteGroup: SubmitFunction = () => {
		deleting = true;
		deleteError = '';

		return async ({ result }) => {
			if (result.type === 'redirect') {
				// Toast first: the Toaster lives in the root layout, so it survives the navigation.
				toast.success('Group deleted');
				await applyAction(result);
				return;
			}

			deleting = false;

			let message = "Couldn't delete this group. Please try again.";
			if (result.type === 'failure') {
				const serverMessage = result.data?.deleteGroupError;
				if (typeof serverMessage === 'string' && serverMessage !== '') {
					message = serverMessage;
				}
			}
			deleteError = message;
		};
	};
</script>

<div class="page">
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href="/community">Community</a>
		<span aria-hidden="true">/</span>
		<a href="/community/groups">Groups</a>
	</nav>

	<Card>
		<header class="header">
			<GroupIcon name={group.name} id={group.id} size={56} />
			<div class="header-body">
				<div class="header-top">
					<div class="title-block">
						<div class="title-row">
							<h1>{group.name}</h1>
							{#if roleLabel}
								<Tag color="plum">{roleLabel}</Tag>
							{/if}
						</div>
						<div class="meta">{formatMemberCount(group.memberCount)}</div>
					</div>

					<div class="membership-action">
						{#if group.myStatus === 'banned'}
							<Tag color="coral">Banned</Tag>
						{:else if group.myStatus === 'active'}
							{#if canEdit}
								<Button variant="secondary" size="sm" onclick={() => (editOpen = true)}>
									Edit group
								</Button>
							{/if}
							{#if canDelete}
								<Button variant="secondary" size="sm" onclick={openDeleteDialog}>Delete group</Button>
							{/if}
							{#if group.myRole !== 'founder'}
								<form
									method="POST"
									action="?/leaveGroup"
									use:enhance={submitMembership(
										`Left ${group.name}`,
										"Couldn't leave this group. Please try again."
									)}
								>
									<input type="hidden" name="groupId" value={group.id} />
									<Button type="submit" variant="secondary" size="sm" disabled={submitting}>
										{submitting ? 'Leaving…' : 'Leave group'}
									</Button>
								</form>
							{/if}
						{:else}
							<form
								method="POST"
								action="?/joinGroup"
								use:enhance={submitMembership(
									`Joined ${group.name}`,
									"Couldn't join this group. Please try again."
								)}
							>
								<input type="hidden" name="groupId" value={group.id} />
								<Button type="submit" size="sm" disabled={submitting}>
									{submitting ? 'Joining…' : 'Join group'}
								</Button>
							</form>
						{/if}
					</div>
				</div>

				<p class="description">{group.description}</p>
				{#if group.tags.length > 0}
					<div class="tags">
						{#each group.tags as tag (tag)}
							<Tag color="sage">{tag}</Tag>
						{/each}
					</div>
				{/if}
			</div>
		</header>

		{#if group.rules}
			<div class="rules">
				<h2>Group rules</h2>
				<p>{group.rules}</p>
			</div>
		{/if}
	</Card>

	<EditGroupDialog open={editOpen} onclose={() => (editOpen = false)} {group} />

	<ConfirmDialog
		open={deleteOpen}
		title="Delete group"
		action="?/deleteGroup"
		submit={submitDeleteGroup}
		busy={deleting}
		error={deleteError}
		confirmLabel="Delete group"
		onclose={closeDeleteDialog}
	>
		<input type="hidden" name="groupId" value={group.id} />
		Delete <strong>{group.name}</strong>? This can't be undone.
	</ConfirmDialog>

	{#if group.myStatus === 'active'}
		<PostComposer name={data.user.name} groupId={group.id} />
	{:else}
		<Card>
			<p class="join-hint">Join this group to post.</p>
		</Card>
	{/if}

	{#each posts as post (post.id)}
		<PostCard
			{post}
			onlikechange={(liked) => setLikeOnPage(post, liked)}
			onedit={(body) => updatePostOnPage(post, body)}
			ondelete={() => removePostFromPage(post.id)}
		/>
	{:else}
		<Card>
			<p class="join-hint">No posts in this group yet.</p>
		</Card>
	{/each}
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

	.header-top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
		flex-wrap: wrap;
	}

	.title-block {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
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

	.membership-action {
		flex-shrink: 0;
		display: flex;
		gap: 8px;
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

	.join-hint {
		margin: 0;
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 12px 0;
	}
</style>
