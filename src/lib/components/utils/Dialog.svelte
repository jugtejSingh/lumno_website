<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		open,
		title,
		onclose,
		// any CSS width; the default suits a normal form
		width = 'clamp(300px, 42vw, 560px)',
		// no body padding, for content that lays out its own edges
		flush = false,
		children
	}: {
		open: boolean;
		title?: string;
		onclose: () => void;
		width?: string;
		flush?: boolean;
		children: Snippet;
	} = $props();

	const titleId = $props.id();

	let dialogElement = $state<HTMLDialogElement>();

	$effect(() => {
		if (!dialogElement) return;
		const element = dialogElement;

		if (open && !element.open) element.showModal();
		// closing the element in place is what makes the browser hand focus back to the opener
		if (!open && element.open) element.close();
	});

	$effect(() => {
		const element = dialogElement;
		// best effort for the parent removing the whole Dialog while it is open
		return () => {
			if (element?.open) element.close();
		};
	});

	function handleCancel(event: Event) {
		// the parent owns `open`, so stop the browser closing it behind its back
		event.preventDefault();
		onclose();
	}

	function handleClick(event: MouseEvent) {
		// the backdrop belongs to the dialog element; the content fills the box, so inside clicks never hit it
		if (event.target === event.currentTarget) onclose();
	}
</script>

<dialog
	bind:this={dialogElement}
	class="dialog"
	aria-labelledby={title ? titleId : undefined}
	style="--dialog-width: {width}"
	oncancel={handleCancel}
	onclick={handleClick}
>
	{#if open}
		<!-- one frame fills the box, so a click inside (or a drag between header and body) never targets the dialog itself -->
		<div class="dialog-frame" class:flush>
			<div class="dialog-header">
				<div class="dialog-title" id={titleId}>{title}</div>
				<button type="button" class="dialog-close" onclick={onclose} aria-label="Close"
					>&times;</button
				>
			</div>
			<div class="dialog-body" class:flush>
				{@render children()}
			</div>
		</div>
	{/if}
</dialog>

<style>
	.dialog {
		background: var(--surface-card);
		color: inherit;
		border: 1px solid var(--outline);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-lg);
		padding: 0;
		max-height: 90vh;
		/* dvh so the browser's own chrome on a phone can't push the dialog off-screen */
		max-height: 90dvh;
		/* width comes from the prop; 16px each side is the gutter */
		width: var(--dialog-width);
		max-width: calc(100% - 32px);
		overflow: hidden;
	}

	/* [open] so the flex display never overrides the closed dialog's display: none */
	.dialog[open] {
		display: flex;
		flex-direction: column;
	}

	/* the frame scrolls, so a scrollbar click targets it and not the dialog (which would read as a backdrop click) */
	.dialog-frame {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}

	.dialog::backdrop {
		background: rgb(53 25 14 / 0.35);
	}

	/* flush: title bar on top, the body fills the rest and its content decides what scrolls */
	.dialog-frame.flush {
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	/* on a phone there's no room to be picky: every dialog fills the gutter */
	@media (max-width: 520px) {
		.dialog {
			width: 100%;
		}

		.dialog-body {
			padding: 16px;
		}
	}

	/* plain header row: title on the left, close on the right */
	.dialog-header {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 14px 12px 14px 20px;
		background-color: var(--surface-card);
		border-bottom: 1px solid var(--outline);
	}

	.dialog-title {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 20px;
		color: var(--text-primary);
	}

	.dialog-close {
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: transparent;
		font-size: 20px;
		font-weight: 500;
		line-height: 1;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 0;
	}

	.dialog-close:hover {
		background: var(--surface-app);
		color: var(--text-primary);
	}

	.dialog-body.flush {
		padding: 0;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}

	/* the only padding any dialog gets */
	.dialog-body {
		padding: 20px;
		/* a long email or URL wraps instead of scrolling the dialog sideways */
		overflow-wrap: anywhere;
	}
</style>
