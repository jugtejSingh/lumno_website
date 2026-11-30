<script lang="ts">
	import StatCard from '$lib/components/utils/StatCard.svelte';
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Badge from '$lib/components/utils/Badge.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import WelcomeBanner from '$lib/components/Dashboard/WelcomeBanner.svelte';

	// left-edge strip colours cycle pink → golden yellow → buttercup yellow down the list
	const stripColours = ['var(--plum-500)', 'var(--berry-500)', 'var(--coral-400)'];
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let showOverdueNotes = $state(false);
</script>

<div class="dashboard">
	<WelcomeBanner firstName={data.therapistName.split(' ')[0]} todayCount={data.todayCount} />

	<div class="stat-row">
		{#each data.stats as stat (stat.label)}
			<StatCard
				label={stat.label}
				value={stat.value}
				accent={stat.accent}
				delta={stat.delta}
				onclick={stat.label === 'Notes overdue' ? () => (showOverdueNotes = true) : undefined}
			/>
		{/each}
	</div>

	<div>
		<div class="section-title">Upcoming sessions</div>
		<div class="session-list">
			{#each data.upcoming as session, index (session.id)}
				<Card interactive>
					<span
						class="session-strip"
						style="background: {stripColours[index % stripColours.length]}"
						aria-hidden="true"
					></span>
					<div class="session-row">
						<a class="session-link" href={session.calendarHref}>
							<Avatar name={session.name} />
							<div class="session-info">
								<div class="session-name">{session.name}</div>
								<div class="session-time">{session.next}</div>
							</div>
							<Badge tone={session.tone}>{session.status}</Badge>
						</a>
						<div class="session-notes">
							<Button href={session.notesHref} size="sm" variant="secondary">Notes</Button>
						</div>
					</div>
				</Card>
			{/each}
		</div>
	</div>
</div>

<Dialog
	open={showOverdueNotes}
	title="Notes overdue this week"
	onclose={() => (showOverdueNotes = false)}
>
	{#if data.notesOverdueThisWeek.length === 0}
		<div class="overdue-empty">No overdue notes this week.</div>
	{:else}
		<div class="overdue-list">
			{#each data.notesOverdueThisWeek as session (session.id)}
				<div class="overdue-row">
					<span class="overdue-name">{session.name}</span>
					<span class="overdue-when">{session.when}</span>
				</div>
			{/each}
		</div>
	{/if}
</Dialog>

<style>
	.dashboard {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 1100px;
	}

	.stat-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
		gap: 14px;
	}

	/* phones: two across, and an odd last card spans the row instead of sitting alone */
	@media (max-width: 640px) {
		.stat-row {
			grid-template-columns: 1fr 1fr;
		}

		.stat-row > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}

		/* avatar | name + time, with the status badge tucked under the name */
		.session-row .session-link {
			display: grid;
			grid-template-columns: auto 1fr;
			align-items: center;
		}

		.session-row .session-link > :global(:last-child) {
			grid-column: 2;
			justify-self: start;
		}
	}

	.overdue-empty {
		color: var(--text-muted);
	}

	.overdue-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.overdue-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.overdue-name {
		font-weight: 700;
		color: var(--text-primary);
	}

	.overdue-when {
		font-size: 13px;
		color: var(--text-muted);
	}

	.section-title {
		font-family: var(--font-display);
		font-size: 24px;
		line-height: 32px;
		font-weight: 600;
		letter-spacing: -0.01em;
		margin-bottom: 14px;
		color: var(--text-primary);
	}

	.session-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.session-strip {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 8px;
		border-radius: var(--radius-xl) 0 0 var(--radius-xl);
	}

	.session-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px 12px;
	}

	.session-link {
		display: flex;
		align-items: center;
		flex: 1;
		flex-wrap: wrap;
		gap: 10px 12px;
		color: inherit;
		text-decoration: none;
	}

	/* ponytail: stretched link, the overlay fills the (position: relative) Card so the whole row clicks through */
	.session-link::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	/* lifts Notes above the overlay so it keeps its own click target */
	.session-notes {
		position: relative;
		z-index: 1;
	}

	.session-info {
		flex: 1;
		min-width: 120px;
	}

	.session-name {
		font-size: 18px;
		line-height: 26px;
		font-weight: 700;
		color: var(--text-primary);
	}

	.session-time {
		font-size: 13px;
		color: var(--text-muted);
	}
</style>