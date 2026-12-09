<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Badge from '$lib/components/utils/Badge.svelte';
	import Tag from '$lib/components/utils/Tag.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import DirectoryFilters from '$lib/components/Community/DirectoryFilters.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// search box draft: seeded from the initial URL query only; the effect below owns updates
	let query = $state(untrack(() => data.q));

	// debounced server-side search — resets to page 1 on every change
	let firstRun = true;
	$effect(() => {
		const q = query;
		if (firstRun) {
			firstRun = false;
			return;
		}
		const timer = setTimeout(() => {
			let href = '?';
			if (q.trim()) {
				href = `?q=${encodeURIComponent(q.trim())}`;
			}
			goto(href, { keepFocus: true, noScroll: true });
		}, 250);
		return () => clearTimeout(timer);
	});

	const totalPages = $derived(Math.max(1, Math.ceil(data.total / data.perPage)));

	// rows expanded with "Show more"; several can be open at once
	const expanded = new SvelteSet<string>();

	function toggleExpanded(id: string) {
		if (expanded.has(id)) {
			expanded.delete(id);
		} else {
			expanded.add(id);
		}
	}

	// FAKE: the directory doesn't load profile visibility yet. Roughly 2 in 3 people are treated
	// as having an openable (public / therapists-only) profile. Private ones get no link and no
	// label. Real version: the server returns profileSlug, null when the profile is private.
	function hasOpenProfile(id: string): boolean {
		let sum = 0;
		for (const ch of id) {
			sum += ch.charCodeAt(0);
		}
		return sum % 3 !== 0;
	}

	function openProfile(name: string) {
		toast(`Preview: ${name}'s profile link isn't wired up yet`);
	}

	function metaLine(format: string | null, location: string | null): string {
		const parts = [];
		if (format) {
			parts.push(format);
		}
		if (location) {
			parts.push(location);
		}
		return parts.join(' · ');
	}

	function pageHref(p: number): string {
		let href = `?page=${p}`;
		if (data.q.trim()) {
			href = `?q=${encodeURIComponent(data.q.trim())}&page=${p}`;
		}
		return href;
	}
</script>

