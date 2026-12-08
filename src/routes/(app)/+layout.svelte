<script lang="ts">
	import { page, navigating } from '$app/state';
	import { enhance } from '$lib/enhance';
	import Logo from '$lib/components/utils/Logo.svelte';
	import SidebarNavItem from '$lib/components/utils/SidebarNavItem.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import MobileNav from '$lib/components/utils/MobileNav.svelte';
	import FeedbackDialog from '$lib/components/utils/FeedbackDialog.svelte';
	import WelcomeDialog from '$lib/components/utils/WelcomeDialog.svelte';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { children, data }: { children: Snippet; data: LayoutData } = $props();

	let feedbackOpen = $state(false);

	const links = [
		{ href: '/dashboard', label: 'Dashboard' },
		{ href: '/calendar', label: 'Calendar' },
		{ href: '/clients', label: 'Clients' },
		{ href: '/intake', label: 'Intake' },
		{ href: '/payments', label: 'Payments' },
		{ href: '/notes', label: 'Notes' },
		{ href: '/community', label: 'Community' }
	];

	// sits with the other account actions at the bottom, not among the destinations
	const accountLinks = [
		{ href: '/guide', label: 'Guide' },
		{ href: '/settings', label: 'Settings' }
	];
</script>

<div class="app-shell">
	<aside class="sidebar">
		<div class="sidebar-logo"><Logo /></div>
		{#each links as link (link.href)}
			<a
				href={link.href}
				class="sidebar-link"
				class:pending={navigating.to?.url.pathname === link.href}
				aria-busy={navigating.to?.url.pathname === link.href}
			>
				<SidebarNavItem label={link.label} active={page.url.pathname === link.href} />
			</a>
		{/each}
		<div class="sidebar-spacer"></div>
		<div class="sidebar-actions">
			{#each accountLinks as link (link.href)}
				<a
					href={link.href}
					class="sidebar-link"
					class:pending={navigating.to?.url.pathname === link.href}
					aria-busy={navigating.to?.url.pathname === link.href}
				>
					<SidebarNavItem label={link.label} active={page.url.pathname === link.href} />
				</a>
			{/each}
			<button type="button" class="sidebar-link-btn" onclick={() => (feedbackOpen = true)}>
				<SidebarNavItem label="Feedback" tone="quiet" />
			</button>
			<form method="POST" action="/logout" class="sidebar-link" use:enhance>
				<button type="submit" class="sidebar-link-btn">
					<SidebarNavItem label="Log out" tone="danger" />
				</button>
			</form>
		</div>
	</aside>
	<div class="app-main">
		<header class="app-header">
			<div class="app-header-title">
				{[...links, ...accountLinks].find((l) => l.href === page.url.pathname)?.label ?? ''}
			</div>
			<div class="app-header-right">
				<a href="/t/{data.therapist.slug}" class="profile-link" aria-label="Your profile">
					<Avatar name={data.user.name} />
				</a>
				<MobileNav>
					{#each links as link (link.href)}
						<a href={link.href}>{link.label}</a>
					{/each}
					{#each accountLinks as link (link.href)}
						<a href={link.href}>{link.label}</a>
					{/each}
					<button type="button" data-kind="quiet" onclick={() => (feedbackOpen = true)}>
						Feedback
					</button>
					<form method="POST" action="/logout" use:enhance>
						<button type="submit" data-kind="danger">Log out</button>
					</form>
				</MobileNav>
			</div>
		</header>
		<div class="app-content" class:loading={navigating.to !== null}>
			{@render children()}
		</div>
	</div>
</div>

<FeedbackDialog open={feedbackOpen} onclose={() => (feedbackOpen = false)} />
<WelcomeDialog open={data.therapist.welcomeSeenAt === null} />

<style>
	.app-shell {
		display: flex;
		height: 100vh;
		background: var(--surface-app);
	}

	.sidebar {
		width: 220px;
		flex-shrink: 0;
		background: var(--surface-canvas);
		box-shadow: 4px 0 20px -2px rgb(54 40 40 / 0.05);
		/* spacing shrinks with window height so every link fits without a scrollbar;
		   full-size values kick in from ~800px tall */
		padding: clamp(8px, 2vh, 16px) 16px;
		display: flex;
		flex-direction: column;
		gap: clamp(0px, 0.5vh, 4px);
	}

	.sidebar-logo {
		margin-bottom: clamp(6px, 2.2vh, 18px);
		padding-left: 4px;
	}

	/* below 820px the sidebar is hidden and the burger menu (in the header) takes over */
	@media (max-width: 820px) {
		.app-shell {
			flex-direction: column;
			height: auto;
			min-height: 100vh;
		}

		.sidebar {
			display: none;
		}

		/* .app-shell prefix so this beats the base .app-content rule further down;
		   otherwise .app-content stays a scroll container and sticky never pins */
		.app-shell .app-content {
			overflow-y: visible;
		}
	}

	.sidebar-link {
		text-decoration: none;
	}

	.sidebar-link.pending {
		opacity: 0.55;
		animation: pulse 0.9s ease-in-out infinite alternate;
	}

	@keyframes pulse {
		to {
			opacity: 1;
		}
	}

	.app-content.loading {
		opacity: 0.5;
		pointer-events: none;
		transition: opacity 0.15s;
	}

	.sidebar-link-btn {
		width: 100%;
		border: none;
		background: transparent;
		padding: 0;
		margin: 0;
		text-align: left;
		cursor: pointer;
		font-family: var(--font-body);
	}

	.sidebar-spacer {
		flex: 1;
	}

	/* separates the two actions from the destinations above them */
	.sidebar-actions {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin-top: clamp(4px, 1vh, 8px);
		padding-top: clamp(4px, 1vh, 8px);
		border-top: 1px solid var(--border-subtle);
	}

	.app-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.app-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px clamp(16px, 4vw, 24px);
		background-color: rgb(255 253 240 / 0.9);
		backdrop-filter: blur(16px);
		box-shadow: 0 4px 20px -2px rgb(54 40 40 / 0.05);
	}

	.app-header-title {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 22px;
		letter-spacing: -0.01em;
		color: var(--text-primary);
	}

	.profile-link {
		display: flex;
		border-radius: var(--radius-pill);
		transition: box-shadow var(--duration-fast) var(--ease-standard);
	}

	.profile-link:hover {
		box-shadow: var(--shadow-md);
	}

	.profile-link:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

		.app-header-right {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.app-content {
		flex: 1;
		padding: clamp(16px, 4vw, 24px);
		overflow-y: auto;
	}

	/* centres each page's max-width column; full-width pages are unaffected */
	.app-content > :global(*) {
		margin-inline: auto;
	}
</style>