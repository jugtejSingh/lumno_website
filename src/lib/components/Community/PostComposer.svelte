<script lang="ts">
	import Card from '$lib/components/utils/Card.svelte';
	import Avatar from '$lib/components/utils/Avatar.svelte';
	import Dialog from '$lib/components/utils/Dialog.svelte';
	import Button from '$lib/components/utils/Button.svelte';
	import { onDestroy, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import {
		COMMUNITY_IMAGE_TYPES,
		COMMUNITY_VIDEO_TYPES,
		MAX_MEDIA_BYTES_PER_FILE,
		MAX_MEDIA_BYTES_PER_POST,
		MAX_MEDIA_PER_POST,
		formatMegabytes,
		isWithinPostMediaSizeLimit,
		mediaKindForContentType,
		totalMediaBytes,
		type CommunityMediaKind
	} from '$lib/communityMedia';
	import { createCommunityPost, uploadMediaFile } from '$lib/communityMediaClient';

	const MAX_LENGTH = 5000;
	const ACCEPTED_FILE_TYPES = [...COMMUNITY_IMAGE_TYPES, ...COMMUNITY_VIDEO_TYPES].join(',');

	// A photo or video picked in the composer. Each one uploads to S3 as soon as it's picked,
	// so by the time Post is pressed only the keys need sending.
	type AttachedMedia = {
		id: number;
		file: File;
		kind: CommunityMediaKind;
		// local blob: URL for the thumbnail, revoked when the item is removed
		previewUrl: string;
		status: 'uploading' | 'uploaded' | 'failed';
		// set once the upload has finished
		key: string | null;
	};

	// groupId is set when posting inside a group; left out for the main feed
	let { name, groupId }: { name: string; groupId?: number } = $props();

	let open = $state(false);
	let body = $state('');
	let textarea = $state<HTMLTextAreaElement | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	let attached = $state<AttachedMedia[]>([]);
	let nextAttachedId = 0;
	let posting = $state(false);
	let postError = $state('');
	// shown inside the composer because toasts render dimmed underneath the open dialog
	let fileError = $state('');

	const trimmedLength = $derived(body.trim().length);
	const tooLong = $derived(body.length > MAX_LENGTH);
	const anyUploading = $derived(attached.some((item) => item.status === 'uploading'));
	const anyFailed = $derived(attached.some((item) => item.status === 'failed'));
	const canAttachMore = $derived(attached.length < MAX_MEDIA_PER_POST);
	const attachedBytes = $derived(totalMediaBytes(fileSizesOf(attached)));
	const hasContent = $derived(trimmedLength > 0 || attached.length > 0);
	const canPost = $derived(hasContent && !tooLong && !anyUploading && !anyFailed && !posting);

	async function openComposer() {
		open = true;
		await tick();
		textarea?.focus();
	}

	function openFilePicker() {
		fileInput?.click();
	}

	// "Photo" on the card: opens the picker straight away and the composer behind it.
	function openComposerWithPicker() {
		openFilePicker();
		open = true;
	}

	function fileSizesOf(items: AttachedMedia[]): number[] {
		const sizes: number[] = [];
		for (const item of items) {
			sizes.push(item.file.size);
		}
		return sizes;
	}

	// Why this file can't be added on top of what's already attached, or null if it can.
	// Photos and videos can be mixed freely; the post as a whole can be at most 30 MB.
	// The 4-file limit is checked separately in onFilesPicked, so picking too many files gives
	// one message instead of one per extra file.
	// The server checks all of this again; this is only so people get a clear message early,
	// before anything uploads.
	// File sizes round up and space left rounds down, so a message never says a file fits
	// when it doesn't (see formatMegabytes).
	function reasonFileCannotBeAdded(file: File, alreadyPicked: AttachedMedia[]): string | null {
		const kind = mediaKindForContentType(file.type);
		if (kind === null) {
			return `${file.name}: only JPEG, PNG or WebP photos and MP4 videos can be shared`;
		}

		const fileSize = formatMegabytes(file.size, 'up');
		const postLimit = formatMegabytes(MAX_MEDIA_BYTES_PER_POST, 'down');
		if (file.size > MAX_MEDIA_BYTES_PER_FILE) {
			return `${file.name} is ${fileSize}. A post can be at most ${postLimit} in total.`;
		}

		const sizesAlreadyPicked = fileSizesOf(alreadyPicked);
		const sizesWithThisFile = [...sizesAlreadyPicked, file.size];
		if (!isWithinPostMediaSizeLimit(sizesWithThisFile)) {
			const bytesLeft = MAX_MEDIA_BYTES_PER_POST - totalMediaBytes(sizesAlreadyPicked);
			const spaceLeft = formatMegabytes(bytesLeft, 'down');
			return `${file.name} is ${fileSize}, but this post only has ${spaceLeft} left of its ${postLimit}.`;
		}
		return null;
	}

	function tooManyFilesMessage(leftOutCount: number): string {
		let filesWord = 'files were';
		if (leftOutCount === 1) {
			filesWord = 'file was';
		}
		return `You can attach up to ${MAX_MEDIA_PER_POST} photos or videos, so ${leftOutCount} ${filesWord} left out.`;
	}

	function findAttached(id: number): AttachedMedia | undefined {
		return attached.find((item) => item.id === id);
	}

	async function startUpload(id: number) {
		const item = findAttached(id);
		if (!item) return;
		item.status = 'uploading';

		const result = await uploadMediaFile(item.file);

		// it may have been removed while uploading
		const stillAttached = findAttached(id);
		if (!stillAttached) return;

		if ('error' in result) {
			stillAttached.status = 'failed';
			fileError = result.error;
			return;
		}
		stillAttached.status = 'uploaded';
		stillAttached.key = result.key;
	}

	function onFilesPicked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const pickedFiles = Array.from(input.files ?? []);
		// cleared so picking the same file again still fires a change
		input.value = '';

		fileError = '';
		const messages: string[] = [];

		// counted rather than shown one by one, so picking 7 files gives one message, not three
		let leftOutForCount = 0;

		for (const file of pickedFiles) {
			if (attached.length >= MAX_MEDIA_PER_POST) {
				leftOutForCount += 1;
				continue;
			}

			const reason = reasonFileCannotBeAdded(file, attached);
			if (reason !== null) {
				messages.push(reason);
				continue;
			}

			const id = nextAttachedId;
			nextAttachedId += 1;
			attached.push({
				id,
				file,
				kind: mediaKindForContentType(file.type)!,
				previewUrl: URL.createObjectURL(file),
				status: 'uploading',
				key: null
			});
			startUpload(id);
		}

		if (leftOutForCount > 0) {
			messages.push(tooManyFilesMessage(leftOutForCount));
		}

		fileError = messages.join(' ');
	}

	function removeAttached(id: number) {
		const item = findAttached(id);
		if (!item) return;
		URL.revokeObjectURL(item.previewUrl);
		attached = attached.filter((other) => other.id !== id);
	}

	function clearComposer() {
		for (const item of attached) {
			URL.revokeObjectURL(item.previewUrl);
		}
		attached = [];
		body = '';
		postError = '';
		fileError = '';
	}

	// keys of the uploaded files, in the order they were attached (the order they'll show)
	function uploadedKeysInOrder(): string[] {
		const keys: string[] = [];
		for (const item of attached) {
			if (item.key !== null) {
				keys.push(item.key);
			}
		}
		return keys;
	}

	// Saves the post. On success the dialog clears and closes, then the page data reloads so the
	// new post shows in the feed.
	async function submit() {
		if (!canPost) return;
		posting = true;
		postError = '';

		const result = await createCommunityPost(body.trim(), uploadedKeysInOrder(), groupId);
		posting = false;

		if ('error' in result) {
			postError = result.error;
			return;
		}
		clearComposer();
		open = false;
		await invalidateAll();
	}

	onDestroy(() => {
		for (const item of attached) {
			URL.revokeObjectURL(item.previewUrl);
		}
	});
