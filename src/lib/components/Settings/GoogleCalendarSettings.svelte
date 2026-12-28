<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Button from '$lib/components/utils/Button.svelte';
</script>

<Card>
	<div class="section">
		<div class="section-title">Google Calendar</div>
		<div class="helper">Connect to add a Meet link to online sessions automatically.</div>
		<form method="POST" action="?/connectGoogleCalendar">
			<Button type="submit" variant="secondary" size="sm">Connect Google Calendar</Button>
		</form>
	</div>
</Card>

<style>
	.section {
		display: flex;
		flex-direction: column;
		gap: 12px;
		align-items: flex-start;
	}

	.section-title {
		font-family: var(--font-display);
		font-size: 18px;
		font-weight: 600;
		color: var(--text-primary);
	}

	.helper {
		font-size: 13px;
		color: var(--text-muted);
	}
</style>
