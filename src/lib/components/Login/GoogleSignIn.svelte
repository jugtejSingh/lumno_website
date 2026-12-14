<script lang="ts">
	import Button from '$lib/components/utils/Button.svelte';
	import { enhance } from '$lib/enhance';

	let {
		from
	}: {
		// Which tab of the practitioner page this button is on. It tells the Google callback
		// whether the person came to log in or to register (see signInGoogleAction). The client
		// page leaves it out.
		from?: 'login' | 'register';
	} = $props();
</script>

<!-- the page's signInGoogle action fixes the role server-side -->
<form class="google-form" method="POST" action="?/signInGoogle" use:enhance>
	{#if from}
		<input type="hidden" name="from" value={from} />
	{/if}
	<Button type="submit" variant="secondary">Continue with Google</Button>
</form>

<style>
	.google-form {
		margin-top: 16px;
	}

	.google-form :global(.btn) {
		width: 100%;
	}
</style>
