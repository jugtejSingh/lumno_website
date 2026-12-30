<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import PostComposer from '$lib/components/Community/PostComposer.svelte';
	import PostCard from '$lib/components/Community/PostCard.svelte';
	import GroupsCard from '$lib/components/Community/GroupsCard.svelte';
	import { COMMUNITY_GUIDELINES } from '$lib/community';
	import { untrack } from 'svelte';
	import type { FeedPost } from '$lib/types/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const TAG_COLORS = ['plum', 'coral', 'sage', 'citrus'] as const;

	// Real posts from the load. Copied into local state so the like button can update the
	// heart and count on the page without a reload.
	let posts = $state<FeedPost[]>(untrack(() => structuredClone(data.posts)));

	// Re-copy after the page data reloads (e.g. after posting), so new posts show up.
	$effect(() => {
		posts = structuredClone(data.posts);
	});

	const me = $derived({
		name: data.user.name,
		slug: data.therapist.slug,
		tags: data.therapist.tags,
		location: data.therapist.location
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
</script>

<div class="layout">
	<aside class="left">
		<Card>
			<div class="me">
				<div class="me-cover" aria-hidden="true"></div>
				<div class="me-avatar">
					<Avatar name={me.name} size={64} />
				</div>
				<a class="me-name" href="/t/{me.slug}">{me.name}</a>
				{#if me.location}
					<div class="me-meta">{me.location}</div>
				{/if}
				{#if me.tags.length > 0}
					<div class="tag-row">
						{#each me.tags.slice(0, 3) as tag, i (tag)}
							<Tag color={TAG_COLORS[i % TAG_COLORS.length]}>{tag}</Tag>
						{/each}
					</div>
				{/if}
				<Button variant="secondary" size="sm" href="/t/{me.slug}">View profile</Button>
			</div>
		</Card>
	</aside>

	<main class="center">
		<PostComposer name={me.name} />

		<!-- the right column (with Your groups) is hidden on smaller screens -->
		<div class="groups-mobile">
			<Button variant="secondary" size="sm" href="/community/groups">
				Groups ({data.joinedGroups.length})
			</Button>
		</div>

		{#each posts as post (post.id)}
			<PostCard
				{post}
				onlikechange={(liked) => setLikeOnPage(post, liked)}
				onedit={(body) => updatePostOnPage(post, body)}
				ondelete={() => removePostFromPage(post.id)}
			/>
		{:else}
			<Card>
				<div class="empty">No posts yet. Be the first to share something with colleagues.</div>
			</Card>
		{/each}
	</main>

	<aside class="right">
		<GroupsCard groups={data.joinedGroups} />
		<Card>
			<div class="side">
				<div class="side-title">Find colleagues</div>
				<p class="side-text">
					Search the directory by name or specialty to find someone to refer a client to.
				</p>
				<Button variant="secondary" size="sm" href="/community/directory">Open directory</Button>
			</div>
		</Card>
		<Card>
			<div class="side">
				<div class="side-title">Community guidelines</div>
				<ul class="guidelines">
					{#each COMMUNITY_GUIDELINES.slice(0, 3) as g (g.title)}
						<li>{g.title}</li>
					{/each}
				</ul>
			</div>
		</Card>
	</aside>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr) 280px;
		gap: 20px;
		align-items: start;
		max-width: 1180px;
	}

	.left,
	.right {
		display: flex;
		flex-direction: column;
		gap: 16px;
		position: sticky;
		top: 16px;
	}

	.center {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}

	.groups-mobile {
		display: none;
	}

	@media (max-width: 1100px) {
		.layout {
			grid-template-columns: 220px minmax(0, 1fr);
		}
		.right {
			display: none;
		}
		.groups-mobile {
			display: flex;
			justify-content: flex-end;
		}
	}

	@media (max-width: 760px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
		.left {
			display: none;
		}
	}

	.me {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 8px;
		margin: -24px -24px 0;
		padding-bottom: 4px;
	}

	.me-cover {
		align-self: stretch;
		height: 64px;
		background: var(--gradient-banner);
		border-radius: var(--radius-xl) var(--radius-xl) 0 0;
	}

	.me-avatar {
		margin-top: -40px;
		border-radius: var(--radius-pill);
		border: 3px solid var(--surface-card);
		background: var(--surface-card);
	}

	.me-name {
		font-weight: 700;
		font-size: 16px;
		color: var(--text-primary);
		text-decoration: none;
		padding: 0 16px;
	}

	.me-name:hover {
		text-decoration: underline;
	}

	.me-meta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.tag-row {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		justify-content: center;
		padding: 0 16px;
	}

	.empty {
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 16px 0;
	}

	.side {
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: flex-start;
	}

	.side-title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 16px;
		color: var(--text-primary);
	}

	.side-text {
		margin: 0;
		font-size: 13px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
	}

	.guidelines {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		color: var(--text-secondary);
	}
</style>
