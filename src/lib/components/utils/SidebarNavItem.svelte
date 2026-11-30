<script lang="ts">
	type Tone = 'nav' | 'quiet' | 'danger';

	let {
		label,
		active = false,
		tone = 'nav'
	}: { label: string; active?: boolean; tone?: Tone } = $props();
</script>

<div class="nav-item tone-{tone}" class:active>
	{label}
</div>

<style>
	.nav-item {
		/* tightens on short windows so the sidebar never needs to scroll */
		padding: clamp(4px, 1vh, 8px) 12px;
		border: 1px solid transparent;
		border-radius: var(--radius-pill);
		font-size: 14px;
		font-weight: 700;
		letter-spacing: 0.01em;
		color: var(--text-secondary);
		transition: background-color var(--duration-fast) ease-out;
	}

	.nav-item:hover {
		background: var(--beige-300);
		color: var(--text-primary);
	}

	.nav-item.active {
		background: var(--coral-400);
		color: var(--text-on-accent);
		box-shadow: var(--shadow-glow-primary);
	}

	/* actions, not destinations: lighter, never "active", no coral hover */
	.tone-quiet {
		font-size: 13px;
		font-weight: 500;
		color: var(--text-muted);
	}

	.tone-quiet:hover {
		background: var(--beige-300);
		color: var(--text-primary);
	}

	.tone-danger {
		font-size: 13px;
		color: var(--danger);
	}

	.tone-danger:hover {
		background: var(--danger-bg);
		border-color: var(--danger);
		color: var(--danger);
	}
</style>
