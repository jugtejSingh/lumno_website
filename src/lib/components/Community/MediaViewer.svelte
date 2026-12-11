<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { mediaKindLabel } from '$lib/communityMedia';
	import PostHeader from '$lib/components/Community/PostHeader.svelte';
	import PostText from '$lib/components/Community/PostText.svelte';
	import type { FeedPost } from '$lib/types/community';

	// Full-screen view of a post's photos and videos. The media is on the left, with arrows,
	// arrow keys and swiping to move between items; the post's text, likes and comments are on
	// the right. On a phone the text moves below the media.
	// The media area takes the shape of the photo or video being shown, scaled to fit between a
	// minimum and a maximum size, so there's little or no black around it.
	// Every video starts playing muted, including when moving to another video. Sound only comes
	// on when the person presses the speaker button in the video's own controls.
	let {
		post,
		startIndex,
		onclose,
		onlike
	}: {
		post: FeedPost;
		// the item that was clicked in the feed
		startIndex: number;
		onclose: () => void;
		onlike?: () => void;
	} = $props();

	// How far a finger has to move sideways before it counts as a swipe.
	const SWIPE_MIN_PIXELS = 50;
	// Swipes that start this close to the bottom of a video are left alone, because that's
	// where the video's own seek bar is.
	const VIDEO_CONTROLS_HEIGHT_PIXELS = 64;

	// Sizes for the media area (desktop). See fitDesktopMediaArea.
	const MEDIA_MIN_PIXELS = 320;
	const MEDIA_MAX_HEIGHT_PIXELS = 860;
	const MEDIA_MAX_HEIGHT_SHARE_OF_WINDOW = 0.85;
	// Must match the CSS: the text panel's width and the overlay's padding around the viewer.
	const PANEL_WIDTH_PIXELS = 360;
	const OVERLAY_PADDING_SIDES_PIXELS = 48;
	const OVERLAY_PADDING_TOP_AND_BOTTOM_PIXELS = 72;
	// At or below this window width the phone layout is used (must match the CSS media query).
	const PHONE_LAYOUT_MAX_WIDTH_PIXELS = 760;
	// On a phone the media is full width; its height stays between these shares of the screen.
	const PHONE_MEDIA_MIN_HEIGHT_SHARE = 0.4;
	const PHONE_MEDIA_MAX_HEIGHT_SHARE = 0.7;
	// Used until a photo or video has loaded and its real shape is known. It's sized like a
	// large 4:3 photo (not just "4 by 3") so the sizing scales it down to the biggest area the
	// window allows: the viewer opens at full size and only adjusts its proportions once the
	// real file arrives, instead of opening at the minimum and then jumping up.
	const DEFAULT_MEDIA_SHAPE: MediaShape = { width: 1600, height: 1200 };

	type MediaShape = { width: number; height: number };
	type MediaAreaSize = { width: number; height: number };

	let currentIndex = $state(untrack(() => startIndex));
	// The real width and height of each item, by its position in the post, once it has loaded.
	// Kept so that moving back to an item doesn't flash the default shape again.
	let loadedShapes = $state<Record<number, MediaShape>>({});
	// Items whose photo or video failed to load (broken file, expired link, no connection), by
	// their position in the post. A short message is shown over them instead of an empty box.
	let failedItems = $state<Record<number, boolean>>({});

	let windowWidth = $state(0);
	let windowHeight = $state(0);

	let viewerElement = $state<HTMLDivElement | null>(null);
	let closeButton = $state<HTMLButtonElement | null>(null);
	let previousButton = $state<HTMLButtonElement | null>(null);
	let nextButton = $state<HTMLButtonElement | null>(null);
	let videoElement = $state<HTMLVideoElement | null>(null);

	const itemCount = $derived(post.media.length);
	const currentItem = $derived(post.media[currentIndex]);
	const hasPrevious = $derived(currentIndex > 0);
	const hasNext = $derived(currentIndex < itemCount - 1);

	let swipeStartX = 0;
	let swipeStartY = 0;
	let swipeIgnored = false;

	function showPrevious() {
		if (hasPrevious) {
			currentIndex -= 1;
		}
	}

	function showNext() {
		if (hasNext) {
			currentIndex += 1;
		}
	}

	function showItem(index: number) {
		currentIndex = index;
	}

	// The ‹ › buttons. Reaching the first or last item removes the button that was just pressed,
	// which would leave keyboard focus nowhere, so focus moves to the other arrow instead.
	async function showPreviousFromButton() {
		showPrevious();
		if (!hasPrevious) {
			await tick();
			nextButton?.focus();
		}
	}

	async function showNextFromButton() {
		showNext();
		if (!hasNext) {
			await tick();
			previousButton?.focus();
		}
	}

	function rememberShape(index: number, width: number, height: number) {
		if (width > 0 && height > 0) {
			loadedShapes[index] = { width, height };
		}
	}

	function rememberPhotoShape(index: number, event: Event) {
		const photo = event.currentTarget as HTMLImageElement;
		rememberShape(index, photo.naturalWidth, photo.naturalHeight);
	}

	function rememberVideoShape(index: number, event: Event) {
		const video = event.currentTarget as HTMLVideoElement;
		rememberShape(index, video.videoWidth, video.videoHeight);
	}

	function rememberLoadFailed(index: number) {
		failedItems[index] = true;
	}

	// Desktop: the media keeps its own shape. Media bigger than the space is scaled down to fit;
	// media whose height is under the minimum is scaled up (never cropped). The area itself is
	// never narrower or shorter than the minimum; in that rare case thin bars show around the
	// media.
	function fitDesktopMediaArea(shape: MediaShape): MediaAreaSize {
		const roomForHeight = windowHeight - OVERLAY_PADDING_TOP_AND_BOTTOM_PIXELS;
		const roomForWidth = windowWidth - OVERLAY_PADDING_SIDES_PIXELS - PANEL_WIDTH_PIXELS;
		// never below 0, even in a window smaller than the padding and the panel
		const maxHeight = Math.max(
			0,
			Math.min(
				MEDIA_MAX_HEIGHT_PIXELS,
				windowHeight * MEDIA_MAX_HEIGHT_SHARE_OF_WINDOW,
				roomForHeight
			)
		);
		const maxWidth = Math.max(0, roomForWidth);
		const thereIsNoRoom = maxWidth === 0 || maxHeight === 0;
		if (thereIsNoRoom) {
			return { width: Math.round(maxWidth), height: Math.round(maxHeight) };
		}
		// on a very small window the limits win over the minimum
		const minHeight = Math.min(MEDIA_MIN_PIXELS, maxHeight);
		const minWidth = Math.min(MEDIA_MIN_PIXELS, maxWidth);

		let width = shape.width;
		let height = shape.height;

		const isTooBig = width > maxWidth || height > maxHeight;
		if (isTooBig) {
			const shrinkBy = Math.min(maxWidth / width, maxHeight / height);
			width = width * shrinkBy;
			height = height * shrinkBy;
		}

		if (height < minHeight) {
			const growBy = Math.min(minHeight / height, maxWidth / width);
			width = width * growBy;
			height = height * growBy;
		}

		return {
			width: Math.round(Math.max(width, minWidth)),
			height: Math.round(Math.max(height, minHeight))
		};
	}

	// Phone: the media is full width, and as tall as its shape needs, within a share of the screen.
	function fitPhoneMediaArea(shape: MediaShape): MediaAreaSize {
		const heightForFullWidth = windowWidth * (shape.height / shape.width);
		const minHeight = windowHeight * PHONE_MEDIA_MIN_HEIGHT_SHARE;
		const maxHeight = windowHeight * PHONE_MEDIA_MAX_HEIGHT_SHARE;
		const height = Math.min(Math.max(heightForFullWidth, minHeight), maxHeight);
		return { width: windowWidth, height: Math.round(height) };
	}

	const currentShape = $derived(loadedShapes[currentIndex] ?? DEFAULT_MEDIA_SHAPE);
	const isPhoneLayout = $derived(windowWidth <= PHONE_LAYOUT_MAX_WIDTH_PIXELS);
	const mediaAreaSize = $derived.by(() => {
		if (isPhoneLayout) {
			return fitPhoneMediaArea(currentShape);
		}
		return fitDesktopMediaArea(currentShape);
	});

	// Each item gets a fresh <video> (see the {#key} below), so the previous one stops when the
	// person moves away. This starts the new one, always muted. If the browser won't autoplay at
	// all (e.g. a phone in Low Power Mode), the video stays paused with its own ▶ button showing.
	async function startVideo(video: HTMLVideoElement) {
		video.muted = true;
		try {
			await video.play();
		} catch {
			// blocked, or the person already moved on to another item; nothing to do
		}
	}

	$effect(() => {
		if (videoElement) {
			startVideo(videoElement);
		}
	});

	function isTypingOrSeeking(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) {
			return false;
		}
		const tagName = target.tagName;
		return tagName === 'VIDEO' || tagName === 'INPUT' || tagName === 'TEXTAREA';
	}

	function focusableElementsInViewer(): HTMLElement[] {
		if (!viewerElement) {
			return [];
		}
		const selector = 'a[href], button:not([disabled]), video[controls], [tabindex="0"]';
		return Array.from(viewerElement.querySelectorAll<HTMLElement>(selector));
	}

	// Keeps Tab and Shift+Tab inside the viewer while it's open.
	function keepFocusInside(event: KeyboardEvent) {
		const focusable = focusableElementsInViewer();
		if (focusable.length === 0) {
			return;
		}
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;
		const focusIsInside = active instanceof Node && viewerElement!.contains(active);

		if (event.shiftKey) {
			if (active === first || !focusIsInside) {
				event.preventDefault();
				last.focus();
			}
			return;
		}
		if (active === last || !focusIsInside) {
			event.preventDefault();
			first.focus();
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			onclose();
			return;
		}
		if (event.key === 'Tab') {
			keepFocusInside(event);
			return;
		}
		// arrow keys on a focused video seek it, so leave them to the video
		if (isTypingOrSeeking(event.target)) {
			return;
		}
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			showPrevious();
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			showNext();
		}
	}

	function startedOnVideoControls(touch: Touch, target: EventTarget | null): boolean {
		if (!(target instanceof HTMLVideoElement)) {
			return false;
		}
		const videoBox = target.getBoundingClientRect();
		const controlsTop = videoBox.bottom - VIDEO_CONTROLS_HEIGHT_PIXELS;
		return touch.clientY >= controlsTop;
	}

	function handleTouchStart(event: TouchEvent) {
		const touch = event.touches[0];
		swipeStartX = touch.clientX;
		swipeStartY = touch.clientY;
		swipeIgnored = event.touches.length > 1 || startedOnVideoControls(touch, event.target);
	}

	function handleTouchEnd(event: TouchEvent) {
		if (swipeIgnored) {
			return;
		}
		const touch = event.changedTouches[0];
		const movedX = touch.clientX - swipeStartX;
		const movedY = touch.clientY - swipeStartY;
		const isSideways = Math.abs(movedX) > Math.abs(movedY);
		if (!isSideways || Math.abs(movedX) < SWIPE_MIN_PIXELS) {
			return;
		}
		// finger moving left brings in the next item, like turning a page
		if (movedX < 0) {
			showNext();
		} else {
			showPrevious();
		}
	}

	// Clicking outside the viewer closes it. The media normally fills its whole area, so the
	// area itself only catches a click in the rare case it shows thin bars around the media
	// (when the media hit the minimum or maximum size).
	function closeOnBackgroundClick(event: MouseEvent) {
		if (event.target === event.currentTarget) {
			onclose();
		}
	}

	// e.g. "Video 2 of 3"
	function mediaLabel(index: number): string {
		const word = mediaKindLabel(post.media[index].kind);
		const capitalizedWord = word.charAt(0).toUpperCase() + word.slice(1);
		return `${capitalizedWord} ${index + 1} of ${itemCount}`;
	}

	onMount(() => {
		const previouslyFocused = document.activeElement;
		const previousBodyOverflow = document.body.style.overflow;
		// the feed behind shouldn't scroll while the viewer is open
		document.body.style.overflow = 'hidden';
		closeButton?.focus();

		return () => {
			document.body.style.overflow = previousBodyOverflow;
			// back to the tile that opened the viewer
			if (previouslyFocused instanceof HTMLElement) {
				previouslyFocused.focus();
			}
		};
	});
