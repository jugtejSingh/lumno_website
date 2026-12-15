<script lang="ts">
	import LoginLayout from '$lib/components/Login/LoginLayout.svelte';
	import WhoAreYou from '$lib/components/Login/WhoAreYou.svelte';
	import { enhance } from '$lib/enhance';
</script>

<svelte:head>
	<title>Who are you? — Lumno</title>
</svelte:head>

<!-- Shown after a first Google sign-in, before anything is created. Each card posts its own
     action (?/practitioner or ?/invited) in +page.server.ts. -->
<LoginLayout
	title="Welcome to Lumno"
	subtitle="Who are you? So we can take you to the right place"
	wide
>
	<form method="POST" use:enhance>
		<WhoAreYou submitToActions />
	</form>
</LoginLayout>
