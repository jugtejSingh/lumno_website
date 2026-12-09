<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { tick } from 'svelte';

	const MAX_LENGTH = 5000;

	let { name, onpost }: { name: string; onpost: (body: string) => void } = $props();

	let open = $state(false);
	let body = $state('');
	let textarea = $state<HTMLTextAreaElement | null>(null);

	const trimmedLength = $derived(body.trim().length);
	const tooLong = $derived(body.length > MAX_LENGTH);
	const canPost = $derived(trimmedLength > 0 && !tooLong);

	async function openComposer() {
		open = true;
		await tick();
		textarea?.focus();
	}

	function submit() {
		if (!canPost) return;
		onpost(body.trim());
		body = '';
		open = false;
	}
</script>

<Card>
	<div class="composer">
		<div class="row">
			<Avatar {name} size={44} />
			<button type="button" class="start" onclick={openComposer}>Start a post…</button>
		</div>
		<div class="quick-actions">
			<button type="button" onclick={openComposer}>
				<span aria-hidden="true">📷</span> Photo
			</button>
		</div>
	</div>
</Card>

<Dialog {open} title="Create a post" onclose={() => (open = false)}>
	<div class="dialog-body">
		<div class="who">
			<Avatar {name} size={40} />
			<div class="who-name">{name}</div>
		</div>
		<textarea
			bind:this={textarea}
			bind:value={body}
			rows="7"
			placeholder="What do you want to share with colleagues?"
			aria-label="Post text"></textarea>
		<div class="reminder">
			Never include anything that could identify a client: names, initials, places or unusual
			details.
		</div>
		<div class="footer">
			<button type="button" class="photo-btn" disabled title="Photos are coming soon">
				<span aria-hidden="true">📷</span> Photo
			</button>
			<span class="counter" class:over={tooLong}>{body.length} / {MAX_LENGTH}</span>
			<Button onclick={submit} disabled={!canPost}>Post</Button>
		</div>
	</div>
</Dialog>

<style>
	.composer {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.row {
		display: flex;
		gap: 12px;
		align-items: center;
	}

	.start {
		flex: 1;
		text-align: left;
		padding: 12px 18px;
		border-radius: var(--radius-pill);
		border: 1px solid var(--border-strong);
		background: var(--surface-card);
		font-family: var(--font-body);
		font-size: 15px;
		font-weight: 600;
		color: var(--text-muted);
		cursor: pointer;
		transition: background var(--duration-fast) var(--ease-standard);
	}

	.start:hover {
		background: var(--surface-sunken);
	}

	.start:focus-visible,
	.quick-actions button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.quick-actions {
		display: flex;
		gap: 4px;
		padding-left: 56px;
	}

	.quick-actions button,
	.photo-btn {
		display: flex;
		align-items: center;
		gap: 6px;
		border: none;
		background: transparent;
		padding: 8px 12px;
		border-radius: var(--radius-md);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
	}

	.quick-actions button:hover {
		background: var(--surface-sunken);
	}

	.dialog-body {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.who {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.who-name {
		font-weight: 700;
		color: var(--text-primary);
	}

	textarea {
		width: 100%;
		box-sizing: border-box;
		resize: vertical;
		min-height: 140px;
		padding: 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		font-family: var(--font-body);
		font-size: 15px;
		line-height: var(--lh-relaxed);
		color: var(--text-primary);
		background: var(--surface-card);
	}

	textarea:focus {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.reminder {
		font-size: 12px;
		color: var(--text-muted);
		background: var(--warning-bg);
		border-radius: var(--radius-md);
		padding: 8px 10px;
	}

	.footer {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.photo-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.counter {
		margin-left: auto;
		font-size: 12px;
		color: var(--text-muted);
	}

	.counter.over {
		color: var(--danger);
		font-weight: 700;
	}
</style>
