<script lang="ts">
	import Input from '$lib/components/utils/Input.svelte';
	import Textarea from '$lib/components/utils/Textarea.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import LoginLayout from '$lib/components/Login/LoginLayout.svelte';
	import Banner from '$lib/components/Login/Banner.svelte';
	import GoogleSignIn from '$lib/components/Login/GoogleSignIn.svelte';
	import LoginForm from '$lib/components/Login/LoginForm.svelte';
	import WhoAreYou from '$lib/components/Login/WhoAreYou.svelte';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, replaceState } from '$app/navigation';
	import { enhance } from '$lib/enhance';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	function initialMode(): 'login' | 'register' {
		if (page.url.searchParams.get('tab') === 'register') {
			return 'register';
		}
		return 'login';
	}

	let mode = $state<'login' | 'register'>(initialMode());

	// All forms share one `form`, so remember which tab the error belongs to.
	let errorTab = $state<'login' | 'register'>(initialMode());

	$effect(() => {
		form;
		errorTab = untrack(() => mode);
	});

	const loginErrorMessage = $derived(errorTab === 'login' ? form?.message : undefined);
	const registerErrorMessage = $derived(errorTab === 'register' ? form?.message : undefined);

	// Register asks "Who are you?" before showing the Google button or the sign-up form, so
	// clients who land here by mistake don't create a practice. 'unanswered' shows the two
	// cards. The pricing page links with ?as=practitioner: buying a plan already answers it.
	type RegisterChoice = 'unanswered' | 'practitioner' | 'invited';

	function initialRegisterChoice(): RegisterChoice {
		if (page.url.searchParams.get('as') === 'practitioner') {
			return 'practitioner';
		}
		return 'unanswered';
	}

	let registerChoice = $state<RegisterChoice>(initialRegisterChoice());

	function backToRegisterChoices() {
		registerChoice = 'unanswered';
	}

	const headTitle = $derived.by(() => {
		if (mode === 'login') {
			return 'Welcome back';
		}
		if (registerChoice === 'unanswered') {
			return 'Who are you?';
		}
		if (registerChoice === 'invited') {
			return "You've been invited";
		}
		return 'Create your account';
	});
	const headSubtitle = $derived.by(() => {
		if (mode === 'login') {
			return 'Log in to your practice';
		}
		if (registerChoice === 'unanswered') {
			return 'So we can take you to the right place';
		}
		if (registerChoice === 'invited') {
			return 'Your practitioner has already set up your account';
		}
		return 'Set up your practice in about two minutes';
	});

	let checkEmail = $state(false);
	let therapistReady = $state(false);
	let emailFailed = $state(false);
	let passwordReset = $state(false);
	const accountRemoved = $derived(page.url.searchParams.get('error') === 'account_removed');

	const bannerFlagNames = ['checkEmail', 'therapistReady', 'emailFailed', 'passwordReset'];

	// Show the banner once, then strip the flags from the URL so a refresh doesn't re-show it.
	function readAndClearBannerFlags() {
		const params = page.url.searchParams;
		checkEmail = params.get('checkEmail') === '1';
		therapistReady = params.get('therapistReady') === '1';
		emailFailed = params.get('emailFailed') === '1';
		passwordReset = params.get('passwordReset') === '1';

		let anyFlagPresent = false;
		for (const flagName of bannerFlagNames) {
			if (params.has(flagName)) {
				anyFlagPresent = true;
			}
		}
		if (!anyFlagPresent) {
			return;
		}

		const cleanUrl = new URL(page.url);
		for (const flagName of bannerFlagNames) {
			cleanUrl.searchParams.delete(flagName);
		}
		replaceState(cleanUrl, page.state);
	}

	// afterNavigate (not onMount): the sign-up action redirects /login to /login?checkEmail=1 on the same mounted page.
	afterNavigate(readAndClearBannerFlags);
</script>

<svelte:head>
	<title>Practitioner log in — Lumno</title>
</svelte:head>

