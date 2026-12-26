<script lang="ts">
	import LoginLayout from '$lib/components/Login/LoginLayout.svelte';
	import Banner from '$lib/components/Login/Banner.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { enhance } from '$lib/enhance';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const fromValue = $derived(data.isClient ? 'client' : '');
	const requestNewLinkHref = $derived(
		'/login/forgot-password' + (data.isClient ? '?from=client' : '')
	);
</script>

<svelte:head>
	<title>Choose a new password — Lumno</title>
</svelte:head>

<LoginLayout
	title="Choose a new password"
	subtitle="Pick a password you haven't used here before"
	short
>
	{#if data.linkInvalid}
		<Banner bad>This link has expired or was already used.</Banner>
		<div class="switch-line">
			<a href={requestNewLinkHref}>Request a new link</a>
		</div>
	{:else}
		<form class="form-block" method="POST" action="?/resetPassword" use:enhance>
			<input type="hidden" name="token" value={data.token} />
			<input type="hidden" name="from" value={fromValue} />
			<div class="form-fields">
				<Input label="New password" name="password" placeholder="••••••••" type="password" />
				<Input
					label="Confirm password"
					name="confirmPassword"
					placeholder="••••••••"
					type="password"
				/>
				{#if form?.message}
					<div class="form-error">{form.message}</div>
				{/if}
				<Button type="submit" variant="primary">Set password</Button>
			</div>
		</form>
	{/if}
</LoginLayout>

<style>
	.form-block {
		margin-top: 24px;
	}

	.form-fields {
		display: flex;
		flex-direction: column;
		gap: 14px;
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

	.switch-line a {
		color: var(--text-link);
		font-weight: 700;
	}
</style>