</script>

<input
	bind:this={fileInput}
	class="file-input"
	type="file"
	accept={ACCEPTED_FILE_TYPES}
	multiple
	onchange={onFilesPicked}
	tabindex="-1"
	aria-hidden="true"
/>

<Card>
	<div class="composer">
		<div class="row">
			<Avatar {name} size={44} />
			<button type="button" class="start" onclick={openComposer}>Start a post…</button>
		</div>
		<div class="quick-actions">
			<button type="button" onclick={openComposerWithPicker}>
				<span aria-hidden="true">📷</span> Photo / video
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
		{#if attached.length > 0}
			<ul class="attached">
				{#each attached as item (item.id)}
					<li class="attached-item" class:failed={item.status === 'failed'}>
						{#if item.kind === 'video'}
							<video src={item.previewUrl} muted preload="metadata"></video>
						{:else}
							<img src={item.previewUrl} alt={item.file.name} />
						{/if}
						{#if item.status === 'uploading'}
							<div class="attached-status">Uploading…</div>
						{:else if item.status === 'failed'}
							<div class="attached-status">Failed</div>
						{/if}
						<button
							type="button"
							class="remove"
							onclick={() => removeAttached(item.id)}
							aria-label="Remove {item.file.name}">✕</button
						>
					</li>
				{/each}
			</ul>
			<div class="size-used">
				{formatMegabytes(attachedBytes, 'up')} of {formatMegabytes(
					MAX_MEDIA_BYTES_PER_POST,
					'down'
				)} used
			</div>
		{/if}
		<div class="reminder">
			Never include anything that could identify a client: names, initials, places or unusual
			details. That includes photos and videos.
		</div>
		{#if anyFailed}
			<div class="error">Remove the files that failed to upload, then post.</div>
		{/if}
		{#if postError}
			<div class="error">{postError}</div>
		{/if}
		{#if fileError}
			<div class="error">{fileError}</div>
		{/if}
		<div class="footer">
			<button
				type="button"
				class="photo-btn"
				onclick={openFilePicker}
				disabled={!canAttachMore || posting}
				title={canAttachMore ? 'Add photos or videos' : 'No more files can be added to this post'}
			>
				<span aria-hidden="true">📷</span> Photo / video
			</button>
			<span class="counter" class:over={tooLong}>{body.length} / {MAX_LENGTH}</span>
			<Button onclick={submit} disabled={!canPost}>
				{#if posting}Posting…{:else if anyUploading}Uploading…{:else}Post{/if}
			</Button>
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

	.file-input {
		display: none;
	}

	.attached {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.attached-item {
		position: relative;
		width: 96px;
		height: 96px;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--surface-sunken);
	}

	.attached-item img,
	.attached-item video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.attached-item.failed {
		box-shadow: inset 0 0 0 2px var(--danger);
	}

	.attached-status {
		position: absolute;
		inset: auto 0 0 0;
		padding: 2px 6px;
		font-size: 11px;
		font-weight: 600;
		color: #fff;
		background: rgba(0, 0, 0, 0.55);
	}

	.attached-item.failed .attached-status {
		background: var(--danger);
	}

	.remove {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 22px;
		height: 22px;
		border: none;
		border-radius: var(--radius-pill);
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		font-size: 12px;
		line-height: 1;
		cursor: pointer;
	}

	.remove:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.error {
		font-size: 13px;
		color: var(--danger);
	}

	.size-used {
		margin-top: -4px;
		font-size: 12px;
		color: var(--text-muted);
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
