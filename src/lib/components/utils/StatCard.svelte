<script lang="ts">
	type Accent = 'plum' | 'coral' | 'citrus' | 'sage' | 'berry';

	let {
		label,
		value,
		accent = 'plum',
		delta,
		onclick
	}: { label: string; value: string; accent?: Accent; delta?: string; onclick?: () => void } =
		$props();
</script>

<div
	class="stat-card stat-{accent}"
	class:stat-clickable={!!onclick}
	role={onclick ? 'button' : undefined}
	tabindex={onclick ? 0 : undefined}
	onclick={onclick}
	onkeydown={onclick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onclick()) : undefined}
>
	<div class="stat-head">
		<div class="stat-label">{label}</div>
		<span class="stat-dot" aria-hidden="true"></span>
	</div>
	<div class="stat-value">{value}</div>
	{#if delta}
		<div class="stat-delta">{delta}</div>
	{/if}
</div>

<style>
	/* pastel squircle: the accent picks the label ink and the dot fill */
	.stat-plum {
		--stat-ink: var(--plum-600);
		--stat-dot: var(--plum-300);
		--stat-bg: var(--beige-100);
	}

	.stat-coral,
	.stat-citrus {
		--stat-ink: var(--coral-700);
		--stat-dot: var(--coral-400);
		--stat-bg: var(--surface-card);
	}

	.stat-berry {
		--stat-ink: var(--berry-600);
		--stat-dot: var(--berry-300);
		--stat-bg: var(--beige-100);
	}

	.stat-sage {
		--stat-ink: var(--sage-600);
		--stat-dot: var(--sage-300);
		--stat-bg: var(--beige-100);
	}

	.stat-card {
		flex: 1;
		border-radius: var(--radius-xl);
		padding: 16px 18px;
		background: var(--stat-bg);
		box-shadow: var(--shadow-sm);
		transition: box-shadow var(--duration-base) ease-out;
	}

	.stat-card:hover {
		box-shadow: var(--shadow-md);
	}

	.stat-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding-bottom: 8px;
	}

	.stat-label {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--stat-ink);
	}

	.stat-dot {
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border-radius: var(--radius-pill);
		background: var(--stat-dot);
	}

	.stat-value {
		font-family: var(--font-display);
		font-size: 32px;
		line-height: 40px;
		font-weight: 700;
		letter-spacing: -0.015em;
		font-variant-numeric: tabular-nums;
		color: var(--text-primary);
	}

	.stat-delta {
		font-size: 12px;
		color: var(--text-muted);
	}

	.stat-clickable {
		cursor: pointer;
	}
</style>