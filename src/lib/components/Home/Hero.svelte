<script lang="ts">
	import Button from '../utils/Button.svelte';
	import HeroCollapse from './HeroCollapse.svelte';
	import InvitedClientHint from './InvitedClientHint.svelte';

	const facts = [
		'Free for up to 10 clients',
		'0% commission on payments',
		'Set up in about two minutes'
	];
</script>

<section class="hero">
	<div class="hero-copy">
		<div class="eyebrow">For solo practitioners</div>
		<h1 class="display">
			Why use five apps<br />
			<span class="italic-accent">when you can use <span class="brand-word">Lumno</span>?</span>
		</h1>
		<p class="lede">
			Lumno handles the reminders, payments and notes, so the day ends when your last client leaves.
		</p>
		<div class="hero-actions">
			<Button href="/login?tab=register" variant="primary" size="lg">Start free</Button>
			<Button href="/pricing" variant="secondary" size="lg">See pricing</Button>
		</div>
		<InvitedClientHint />
		<ul class="facts">
			{#each facts as fact (fact)}
				<li>{fact}</li>
			{/each}
		</ul>
	</div>

	<div class="hero-side">
		<HeroCollapse />
	</div>
</section>

<style>
	/* gradient "welcome" banner with two soft blurred glows behind the copy */
	.hero {
		position: relative;
		overflow: hidden;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: clamp(32px, 4vw, 48px);
		margin: clamp(12px, 2vw, 24px) clamp(8px, 2vw, 24px) 16px;
		border-radius: var(--radius-2xl);
		background: var(--gradient-banner);
		box-shadow: var(--shadow-sm);
		/* side padding matches Nav (same 1200px cap) so the hero lines up with the logo and last button */
		padding: clamp(40px, 6vw, 72px) max(clamp(16px, 4vw, 40px), calc((100% - 1200px) / 2));
	}

	.hero::before,
	.hero::after {
		content: '';
		position: absolute;
		border-radius: var(--radius-pill);
		pointer-events: none;
	}

	.hero::before {
		right: -48px;
		top: -48px;
		width: 280px;
		height: 280px;
		background: rgb(255 220 92 / 0.35);
		filter: blur(48px);
	}

	.hero::after {
		left: 40%;
		bottom: -64px;
		width: 220px;
		height: 220px;
		background: rgb(255 184 203 / 0.3);
		filter: blur(36px);
	}

	.hero-copy,
	.hero-side {
		position: relative;
		z-index: 1;
	}

	.hero-copy,
	.hero-side {
		width: 100%;
		max-width: 560px;
	}

	.hero-copy {
		justify-self: start;
	}

	.hero-side {
		justify-self: end;
	}

	@media (max-width: 900px) {
		.hero {
			grid-template-columns: minmax(0, 1fr);
		}

		.hero-copy,
		.hero-side {
			justify-self: center;
		}

		.hero-copy {
			text-align: center;
		}

		.hero-copy .hero-actions,
		.hero-copy .facts {
			justify-content: center;
		}
	}

	.eyebrow {
		display: inline-flex;
		padding: 4px 16px;
		border-radius: var(--radius-pill);
		background: var(--surface-card);
		box-shadow: var(--shadow-sm);
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--berry-600);
		margin-bottom: 16px;
	}

	.display {
		font-family: var(--font-display);
		color: var(--text-primary);
		margin: 0;
		font-weight: 700;
		font-size: clamp(34px, 4vw, 52px);
		line-height: var(--lh-tight);
		letter-spacing: -0.02em;
		text-wrap: balance;
	}

	/* Bricolage has no true italic, so the accent line is carried by colour alone */
	.italic-accent {
		font-weight: 700;
		color: var(--text-accent, var(--plum-600));
	}

	.brand-word {
		color: var(--brand-word, inherit);
	}

	.lede {
		font-size: clamp(17px, 2vw, 20px);
		color: var(--text-secondary);
		line-height: var(--lh-relaxed);
		margin: 28px 0 0;
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-top: 24px;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		list-style: none;
		padding: 0;
		margin: 18px 0 0;
		font-size: 14px;
		color: var(--text-secondary);
	}

	.facts li {
		padding: 4px 14px;
		border-radius: var(--radius-pill);
		background: rgb(255 255 255 / 0.7);
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.02em;
	}

</style>
