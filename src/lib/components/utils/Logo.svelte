<script lang="ts">
	import { STAR_VIEWBOX, STAR_PATH, SPARKLE_PATH } from '$lib/brand/star.js';

	let { size = 26, inverse = false }: { size?: number; inverse?: boolean } = $props();
</script>

<a href="/" class="logo" class:inverse style="font-size: {size}px">
	<span class="badge">
		<svg class="mark" viewBox={STAR_VIEWBOX} aria-hidden="true">
			<path class="star" d={STAR_PATH} />
			<path class="sparkle" d={SPARKLE_PATH} />
		</svg>
	</span>
	Lumno
</a>

<style>
	.logo {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		font-family: var(--font-display);
		font-weight: 700;
		letter-spacing: var(--ls-tight);
		color: var(--text-primary);
		text-decoration: none;
	}

	.logo.inverse {
		color: var(--text-inverse);
	}

	.badge {
		width: 1.5em;
		height: 1.5em;
		flex-shrink: 0;
		border-radius: var(--radius-pill);
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.mark {
		width: 1.3em;
		height: 1.3em;
	}

	.star {
		fill: var(--brand-amber);
	}

	.sparkle {
		fill: var(--brand-amber);
	}
</style>
