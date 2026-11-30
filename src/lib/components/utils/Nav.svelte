<script lang="ts">
	import Logo from './Logo.svelte';
	import Button from './Button.svelte';
	import MobileNav from './MobileNav.svelte';
</script>

<header class="nav">
	<Logo />
	<div class="nav-links">
		<nav class="nav-pills">
			<a href="/#features">Features</a>
			<a href="/pricing">Pricing</a>
			<a href="/login/client">Client login</a>
			<a href="/login">Practitioner login</a>
		</nav>
		<Button href="/login?tab=register" variant="primary" size="md">Get started for free</Button>
	</div>
	<MobileNav>
		<a href="/#features">Features</a>
		<a href="/pricing">Pricing</a>
		<a href="/login/client" data-kind="login-client">Client login</a>
		<a href="/login" data-kind="login-practitioner">Practitioner login</a>
		<a href="/login?tab=register" data-kind="cta">Get started for free</a>
	</MobileNav>
</header>

<style>
	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		/* content capped at 1200px; the border and background still run full width. Hero uses the same gutter */
		padding: 16px max(clamp(16px, 5vw, 48px), calc((100% - 1200px) / 2));
		position: sticky;
		top: 0;
		z-index: 50;
		background: rgb(255 253 240 / 0.9);
		backdrop-filter: blur(24px);
		box-shadow: 0 4px 20px -2px rgb(54 40 40 / 0.05);
	}

	.nav-links {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.nav-pills {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px;
		border-radius: var(--radius-pill);
		background: var(--beige-100);
	}

	.nav-pills > a {
		padding: 8px 16px;
		border-radius: var(--radius-pill);
		font-size: 14px;
		font-weight: 700;
		letter-spacing: 0.01em;
		text-decoration: none;
		color: var(--text-secondary);
		transition: background-color var(--duration-fast) ease-out;
	}

	.nav-pills > a:hover {
		background: var(--beige-300);
		color: var(--text-primary);
		text-decoration: none;
	}

	/* below 820px the burger (in MobileNav) takes over */
	@media (max-width: 820px) {
		.nav-links {
			display: none;
		}
	}
</style>
