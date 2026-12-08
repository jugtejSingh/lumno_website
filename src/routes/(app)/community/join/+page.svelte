<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Badge from '$lib/components/utils/Badge.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import {
		COMMUNITY_GUIDELINES,
		COMMUNITY_PROFILE_FIELD_LABELS,
		type CommunityProfileField
	} from '$lib/community';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const FIELD_ORDER: CommunityProfileField[] = ['bio', 'tags'];
</script>

<div class="join">
	<div class="header">
		<div class="title-row">
			<div class="title">Community</div>
			<Badge tone="warning">Beta</Badge>
		</div>
		<div class="subtitle">
			A space for practitioners on Lumno to find colleagues, refer clients and support each other.
		</div>
	</div>

	<Card>
		<div class="section">
			<div class="section-title">How to join</div>
			<p class="helper">
				Fill in your community profile in Settings, then turn on
				<strong>List Me in the Community</strong>. Other members will see your card. Clients never
				do.
			</p>
			<ul class="checklist">
				{#each FIELD_ORDER as field (field)}
					{@const done = !data.missing.includes(field)}
					<li class:done>
						<span class="mark" aria-hidden="true">{done ? '✓' : '○'}</span>
						<span>{COMMUNITY_PROFILE_FIELD_LABELS[field]}</span>
						<span class="sr-only">{done ? '(done)' : '(missing)'}</span>
					</li>
				{/each}
			</ul>
			<div>
				<Button href="/settings#community-profile">Go to Settings</Button>
			</div>
		</div>
	</Card>

	<Card>
		<div class="section">
			<div class="section-title">Community guidelines</div>
			<p class="helper">By joining, you agree to follow these.</p>
			<ol class="guidelines">
				{#each COMMUNITY_GUIDELINES as g (g.title)}
					<li>
						<div class="g-title">{g.title}</div>
						<div class="g-body">{g.body}</div>
					</li>
				{/each}
			</ol>
		</div>
	</Card>
</div>

<style>
	.join {
		display: flex;
		flex-direction: column;
		gap: 20px;
		max-width: 720px;
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: clamp(24px, 5vw, 32px);
		color: var(--text-primary);
	}

	.subtitle {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 16px;
		color: var(--text-muted);
		margin-top: 2px;
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.section-title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 18px;
		color: var(--text-primary);
	}

	.helper {
		margin: 0;
		font-size: 13px;
		color: var(--text-muted);
		line-height: var(--lh-relaxed);
	}

	.checklist {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 14px;
		color: var(--text-secondary);
	}

	.checklist li {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.mark {
		width: 18px;
		text-align: center;
		color: var(--text-muted);
	}

	.checklist li.done {
		color: var(--text-primary);
	}

	.checklist li.done .mark {
		color: var(--success);
		font-weight: 700;
	}

	.guidelines {
		margin: 0;
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.g-title {
		font-weight: 700;
		color: var(--text-primary);
		font-size: 14px;
	}

	.g-body {
		font-size: 13px;
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