<LoginLayout title={headTitle} subtitle={headSubtitle} wide={mode === 'register'}>
	{#snippet banners()}
		{#if checkEmail && emailFailed}
			<Banner bad>
				Your account was created, but we couldn't send the verification email. Log in below to
				request a new one.
			</Banner>
		{:else if checkEmail}
			<Banner>Check your email to verify your account before logging in.</Banner>
		{/if}
		{#if data.oauthError}
			<Banner bad>{data.oauthError}</Banner>
		{/if}
		{#if accountRemoved}
			<Banner bad>
				Your account is no longer linked to a profile — please log in again or contact your
				practitioner.
			</Banner>
		{/if}
		{#if therapistReady}
			<Banner>Your practitioner profile is ready. Log in to get started.</Banner>
		{/if}
		{#if passwordReset}
			<Banner>Password updated. Log in with your new password.</Banner>
		{/if}
	{/snippet}

	<div class="mode-tabs">
		<button type="button" class="tab" class:active={mode === 'login'} onclick={() => (mode = 'login')}
			>Log in</button
		>
		<button
			type="button"
			class="tab"
			class:active={mode === 'register'}
			onclick={() => (mode = 'register')}>Register</button
		>
	</div>

	{#if mode === 'login'}
		<GoogleSignIn from="login" />
		<LoginForm message={loginErrorMessage} emailPlaceholder="you@practice.com">
			{#snippet footer()}
				Don't have an account?
				<button type="button" class="link-btn" onclick={() => (mode = 'register')}>Register</button>
				<div class="other-role">Client? <a href="/login/client">Log in here</a></div>
			{/snippet}
		</LoginForm>
	{:else if registerChoice === 'unanswered'}
		<WhoAreYou onpick={(choice) => (registerChoice = choice)} />
		<div class="switch-line">
			Already have an account?
			<button type="button" class="link-btn" onclick={() => (mode = 'login')}>Log in</button>
		</div>
	{:else if registerChoice === 'invited'}
		<div class="invited-note">
			Open the invite email from your practitioner and tap the button in it. You don't need to
			sign up here.
		</div>
		<div class="switch-line">
			<div>Already joined? <a href="/login/client">Client log in</a></div>
			<div class="other-role">
				<button type="button" class="link-btn" onclick={backToRegisterChoices}>Back</button>
			</div>
		</div>
	{:else}
		<GoogleSignIn from="register" />
		<form class="form-block" method="POST" action="?/signUpEmail" use:enhance>
			<div class="form-fields">
				<div class="field-row">
					<Input label="Full name" name="name" placeholder="Dana Reyes" />
					<Input label="Email" name="email" placeholder="you@practice.com" type="email" />
				</div>
				<div class="field-row">
					<Input label="Password" name="password" placeholder="••••••••" type="password" />
					<Input label="Date of birth (optional)" name="dateOfBirth" type="date" />
				</div>
				<Textarea
					label="Bio (optional)"
					name="bio"
					placeholder="A few sentences for your booking page"
				/>
				<Input
					label="Specialties (optional, comma-separated)"
					name="tags"
					info="Shown on your community card so other practitioners know who to send your way. Add the services you offer (e.g. consultations, coaching, workshops), specialist areas (e.g. beginners, teams), the problems you help with and practical details (e.g. online, sliding scale). You can change these later in Settings."
					placeholder="e.g. CBT, Criminal"
				/>
				{#if registerErrorMessage}
					<div class="form-error">{registerErrorMessage}</div>
				{/if}
				<Button type="submit" variant="primary">Create account</Button>
			</div>
			<div class="switch-line">
				Already have an account?
				<button type="button" class="link-btn" onclick={() => (mode = 'login')}>Log in</button>
				<div class="other-role">
					<button type="button" class="link-btn" onclick={backToRegisterChoices}>Back</button>
				</div>
			</div>
		</form>
	{/if}
</LoginLayout>

<style>
	.mode-tabs {
		display: flex;
		gap: 16px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.tab {
		border: none;
		background: transparent;
		padding: 8px 0;
		font-size: 14px;
		font-weight: 700;
		color: var(--text-muted);
		cursor: pointer;
		font-family: var(--font-body);
		border-bottom: 1px solid transparent;
	}

	.tab.active {
		color: var(--text-primary);
		border-bottom-color: var(--coral-500);
	}

	.form-block {
		margin-top: 24px;
	}

	.form-fields {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.field-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		align-items: end;
		gap: 14px;
	}

	@media (max-width: 480px) {
		.field-row {
			grid-template-columns: 1fr;
		}
	}

	.form-error {
		font-size: 13px;
		color: var(--accent-danger, #c0392b);
	}

	.switch-line {
		margin-top: 20px;
		font-size: 13px;
		color: var(--text-secondary);
		text-align: center;
	}

	.link-btn {
		border: none;
		background: transparent;
		color: var(--text-link);
		font-weight: 700;
		cursor: pointer;
		font-size: 13px;
		font-family: var(--font-body);
		padding: 0;
	}

	.other-role {
		margin-top: 10px;
	}

	.invited-note {
		margin-top: 24px;
		font-size: 15px;
		line-height: 1.5;
		color: var(--text-primary);
	}

	.switch-line a {
		color: var(--text-link);
		font-weight: 700;
	}

	.other-role a {
		color: var(--text-link);
		font-weight: 700;
	}
</style>
