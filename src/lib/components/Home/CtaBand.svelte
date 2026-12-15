<script lang="ts">
	import Button from '../utils/Button.svelte';
	import InvitedClientHint from './InvitedClientHint.svelte';
</script>

<section class="cta-band">
	<div class="cta-text">Five apps out. One calm practice in.</div>
	<div class="cta-button">
		<Button href="/login?tab=register" variant="pop" size="lg">Get started</Button>
		<InvitedClientHint />
	</div>
</section>

<style>
	.cta-band {
		position: relative;
		overflow: hidden;
		margin: 16px clamp(8px, 2vw, 24px);
		border-radius: var(--radius-2xl);
		background: var(--gradient-banner);
		box-shadow: var(--shadow-sm);
		color: var(--text-primary);
		padding: clamp(44px, 8vw, 64px) clamp(16px, 5vw, 48px);
		text-align: center;
	}

	.cta-text {
		font-family: var(--font-display);
		font-weight: 700;
		letter-spacing: -0.015em;
		font-size: clamp(24px, 5vw, 32px);
	}

	.cta-button {
		margin-top: 24px;
	}
</style>
