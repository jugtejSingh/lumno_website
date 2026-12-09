<script lang="ts">
	import GuideSection from './GuideSection.svelte';

	let { id, number }: { id: string; number: number } = $props();
</script>

<GuideSection
	{id}
	{number}
	title="Community"
	intro="A directory of other practitioners on the app, so that when someone needs a different fit you have a colleague to refer them to, and colleagues can find you too. It's in beta."
>
	<h3>Joining</h3>
	<p>
		The community is for members only. In
		<a href="/settings#community-profile">Settings → Community Profile</a>, add a short bio and at
		least one specialty, then turn on <strong>List Me in the Community</strong>. Once you're in,
		other members can see your card and you can open <a href="/community">Community</a>. Turning it
		off takes you out of the list and closes the Community tab to you.
	</p>

	<h3>Finding a colleague</h3>
	<p>
		In <a href="/community/directory">Community → Directory</a>, search by name or specialty and click a card to read the
		practitioner's full profile.
	</p>

	<h3>Your own card</h3>
	<p>
		Edit your card any time in <a href="/settings#community-profile">Settings → Community Profile</a>.
		You also choose whether your years of experience and session rate appear on it.
	</p>
	<p>
		Clients never see the Community page or your card. The session rate there is only shown to other
		practitioners and doesn't change what any client pays.
	</p>
</GuideSection>