</script>

<svelte:window
	onkeydown={handleKeydown}
	bind:innerWidth={windowWidth}
	bind:innerHeight={windowHeight}
/>

<div class="overlay" role="presentation" onclick={closeOnBackgroundClick}>
	<div
		bind:this={viewerElement}
		class="viewer"
		role="dialog"
		aria-modal="true"
		aria-label="Photos and videos from {post.author.name}'s post"
		style="--media-width: {mediaAreaSize.width}px; --media-height: {mediaAreaSize.height}px"
	>
		<!-- a click on the thin bars around the media (if any) closes the viewer, like clicking
		     outside it; Escape does the same from the keyboard -->
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div
			class="stage"
			onclick={closeOnBackgroundClick}
			ontouchstart={handleTouchStart}
			ontouchend={handleTouchEnd}
		>
			<!-- {#key} gives each item a fresh element, and removes the previous one (with its
			     listeners) before the next is made, so currentIndex in these handlers is always
			     the item the event came from -->
			{#key currentIndex}
				{#if currentItem.kind === 'video'}
					<video
						bind:this={videoElement}
						src={currentItem.url}
						muted
						controls
						playsinline
						preload="auto"
						aria-label={mediaLabel(currentIndex)}
						onloadedmetadata={(event) => rememberVideoShape(currentIndex, event)}
						onerror={() => rememberLoadFailed(currentIndex)}
						class:failed={failedItems[currentIndex]}
					></video>
				{:else}
					<img
						src={currentItem.url}
						alt={mediaLabel(currentIndex)}
						onload={(event) => rememberPhotoShape(currentIndex, event)}
						onerror={() => rememberLoadFailed(currentIndex)}
						class:failed={failedItems[currentIndex]}
					/>
				{/if}
			{/key}

			{#if failedItems[currentIndex]}
				<p class="load-error" role="alert">
					This {mediaKindLabel(currentItem.kind)} couldn't be loaded. Try closing and reopening the page.
				</p>
			{/if}

			{#if hasPrevious}
				<button
					bind:this={previousButton}
					type="button"
					class="nav-button previous"
					onclick={showPreviousFromButton}
					aria-label="Previous photo or video">‹</button
				>
			{/if}
			{#if hasNext}
				<button
					bind:this={nextButton}
					type="button"
					class="nav-button next"
					onclick={showNextFromButton}
					aria-label="Next photo or video">›</button
				>
			{/if}

			{#if itemCount > 1}
				<div class="dots">
					{#each post.media, i (i)}
						<button
							type="button"
							class="dot"
							class:current={i === currentIndex}
							onclick={() => showItem(i)}
							aria-label="Show {mediaLabel(i).toLowerCase()}"
							aria-current={i === currentIndex}
						></button>
					{/each}
				</div>
			{/if}

			<div class="sr-only" aria-live="polite">{mediaLabel(currentIndex)}</div>
		</div>

		<aside class="panel">
			<PostHeader {post} />

			{#if post.body}
				<PostText text={post.body} />
			{/if}

			{#if post.likeCount > 0 || post.commentCount > 0}
				<div class="counts">
					<span
						>{#if post.likeCount > 0}♥ {post.likeCount}{/if}</span
					>
					<span>
						{#if post.commentCount > 0}
							{post.commentCount}
							{post.commentCount === 1 ? 'comment' : 'comments'}
						{/if}
					</span>
				</div>
			{/if}

			<div class="actions">
				<button
					type="button"
					class:liked={post.likedByMe}
					aria-pressed={post.likedByMe}
					onclick={onlike}
				>
					<span aria-hidden="true">{post.likedByMe ? '♥' : '♡'}</span> Like
				</button>
			</div>

			<section class="comments" aria-label="Comments">
				<h2 class="comments-title">Comments</h2>
				<p class="comments-empty">Comments are coming soon.</p>
			</section>
		</aside>

		<!-- inside the dialog so Tab can reach it, but positioned against the overlay's corner -->
		<button
			bind:this={closeButton}
			type="button"
			class="close-button"
			onclick={onclose}
			aria-label="Close">✕</button
		>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 100;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 48px 24px 24px;
		box-sizing: border-box;
		background: rgba(0, 0, 0, 0.85);
	}

	/* --media-width and --media-height come from the script (fitDesktopMediaArea), so the media
	   area has the shape of the photo or video; the 360px text panel sits beside it */
	.viewer {
		display: grid;
		grid-template-columns: var(--media-width) 360px;
		height: var(--media-height);
		background: var(--surface-card);
		border-radius: var(--radius-lg);
		overflow: hidden;
		box-shadow: var(--shadow-lg);
		/* grid-template-rows is what changes on phones, where the media sits above the text */
		transition:
			grid-template-columns 0.2s ease,
			grid-template-rows 0.2s ease,
			height 0.2s ease;
	}

	.stage {
		position: relative;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: #000;
	}

	/* fills the area, which already has the media's shape, so small media is scaled up and
	   nothing is cropped; contain only shows thin bars when the area hit its min or max */
	.stage img,
	.stage video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	/* a file that failed to load: hide the browser's broken-image icon and alt text, the
	   message below says what happened instead */
	.stage img.failed,
	.stage video.failed {
		visibility: hidden;
	}

	/* inset past the 44px ‹ › buttons so it never sits under them */
	.load-error {
		position: absolute;
		left: 64px;
		right: 64px;
		top: 50%;
		transform: translateY(-50%);
		margin: 0;
		padding: 12px 16px;
		border-radius: var(--radius-md);
		background: rgba(0, 0, 0, 0.7);
		color: #fff;
		font-size: 14px;
		text-align: center;
	}

	.nav-button {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0 0 4px;
		border: none;
		border-radius: var(--radius-pill);
		background: rgba(255, 255, 255, 0.9);
		color: #000;
		font-size: 30px;
		line-height: 1;
		cursor: pointer;
	}

	.nav-button.previous {
		left: 12px;
	}

	.nav-button.next {
		right: 12px;
	}

	/* at the top, so they never cover a video's controls along the bottom */
	.dots {
		position: absolute;
		top: 8px;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
	}

	/* each dot is a 24px button, big enough to tap on a phone; the 8px dot people see is
	   drawn inside it */
	.dot {
		width: 24px;
		height: 24px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: none;
		border-radius: var(--radius-pill);
		background: transparent;
		cursor: pointer;
	}

	.dot::before {
		content: '';
		width: 8px;
		height: 8px;
		border-radius: var(--radius-pill);
		background: rgba(255, 255, 255, 0.45);
	}

	.dot.current::before {
		background: #fff;
	}

	.close-button {
		position: absolute;
		top: 8px;
		right: 12px;
		width: 36px;
		height: 36px;
		border: none;
		border-radius: var(--radius-pill);
		background: rgba(255, 255, 255, 0.15);
		color: #fff;
		font-size: 18px;
		line-height: 1;
		cursor: pointer;
	}

	.close-button:hover {
		background: rgba(255, 255, 255, 0.3);
	}

	.nav-button:focus-visible,
	.dot:focus-visible,
	.close-button:focus-visible,
	.actions button:focus-visible {
		outline: none;
		box-shadow: var(--shadow-focus);
	}

	.panel {
		min-height: 0;
		overflow-y: auto;
		/* scrolling past the end of the text doesn't carry on into the feed behind */
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 20px;
		box-sizing: border-box;
	}

	.counts {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		border-top: 1px solid var(--border-subtle);
		border-bottom: 1px solid var(--border-subtle);
		padding: 4px 0;
	}

	.actions button {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border: none;
		background: transparent;
		padding: 10px 12px;
		border-radius: var(--radius-md);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
	}

	.actions button:hover {
		background: var(--surface-sunken);
	}

	.actions button.liked {
		color: var(--coral-600);
	}

	.comments {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.comments-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: 16px;
		font-weight: 600;
		color: var(--text-primary);
	}

	.comments-empty {
		margin: 0;
		font-size: 13px;
		color: var(--text-muted);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	/* phone: media on top, the post's text and comments below it, the whole thing scrolls */
	@media (max-width: 760px) {
		.overlay {
			padding: 0;
		}

		/* the media row's height comes from the script (fitPhoneMediaArea) */
		.viewer {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: var(--media-height) auto;
			width: 100%;
			/* 100vh first for older iPhones (before iOS 15.4) that don't know dvh */
			height: 100vh;
			height: 100dvh;
			border-radius: 0;
			overflow-y: auto;
			/* no bounce through to the page behind when scrolling past the end */
			overscroll-behavior: contain;
		}

		.panel {
			overflow-y: visible;
		}

		/* solid, because the text panel scrolls underneath it on a phone */
		.close-button {
			top: 12px;
			right: 12px;
			z-index: 1;
			background: #1a1a1a;
			box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
		}

		.close-button:hover {
			background: #333;
		}
	}
</style>