<div class="directory">
	<div class="title-row">
		<div class="title">Directory</div>
		<Badge tone="warning">Beta</Badge>
		<span class="count">
			{data.total}
			{data.total === 1 ? 'colleague' : 'colleagues'}
		</span>
	</div>

	<Input placeholder="Search by name" bind:value={query} />

	<DirectoryFilters />

	{#if data.therapists.length > 0}
		<Card>
			<ul class="list">
				{#each data.therapists as t (t.id)}
					{@const isOpen = expanded.has(t.id)}
					{@const profileLink = hasOpenProfile(t.id)}
					<li class="row">
						<Avatar name={t.name} size={44} />
						<div class="row-main">
							<div class="row-top">
								{#if profileLink}
									<button type="button" class="name link" onclick={() => openProfile(t.name)}>
										{t.name}
									</button>
								{:else}
									<span class="name">{t.name}</span>
								{/if}
								{#if t.rate}
									<span class="rate">{t.rate} / session</span>
								{/if}
							</div>

							{#if isOpen}
								<dl class="details">
									{#if t.format}
										<dt>Format</dt>
										<dd>{t.format}</dd>
									{/if}
									{#if t.location}
										<dt>Location</dt>
										<dd>{t.location}</dd>
									{/if}
									{#if t.years !== null}
										<dt>Experience</dt>
										<dd>{t.years} {t.years === 1 ? 'year' : 'years'}</dd>
									{/if}
								</dl>
							{:else if metaLine(t.format, t.location) || t.years !== null}
								<div class="meta">
									{[metaLine(t.format, t.location), t.years !== null ? `${t.years} yrs` : '']
										.filter(Boolean)
										.join(' · ')}
								</div>
							{/if}

							{#if t.bio}
								<div class="bio" class:full={isOpen}>{t.bio}</div>
							{/if}

							{#if t.specialtyTags.length > 0}
								<div class="tag-row">
									{#each isOpen ? t.specialtyTags : t.specialtyTags.slice(0, 3) as s (s.label)}
										<Tag color={s.color}>{s.label}</Tag>
									{/each}
									{#if !isOpen && t.specialtyTags.length > 3}
										<span class="more">+{t.specialtyTags.length - 3}</span>
									{/if}
								</div>
							{/if}

							<div class="row-links">
								<button
									type="button"
									class="text-btn"
									aria-expanded={isOpen}
									onclick={() => toggleExpanded(t.id)}
								>
									{isOpen ? 'Show less' : 'Show more'}
								</button>
								{#if profileLink}
									<button
										type="button"
										class="text-btn mobile-only"
										onclick={() => openProfile(t.name)}
									>
										View profile
									</button>
								{/if}
							</div>
						</div>
						{#if profileLink}
							<div class="row-action">
								<Button variant="secondary" size="sm" onclick={() => openProfile(t.name)}>
									View profile
								</Button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	{:else}
		<div class="empty">
			{data.q ? 'No colleagues match that search.' : 'No other colleagues have joined yet.'}
		</div>
	{/if}

	{#if totalPages > 1}
		<div class="pager">
			{#if data.page > 1}
				<Button variant="secondary" size="sm" href={pageHref(data.page - 1)}>Previous</Button>
			{/if}
			<span class="pager-label">Page {data.page} of {totalPages}</span>
			{#if data.page < totalPages}
				<Button variant="secondary" size="sm" href={pageHref(data.page + 1)}>Next</Button>
			{/if}
		</div>
	{/if}

	<div class="footnote">
		Everyone listed here has joined the community. Edit your own card in Settings, or leave the
		community from there.
	</div>
</div>

<style>
	.directory {
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-width: 960px;
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 22px;
		color: var(--text-primary);
	}

	.count {
		margin-left: auto;
		font-size: 13px;
		color: var(--text-muted);
	}

	.list {
		list-style: none;
		margin: -8px 0;
		padding: 0;
	}

	.row {
		display: flex;
		gap: 14px;
		align-items: flex-start;
		padding: 14px 0;
		border-top: 1px solid var(--border-subtle);
	}

	.row:first-child {
		border-top: none;
	}

	.row-main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.row-top {
		display: flex;
		align-items: baseline;
		gap: 12px;
	}

	.name {
		border: none;
		background: transparent;
		padding: 0;
		font-family: var(--font-body);
		font-size: 15px;
		font-weight: 700;
		color: var(--text-primary);
		text-align: left;
	}

	.name.link {
		cursor: pointer;
	}

	.name.link:hover {
		text-decoration: underline;
	}

	.rate {
		margin-left: auto;
		font-size: 13px;
		font-weight: 700;
		color: var(--text-primary);
		white-space: nowrap;
	}

	.meta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.details {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 2px 12px;
		margin: 2px 0;
		font-size: 13px;
	}

	.details dt {
		color: var(--text-muted);
	}

	.details dd {
		margin: 0;
		color: var(--text-primary);
	}

	.bio {
		font-size: 13px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.bio.full {
		display: block;
		-webkit-line-clamp: unset;
		line-clamp: unset;
		white-space: pre-line;
	}

	.tag-row {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		align-items: center;
		margin-top: 2px;
	}

	.more {
		font-size: 12px;
		font-weight: 700;
		color: var(--text-muted);
	}

	.row-links {
		display: flex;
		gap: 14px;
		margin-top: 2px;
	}

	.text-btn {
		border: none;
		background: transparent;
		padding: 0;
		font-family: var(--font-body);
		font-size: 13px;
		font-weight: 700;
		color: var(--text-link);
		cursor: pointer;
	}

	.text-btn:hover {
		text-decoration: underline;
	}

	.text-btn:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.mobile-only {
		display: none;
	}

	.row-action {
		align-self: flex-start;
	}

	@media (max-width: 600px) {
		.row-action {
			display: none;
		}
		.mobile-only {
			display: inline;
		}
	}

	.empty {
		font-size: 14px;
		color: var(--text-muted);
		text-align: center;
		padding: 24px 0;
	}

	.pager {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
	}

	.pager-label {
		font-size: 13px;
		color: var(--text-muted);
	}

	.footnote {
		font-size: 12px;
		color: var(--text-muted);
	}
</style>
