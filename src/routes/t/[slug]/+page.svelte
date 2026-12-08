<script lang="ts">
	import Logo from '$lib/components/utils/Logo.svelte';
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { enhance } from '$lib/enhance';
	import { toast } from 'svelte-sonner';
	import { untrack } from 'svelte';
	import type { ProfileVisibility } from '$lib/profileAccess';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const TAG_COLORS = ['plum', 'coral', 'sage', 'citrus'] as const;
	const FORMAT_LABELS: Record<string, string> = {
		remote: 'Remote',
		in_person: 'In-person',
		hybrid: 'Remote & in-person'
	};

	const VISIBILITY_OPTIONS: { value: ProfileVisibility; label: string; hint: string }[] = [
		{ value: 'public', label: 'Public', hint: 'Anyone with the link can see this page.' },
		{
			value: 'therapists',
			label: 'Therapists only',
			hint: 'Only members of the Lumno community can see this page.'
		},
		{ value: 'private', label: 'Private', hint: 'Only you can see this page.' }
	];

	// shown straight away on click, put back if the save fails
	let visibility = $state<ProfileVisibility>(untrack(() => data.visibility));
	const visibilityHint = $derived(VISIBILITY_OPTIONS.find((o) => o.value === visibility)!.hint);

	const metaLine = $derived(
		[
			data.profile.sessionFormat ? FORMAT_LABELS[data.profile.sessionFormat] : null,
			data.profile.location
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<svelte:head>
	<title>{data.profile.name} · Lumno</title>
	<!-- kept out of search engines until there's an explicit "let search engines list me" option -->
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<header class="top">
		<Logo />
		{#if data.isOwner}
			<Button variant="secondary" size="sm" href="/dashboard">Back to app</Button>
		{/if}
	</header>

	<main class="content">
		<Card>
			<div class="hero">
				<div class="cover" aria-hidden="true"></div>
				<div class="identity">
					<div class="avatar-ring">
						<Avatar name={data.profile.name} size={96} />
					</div>
					<div class="identity-text">
						<h1 class="name">{data.profile.name}</h1>
						{#if metaLine}
							<div class="meta">{metaLine}</div>
						{/if}
					</div>
					{#if data.isOwner}
						<div class="owner-actions">
							<Button variant="secondary" size="sm" href="/settings#community-profile">
								Edit profile
							</Button>
						</div>
					{/if}
				</div>
			</div>
		</Card>

		{#if data.isOwner}
			<Card>
				<div class="section">
					<div class="section-title">Who can see this page</div>
					<form
						class="segmented"
						method="POST"
						action="?/setVisibility"
						aria-label="Who can see this page"
						use:enhance={({ submitter }) => {
							const previous = visibility;
							const picked = submitter?.getAttribute('value');
							if (picked) {
								visibility = picked as ProfileVisibility;
							}
							return async ({ result, update }) => {
								await update({ reset: false });
								if (result.type === 'success') {
									toast.success('Saved');
								} else {
									visibility = previous;
									if (result.type === 'failure') {
										toast.error('Could not save. Please try again.');
									}
								}
							};
						}}
					>
						{#each VISIBILITY_OPTIONS as option (option.value)}
							<button
								type="submit"
								name="visibility"
								value={option.value}
								aria-pressed={visibility === option.value}
								class:active={visibility === option.value}
							>
								{option.label}
							</button>
						{/each}
					</form>
					<div class="helper">{visibilityHint}</div>
				</div>
			</Card>
		{/if}

		<Card>
			<div class="section">
				<div class="section-title">About</div>
				{#if data.profile.bio}
					<p class="bio">{data.profile.bio}</p>
				{:else}
					<p class="empty">No bio yet.</p>
				{/if}
			</div>
		</Card>

		<Card>
			<div class="section">
				<div class="section-title">Specialties</div>
				{#if data.profile.tags.length > 0}
					<div class="tag-row">
						{#each data.profile.tags as tag, i (tag)}
							<Tag color={TAG_COLORS[i % TAG_COLORS.length]}>{tag}</Tag>
						{/each}
					</div>
				{:else}
					<p class="empty">No specialties yet.</p>
				{/if}
			</div>
		</Card>

		<Card>
			<div class="section">
				<div class="section-title">Posts</div>
				<p class="empty">No posts yet.</p>
			</div>
		</Card>
	</main>
</div>

<style>
	.page {
		min-height: 100vh;
		background: var(--surface-canvas);
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20px clamp(16px, 4vw, 32px);
	}

	.content {
		max-width: 760px;
		margin: 0 auto;
		padding: 0 16px 48px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.hero {
		display: flex;
		flex-direction: column;
		margin: -24px;
	}

	.cover {
		height: 140px;
		background: var(--gradient-banner);
		border-radius: var(--radius-xl) var(--radius-xl) 0 0;
	}

	.identity {
		display: flex;
		align-items: flex-end;
		gap: 16px;
		flex-wrap: wrap;
		padding: 0 24px 24px;
		margin-top: -48px;
	}

	.avatar-ring {
		border-radius: var(--radius-pill);
		border: 4px solid var(--surface-card);
		background: var(--surface-card);
	}

	.identity-text {
		flex: 1;
		min-width: 180px;
		padding-bottom: 4px;
	}

	.name {
		margin: 0;
		font-family: var(--font-display);
		font-weight: 600;
		font-size: clamp(22px, 5vw, 30px);
		color: var(--text-primary);
	}

	.meta {
		font-size: 14px;
		color: var(--text-muted);
		margin-top: 2px;
	}

	.owner-actions {
		padding-bottom: 6px;
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.section-title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 18px;
		color: var(--text-primary);
	}

	.bio {
		margin: 0;
		font-size: 15px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
		white-space: pre-line;
	}

	.tag-row {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.empty {
		margin: 0;
		font-size: 14px;
		color: var(--text-muted);
	}

	.helper {
		font-size: 13px;
		color: var(--text-muted);
	}

	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 4px;
		background: var(--surface-sunken);
		border-radius: var(--radius-pill);
		align-self: flex-start;
	}

	.segmented button {
		border: none;
		background: transparent;
		padding: 8px 14px;
		border-radius: var(--radius-pill);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
		transition: background var(--duration-fast) var(--ease-standard);
	}

	.segmented button.active {
		background: var(--surface-card);
		color: var(--text-primary);
		box-shadow: var(--shadow-xs);
	}

	.segmented button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}
</style>
