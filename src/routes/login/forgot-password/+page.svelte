<script lang="ts">
	import LoginLayout from '$lib/components/Login/LoginLayout.svelte';
	import Banner from '$lib/components/Login/Banner.svelte';
	import Input from '$lib/components/utils/Input.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { page } from '$app/state';
	import { enhance } from '$lib/enhance';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();

	const isClient = $derived(page.url.searchParams.get('from') === 'client');
	const loginHref = $derived(isClient ? '/login/client' : '/login');
</script>

<svelte:head>
	<title>Forgot password — Lumno</title>
</svelte:head>

<LoginLayout
	title="Forgot your password?"
	subtitle="We'll email you a link to choose a new one"
	short
>
	{#if form?.sent}
		<Banner>If an account exists for that email, we've sent a link. It expires in 1 hour.</Banner>
	{:else}
		<form class="form-block" method="POST" action="?/requestReset" use:enhance>
			<input type="hidden" name="from" value={isClient ? 'client' : ''} />
			<div class="form-fields">
				<Input label="Email" name="email" placeholder="you@example.com" type="email" />
				{#if form?.message}
					<div class="form-error">{form.message}</div>
				{/if}
				<Button type="submit" variant="primary">Send reset link</Button>
			</div>
		</form>
	{/if}

	<div class="switch-line">
		<a href={loginHref}>Back to log in</a>
	</div>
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
