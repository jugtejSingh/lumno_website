<script lang="ts">
	let { firstName, todayCount }: { firstName: string; todayCount: number } = $props();
</script>

<section class="banner">
	<div class="glow glow-primary" aria-hidden="true"></div>
	<div class="glow glow-secondary" aria-hidden="true"></div>

	<div class="banner-body">
		<div class="banner-text">
			<h1 class="banner-title">Good afternoon, {firstName}</h1>
			<p class="banner-sub">
				<strong>
					{#if todayCount === 1}
						You have 1 session today.
					{:else}
						You have {todayCount} sessions today.
					{/if}
				</strong>
			</p>
		</div>

		<div class="banner-actions">
			<a class="pill pill-yellow" href="/calendar">+ New session</a>
			<a class="pill pill-berry" href="/notes">Notes</a>
			<a class="pill pill-secondary" href="/clients">Clients</a>
		</div>
	</div>
</section>

<style>
	.banner {
		position: relative;
		overflow: hidden;
		border-radius: var(--radius-2xl);
		background: var(--gradient-banner);
		padding: 24px clamp(20px, 4vw, 32px);
		box-shadow: var(--shadow-sm);
	}

	.glow {
		position: absolute;
		border-radius: var(--radius-pill);
		pointer-events: none;
	}

	.glow-primary {
		right: -32px;
		top: -32px;
		width: 176px;
		height: 176px;
		background: rgb(133 139 115 / 0.3);
		filter: blur(40px);
	}

	.glow-secondary {
		right: 33%;
		bottom: -40px;
		width: 144px;
		height: 144px;
		background: rgb(198 164 156 / 0.35);
		filter: blur(24px);
	}

	.banner-body {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
	}

	.banner-text {
		max-width: 40rem;
	}

	.banner-title {
		margin: 0;
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(28px, 5vw, 44px);
		line-height: 1.18;
		letter-spacing: -0.02em;
		color: var(--text-primary);
	}

	.banner-sub {
		margin: 6px 0 0;
		font-size: 16px;
		line-height: 24px;
		color: var(--text-secondary);
	}

	.banner-sub strong {
		color: var(--text-primary);
		font-weight: 600;
	}

	.banner-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.pill {
		display: inline-flex;
		align-items: center;
		padding: 8px 16px;
		border-radius: var(--radius-pill);
		font-size: 14px;
		font-weight: 700;
		letter-spacing: 0.01em;
		text-decoration: none;
		box-shadow: var(--shadow-sm);
		transition:
			scale var(--duration-fast) ease-out,
			background-color var(--duration-fast) ease-out;
	}

	.pill:hover {
		text-decoration: none;
		scale: 1.02;
	}

	.pill:active {
		scale: 0.98;
	}

	.pill-yellow {
		background: var(--coral-400);
		color: var(--text-on-accent);
	}

	.pill-yellow:hover {
		color: var(--text-on-accent);
	}

	.pill-berry {
		background: var(--berry-300);
		color: var(--berry-700);
	}

	.pill-berry:hover {
		background: var(--berry-400);
		color: var(--berry-700);
	}

	.pill-secondary {
		background: var(--plum-300);
		color: var(--plum-700);
	}

	.pill-secondary:hover {
		background: var(--plum-400);
		color: var(--plum-700);
	}
</style>
