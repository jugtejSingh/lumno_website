<script lang="ts">
	// Square with the group's first letter, until groups have images. Colour is picked from the
	// id so a group keeps the same colour everywhere.
	let { name, id, size = 40 }: { name: string; id: number; size?: number } = $props();

	const COLORS = [
		['var(--plum-300)', 'var(--plum-700)'],
		['var(--coral-300)', 'var(--coral-700)'],
		['var(--sage-300)', 'var(--sage-600)'],
		['var(--citrus-300)', 'var(--citrus-600)'],
		['var(--berry-300)', 'var(--berry-700)']
	];
	const color = $derived(COLORS[id % COLORS.length]);
</script>

<div
	class="icon"
	style="width: {size}px; height: {size}px; font-size: {size *
		0.42}px; background: {color[0]}; color: {color[1]}"
	aria-hidden="true"
>
	{name.trim().charAt(0).toUpperCase()}
</div>

<style>
	.icon {
		flex-shrink: 0;
		border-radius: var(--radius-md);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 800;
		font-family: var(--font-display);
	}
</style>
