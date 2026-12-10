<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import PostComposer from '$lib/components/Community/PostComposer.svelte';
	import PostCard from '$lib/components/Community/PostCard.svelte';
	import GroupsCard from '$lib/components/Community/GroupsCard.svelte';
	import BrowseGroupsDialog from '$lib/components/Community/BrowseGroupsDialog.svelte';
	import { COMMUNITY_GUIDELINES } from '$lib/community';
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import type { CommunityGroup, FeedPost } from '$lib/types/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const TAG_COLORS = ['plum', 'coral', 'sage', 'citrus'] as const;

	// Real posts from the load. Copied into local state so the composer and like button can
	// still update the page; neither is saved yet.
	let posts = $state<FeedPost[]>(untrack(() => structuredClone(data.posts)));

	// FAKE DATA: groups that exist on the platform, with the viewer's status in each
	let groups = $state<CommunityGroup[]>([
		{
			id: 1,
			name: 'CBT Practitioners',
			description: 'Worksheets, case formulation questions and new research on CBT.',
			memberCount: 248,
			privacy: 'public',
			myStatus: 'member'
		},
		{
			id: 2,
			name: 'Grief & Loss Circle',
			description: 'A small, private space for therapists working with bereavement.',
			memberCount: 61,
			privacy: 'private',
			myStatus: 'member'
		},
		{
			id: 3,
			name: 'Pune Therapists',
			description: 'Referrals, meetups and local resources for practitioners in Pune.',
			memberCount: 39,
			privacy: 'public',
			myStatus: 'member'
		},
		{
			id: 4,
			name: 'Child & Adolescent Mental Health',
			description: 'Play therapy, school liaison and working with parents.',
			memberCount: 173,
			privacy: 'public',
			myStatus: 'none'
		},
		{
			id: 5,
			name: 'EMDR & Trauma',
			description: 'For EMDR-trained clinicians: protocols, consultation and training news.',
			memberCount: 92,
			privacy: 'private',
			myStatus: 'none'
		},
		{
			id: 6,
			name: 'Starting a Private Practice',
			description: 'Pricing, paperwork, marketing and the business side of solo practice.',
			memberCount: 310,
			privacy: 'public',
			myStatus: 'none'
		},
		{
			id: 7,
			name: 'Queer Affirmative Therapists',
			description: 'Peer support and resources for LGBTQIA+ affirmative practice.',
			memberCount: 84,
			privacy: 'private',
			myStatus: 'none'
		},
		{
			id: 8,
			name: 'Mumbai Peer Supervision',
			description: 'Monthly in-person peer supervision for Mumbai-based therapists.',
			memberCount: 27,
			privacy: 'public',
			myStatus: 'none'
		}
	]);
	let browseGroupsOpen = $state(false);
	const myGroups = $derived(groups.filter((g) => g.myStatus === 'member'));

	function joinGroup(group: CommunityGroup) {
		const target = groups.find((g) => g.id === group.id);
		if (!target) return;
		if (target.privacy === 'private') {
			target.myStatus = 'requested';
			toast.success(`Request sent to ${target.name} (preview only)`);
		} else {
			target.myStatus = 'member';
			target.memberCount += 1;
			toast.success(`Joined ${target.name} (preview only)`);
		}
	}

	const me = $derived({
		name: data.user.name,
		slug: data.therapist.slug,
		tags: data.therapist.tags,
		location: data.therapist.location
	});

	function addPost(body: string) {
		const nextId = Math.max(0, ...posts.map((p) => p.id)) + 1;
		posts = [
			{
				id: nextId,
				author: {
					name: me.name,
					headline: [...me.tags.slice(0, 2), me.location].filter(Boolean).join(' · '),
					slug: me.slug
				},
				body,
				images: [],
				createdAt: new Date(),
				edited: false,
				likeCount: 0,
				likedByMe: false,
				commentCount: 0,
				isMine: true
			},
			...posts
		];
		toast.success('Posted (preview only, not saved)');
	}

	function toggleLike(post: FeedPost) {
		post.likedByMe = !post.likedByMe;
		post.likeCount += post.likedByMe ? 1 : -1;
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
		<PostComposer name={me.name} onpost={addPost} />

		<!-- the right column (with Your groups) is hidden on smaller screens -->
		<div class="groups-mobile">
			<Button variant="secondary" size="sm" onclick={() => (browseGroupsOpen = true)}>
				Groups ({myGroups.length})
			</Button>
		</div>

		<div class="preview-note">Posting and likes aren't saved yet.</div>

		{#each posts as post (post.id)}
			<PostCard
				{post}
				onlike={() => toggleLike(post)}
				oncomment={() => toast('Comments are coming soon')}
			/>
		{:else}
			<Card>
				<div class="empty">No posts yet. Be the first to share something with colleagues.</div>
			</Card>
		{/each}
	</main>

	<aside class="right">
		<GroupsCard groups={myGroups} onbrowse={() => (browseGroupsOpen = true)} />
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

<BrowseGroupsDialog
	open={browseGroupsOpen}
	{groups}
	onclose={() => (browseGroupsOpen = false)}
	onjoin={joinGroup}
/>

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

	.preview-note {
		font-size: 12px;
		color: var(--text-muted);
		text-align: center;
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
