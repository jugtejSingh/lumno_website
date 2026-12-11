# Mixed media posts: combined review of Stages 1, 2 and 3

This is the single review for the whole mixed media work. It replaces the three separate review
agent reports, for Stage 1 (database, committed), Stage 2 (backend, committed) and Stage 3
(frontend, uncommitted). Those reports have been deleted; the Stage 1 and 2 ones are still in
git history. I checked each finding against the code myself. **Verdict** says whether it holds
up:

- **Confirmed:** I traced it in the code.
- **Plausible:** the code matches, but it needs a real browser or device to be sure.
- **Resolved:** no longer an issue.

Nothing has been fixed. Labels like **S1-8**, **S2-1** and **S3-4** mean stage and finding
number, so the items can be referred to by name.

## Overview

| Group | Count | What it means |
|---|---|---|
| A. Fix before deploying | 3 | Visible bugs in normal use |
| B. Needs your decision | 1 | Behaviour you asked for vs. what was built |
| C. Should fix (small) | 10 | Quick fixes, low risk |
| D. Already queued | 1 | The 30 MB bypass (copy fix) |
| E. Fine to leave / info only | 13 | Known trade-offs, or no action needed |
| F. Already resolved | 5 | Stage 1 findings fixed by Stages 2 and 3 |

---

## A. Fix before deploying

**Browser test, 11 Dec 2026** (desktop Chrome at 1920px, local dev server, the feed's post with
1 photo and 1 video):

- **S3-1: not reproduced.** With the viewer open, the scroll wheel over the dark area, the
  photo and the side panel left `.app-content` at 0. With the viewer closed, the same scroll
  moved it to 300, so the test was valid. Chrome passes scrolling from a `position: fixed`
  overlay to the window, not to `.app-content`, so the feed stays put. Real trackpads and
  Safari/Firefox weren't tested. Downgraded to optional hardening.
- **S3-2: reproduced; now fixed** by the viewer polish (sound no longer carries over, so there's
  no shared setting to switch off). Re-tested: fast ← → ← → lands on a playing, muted video, as
  intended.
- *(original result)* **S3-2: reproduced.** Turn sound on, press ← → ← quickly, then →: the video came back muted
  with "Tap for sound" showing. The same moves done slowly kept sound on, so speed is the
  trigger.
- **S3-3: reproduced; now fixed** by the viewer polish ("Tap for sound" removed). Re-tested with
  autoplay blocked: the video opens paused, with the built-in ▶ button showing.
- *(original result)* **S3-3: reproduced.** With `play()` made to refuse in that tab (as a browser blocking
  autoplay does), the video opened paused. After pressing "Tap for sound", sound was on and
  the button was gone, but the video was still paused at 0:00.
- **Also seen:**
  - S3-6 is real: after "Tap for sound", focus was on the page body.
  - Things that worked: muted autoplay, a real frame on the feed's video tile, Escape closing
    the viewer, and focus going back to the tile.


| # | Where | Problem | Verdict |
|---|---|---|---|
| **S3-1** (was high; **not reproduced in Chrome**, now optional) | `MediaViewer.svelte` `onMount` | **On desktop the feed scrolls behind the open viewer.** On wide screens the page that scrolls is `.app-content` in `src/routes/(app)/+layout.svelte` (`overflow-y: auto`), not `body`, so locking `body` does nothing. It works on phones. Fix: also lock `.app-content` while the viewer is open, and stop scroll chaining from the side panel (`overscroll-behavior: contain`). | Confirmed |
| **S3-2** (medium) | `MediaViewer.svelte` `startVideo` | **Moving quickly between videos with sound on turns sound off.** When the person moves on before a video starts, the browser cancels its `play()` with `AbortError`. The code treats any failure as "sound not allowed" and mutes, and the shared mute setting carries over to the next video. Fix: only fall back to muted for `NotAllowedError`, and only if that video is still the one on screen. | Confirmed |
| **S3-3** (medium) | `MediaViewer.svelte` `turnSoundOn` | **"Tap for sound" doesn't start a paused video.** If the phone blocked even muted autoplay (iOS Low Power Mode, data saver), the button unmutes and disappears, but the video stays paused. Fix: the button also calls `play()`. | Confirmed (the trigger needs an iPhone to see) |

## B. Needs your decision

**Decided:** use the browser's built-in speaker button, and every video starts muted (sound doesn't
carry over). Done in the viewer polish; see `docs/mixed_media_viewer_polish_plan.md`.

**S3-4: what should clicking the video do, and should sound carry over?**

- You asked that sound come on when someone clicks the video. With the browser's built-in video
  controls, clicking the picture pauses or plays it, so I added a separate "🔇 Tap for sound"
  button instead. The options are:
  - **(a)** Keep the button. This is what I recommend.
  - **(b)** Clicking the picture while muted turns sound on, and after that it pauses or plays
    as usual.
- Once sound is on, I kept it on for the next videos in the same viewer. Keep that, or start
  every video muted?

## C. Should fix (small)

**Status: all done.** S3-6 (focus moves to the other arrow), S3-8 (24px dot tap areas), S3-9
(`100vh` fallback), S3-10 (overscroll contained, solid ✕ on phones), S3-11 (rounding), S3-14
(one "too many files" message), S2-3, S2-4 (`bad_size`), S2-5 + S3-18 (shared `formatMegabytes`
and `mediaKindLabel`), the `MAX_MEDIA_BYTES_PER_FILE` rename, S2-6 (tests), S1-8 and S2-7 (docs).

| # | Where | Problem | Verdict |
|---|---|---|---|
| **S3-6** | `MediaViewer.svelte` | Pressing "Tap for sound", or "Next" on the second-to-last item, removes the button that had focus. Focus falls to the page, so keyboard users lose their place. Fix: move focus to the video or the remaining button. | Confirmed |
| **S3-8** | `MediaViewer.svelte` `.dot` | The dots are 8×8 px, too small to tap on a phone. Fix: a bigger invisible tap area around each small dot. | Confirmed |
| **S3-9** | `MediaViewer.svelte` phone CSS | No `vh` fallback before `dvh`. `Dialog.svelte` has one. On older iPhones (iOS < 15.4) the phone layout breaks. | Confirmed |
| **S3-10** | `MediaViewer.svelte` phone CSS | On phones, scrolling the viewer to its end can rubber-band or scroll the page behind. Also, the fixed ✕ button overlaps the author's name once the panel scrolls under it. Fix: `overscroll-behavior: contain`, and give the ✕ a solid background. | Confirmed |
| **S3-11** | `PostComposer.svelte` `formatMegabytes` | Rounding gives self-contradicting messages: a 40 KB photo shows "0 MB used", 29.96 MB shows "30 MB of 30 MB used" though a little is free, and a 30.04 MB file is refused as "is 30 MB, at most 30 MB". Fix: round "used" up and "left" down, or use two decimals. | Confirmed (I ran the function) |
| **S3-14** | `PostComposer.svelte` `onFilesPicked` | Picking 7 files at once shows 3 identical "up to 4" toasts. Fix: one combined message. | Confirmed |
| **S2-3** | `storage.ts` `headObject` | If storage doesn't report a file size, it counts as 0 towards the 30 MB. Supabase and S3 always report it, so this is hardening only. Fix: treat a missing size as "not uploaded". | Confirmed (unlikely to trigger) |
| **S2-4** | `server/communityMedia.ts` `checkMediaUploadRequest` | A missing or 0 file size gets the error "at most 30 MB", which is the wrong reason. Only reachable through the API or with an empty file. Fix: a separate "invalid size" error. | Confirmed (this existed before) |
| **S2-5 + S3-18** | the two routes, the composer, `PostCard`, `MediaViewer` | The same small things are written in several places. The "MB" maths is in both routes and in the composer's own `formatMegabytes`. The kind → "photo"/"video" wording is in both `tileLabel` and `mediaLabel`. Fix: export one `formatMegabytes` and one `mediaKindLabel` from `src/lib/communityMedia.ts`. | Confirmed |

**S1-8 (docs):** `docs/community_posts_schema.md` says "**Unique:** `(post_id, position)`" but
leaves out that `s3_key` is also unique. The gap was there before this work. Fix: add `s3_key`
to that line.

**Optional rename (from our chat):** add `MAX_MEDIA_BYTES_PER_FILE = MAX_MEDIA_BYTES_PER_POST`,
so the upload pass code reads as a per-file limit. Behaviour stays the same.

**Tests (S2-6):** only the summing helpers are tested. The fixes above should come with tests for:

- the upload check at exactly 30 MB and 30 MB + 1 byte;
- the create-post check with storage mocked, covering a mix of photos and videos, 2 or more
  videos, and over the total;
- the file ownership check.

**Docs (S2-7):** the plan's Stage 2 section still mentions the old 10 MB photo limit. The doc
needs updating; the code is right.

## D. Already queued

- **S2-1:** the 30 MB total can be bypassed by re-uploading after posting. Queued as the copy
  fix plus deleting uploads on refusal, after this. See section 6 of
  `docs/mixed_media_posts_plan.md`.

## E. Fine to leave / info only

| # | What | Why it's fine |
|---|---|---|
| **S2-2** | The backend accepts mixed posts the old feed couldn't show | **Resolved by Stage 3**: `PostCard` now shows them. Deploy Stages 2 and 3 together. |
| **S2-8** | The error texts changed | The request and response shapes didn't change; the frontend shows the server's text as is. |
| **S3-5** | No guard if a post's media list shrinks while the viewer is open | Can't happen today. Worth a one-line guard when posts can be edited or deleted. |
| **S3-7** | Shift+Tab can't step back through a video's built-in controls | Browser-specific. Check in a browser. |
| **S3-12** | MB is counted as 1024 × 1024 bytes, so it's slightly smaller than Finder's MB | Matches the server. Could switch both to 1,000,000 bytes if it confuses people. |
| **S3-13** | A failed upload still counts towards the 30 MB | It has to be removed before posting anyway. |
| **S3-15** | Feed video tiles start loading the first part of each video when the page opens | Small. Could load them only when scrolled into view later. |
| **S3-16** | ▶ can show as a colour emoji on iPhones | Cosmetic. Fix: use `▶︎` or an SVG. Easy to fold into group C if you like. |
| **S3-17** | A lone wide video is cropped in the feed | Intended: videos look like photos in the feed and show in full in the viewer. |
| **S3-19** | Escape in full-screen video might also close the viewer in some browsers | Browser check. |
| **S1-5** | The 0014 migration is a plain `DROP INDEX`, which briefly locks `community_post_media` | It's already been run. Only an issue if a long transaction is holding the table at that moment. |
| **S1-7** | Putting the one-video index back would fail once any post has 2 videos | Only matters if this work is ever rolled back. That would need a data cleanup first. |
| **S1-9** | The "file already on another post" message assumes a reused file caused the error | With the one-video index gone, that's now the only realistic cause, so the message is more accurate than before. |

## F. Already resolved

These are Stage 1 findings that were fixed by Stages 2 and 3. I checked that the old wording and
code are gone from `src/` and `tests/`.

| # | Was | Fixed by |
|---|---|---|
| **S1-1** | The server rejected any mix of a video with anything else (`isAllowedMediaMix`, `bad_mix`) | Stage 2 removed it |
| **S1-2** | A single video could be 100 MB, which clashed with the 30 MB total | Stage 2: one 30 MB limit |
| **S1-3** | The "video has to be on its own" error message | Stage 2 removed it |
| **S1-4** | Comments, the feed and the composer all assumed "one video alone" | Stage 2 (comments) and Stage 3 (`PostCard`, composer) |
| **S1-6** | The schema doc described the 30 MB total before anything checked it | Stage 2 now checks it, as described |

**One more from my own check:** on a phone, tapping the black area around a photo or video
closes the viewer. With little margin around the media, that's easy to hit by accident. Option:
only close from the black area on desktop, and use ✕ on phones.

## Needs a real browser check

*Updated after the viewer polish; desktop Chrome items already checked are marked.*

- **Desktop Chrome (done):**
  - the feed doesn't scroll behind the viewer (S3-1, not reproduced);
  - fast ← → lands on a playing muted video (S3-2, fixed);
  - blocked autoplay shows the built-in ▶ (S3-3, fixed);
  - the viewer opens full size before the file loads (G1, fixed);
  - Escape returns focus to the tile.
- **iPhone (Safari):**
  - video tiles show a frame, not black;
  - the viewer video autoplays muted;
  - the built-in speaker button turns sound on without pausing;
  - with Low Power Mode on, the video opens paused with ▶;
  - swiping on the seek bar doesn't change item.
- **Safari:** the 2, 3 and 4 tile grids fill properly, and the tile buttons have no extra
  corners or padding.
- **Phone widths 320–420 px, and landscape:**
  - the media height follows its shape;
  - the resize between items is smooth (G7);
  - the ✕ and the dots don't cover anything important.
- **Keyboard:** Escape in full-screen video only leaves full screen.

**No longer applies after the viewer polish:** S3-6 (focus lost after "Tap for sound", since that
button is gone), and every other "Tap for sound" mention above, which is kept only as history.

## Recommendation

Fix **all of A**, decide **B**, and fix **all of C**, with the tests and the doc update. They're
all small and in files we've just written. Leave **E** as it is. **D** stays queued for after.

## G. Viewer polish review

**Status:** fixed G1 (placeholder shape 1600×1200), G2 (`shownIndex` removed, with a comment
explaining why `currentIndex` is safe in the handlers), G5 (a "couldn't be loaded" message), G6
(sizes never go below 0), G7 (phones animate too), G10 (comments corrected) and G13 (the browser
check list was refreshed). Left as they are: G3, G4, G8, G9, G11, G12.

**Summary.** Reviewed the new `src/lib/components/Community/MediaViewer.svelte` against
`docs/mixed_media_viewer_polish_plan.md`. `svelte-check` and `eslint` report nothing for this
file. The sizing maths holds up for the cases the plan cares about: a big photo scales down,
a small one scales up, and nothing ends up bigger than the window. I worked through small
photos, tall videos, wide panoramas, short windows and 761 px windows. The sound change is
clean: there's no shared mute state, every new `<video>` starts muted, and a blocked `play()`
is ignored. Nothing from the old sound code is left in this file. The most noticeable problem
is the default shape (G1). `{ width: 4, height: 3 }` is treated as a 4×3 **pixel** photo, so
it gets scaled up to the smallest possible area (427×320). Every item that hasn't loaded yet
opens small, then grows to its real size. Everything else is low or info: a confusing
`{@const}`, a cramped panel next to short media, a 1 px breakpoint mismatch at browser zoom,
no error state, and stale "Tap for sound" lines earlier in this report.

1. **G1 (medium), lines 47, 109–141, 152.** The default shape is treated as a tiny photo, so
   the area starts at its smallest size. `fitDesktopMediaArea` reads `shape.width` and
   `shape.height` as pixels. For the default `{4, 3}`, "too big" is false, and the
   "height < minHeight" branch scales it up to 427×320. So until an item loads, the viewer is
   at its smallest size. A typical phone photo (4032×3024) then grows to about 1147×860, and
   a portrait video to 484×860, with a 0.2 s animation. This happens the first time each item
   is shown, so it's a big jump each time, not the "nothing jumps around" the plan describes
   (plan §5, "Until the size is known…"). On phones the default is fine, because
   `fitPhoneMediaArea` only uses the ratio. Why it matters: the jump is visible on every open,
   and on a slow connection the small box stays for a while. Options to decide on: use a
   large default in pixels (for example 1600×1200, so it fills the maximum height), or treat
   "not loaded yet" as "use the maximum size".
2. **G2 (low), lines 334, 344, 350.** `{@const shownIndex = currentIndex}` isn't a snapshot.
   The compiled output is `const shownIndex = $.derived(() => $.get(currentIndex))`, and the
   handlers read `$.get(shownIndex)` **when the event fires**. So it always equals the current
   `currentIndex`. The name suggests "the index this element was created for", but it doesn't
   protect anything. In practice there's no bug: `{#key}` tears down the old element, and its
   `load`/`loadedmetadata` listeners with it, in the same flush that changes the index, before
   any event can fire. Also, `$.replay_events(img)` covers cached images that load early. The
   risk is that someone later relies on it as a snapshot (for example, with an outro
   transition that keeps the old element alive) and records the shape under the wrong index.
   Either drop it and use `currentIndex`, or change the comment so it doesn't promise a
   snapshot.
3. **G3 (low), lines 105–141, 454–457, 564–572.** A short media area makes the panel cramped.
   The panel's height is the media height. A wide panorama, a 16:9 video at a small window
   size, or anything that hits the 320 px minimum gives a 360×320 panel. After 20 px padding,
   the header, text, counts, Like bar and comments heading, the post text gets very little
   room and scrolls inside a small box. This is by design (plan L1), but it's worse than
   before, when the panel was up to 800 px tall. It needs a look with a long post next to a
   wide photo. A possible fix is to give the viewer a separate minimum height (for example
   480 px) and centre the media inside a taller stage. That would bring back some black bars.
4. **G4 (low), lines 153, 643.** At browser zoom, the JS breakpoint and the CSS breakpoint can
   disagree. `isPhoneLayout` uses `window.innerWidth`, which is a whole number. The CSS
   `@media (max-width: 760px)` uses the real, possibly fractional, viewport width. At some
   zoom levels (for example 110% or 125% on certain screens) the viewport can be 760.4 px:
   JS picks the phone sizes and CSS picks the desktop grid. Then `--media-width` is the full
   window width, plus a 360 px panel, so the viewer overflows past the right edge and the
   overlay doesn't clip it. The same mismatch can happen the other way round. A fix is to
   drive `isPhoneLayout` from `matchMedia('(max-width: 760px)')`, so both use the same test.
   Needs a zoom test to confirm.
5. **G5 (low), lines 89–103, 336–351.** A failed load leaves the default shape, with no error
   state. If a photo or video fails (deleted file, expired signed URL, unsupported codec),
   `rememberShape` never runs. The area stays at the 427×320 default (see G1), showing a
   broken image icon or an empty black video with controls, and nothing tells the person it
   failed. There's no `onerror`. Probably acceptable for now, but worth deciding.
6. **G6 (low), lines 110–119.** On very small windows the maths goes negative. If
   `windowHeight < 72` (for example a tiny devtools pane), `roomForHeight` is negative. Then
   `maxHeight` and `minHeight` are negative, and the width and height become negative or
   flip sign. The browser treats a negative `height` and an invalid grid column as invalid,
   so it falls back to the defaults rather than crashing. This is only a theoretical edge,
   but a `Math.max(0, …)` guard on the limits would make it safe. `maxWidth ≤ 0` can't happen
   on the desktop branch: at the smallest desktop width (761) it's 353.
7. **G7 (low), lines 462–465, 648–656.** The phone layout has no smooth resize between items.
   Only `grid-template-columns` and `height` are transitioned. On a phone the media height is
   set through `grid-template-rows`, which isn't in the transition list, so the media row
   jumps between items instead of resizing smoothly (plan Q4 asked for smooth). Add
   `grid-template-rows` to the transition if phones should animate too. It interpolates in
   current Chrome, Safari and Firefox.
8. **G8 (low), lines 462–465.** Dragging the window edge on desktop makes the viewer lag. Every
   `resize` event changes `--media-width`/`--media-height`, and each change restarts the
   0.2 s transition, so the viewer trails behind the window edge. This is cosmetic. Needs a
   browser check to see whether it's noticeable.
9. **G9 (info), lines 154–159, 564, 573.** The first frame may be sized for a 0×0 window. In
   the compiled output, the `style` template effect runs before
   `$.bind_window_size('innerWidth', …)`. So the very first value of `mediaAreaSize` uses
   `windowWidth = 0`. That goes through the phone branch and gives `--media-width: 0px;
   --media-height: 0px`. The binding sets the real size straight away, and Svelte updates the
   style before paint, so normally nothing shows. If anything forces a style recalculation in
   between (for example `closeButton.focus()` in `onMount`), Chrome could treat 0×0 as the
   starting value and animate the viewer growing from nothing on open. Needs a browser check:
   open the viewer and look for a grow-in animation.
10. **G10 (info), lines 325–331, 476–484.** Clicking the black bars no longer closes the
    viewer, on desktop or phone. `img`/`video` fill 100% of the stage with `object-fit:
    contain`, so the visible bars are part of the image or video element, not the stage.
    `closeOnBackgroundClick` on `.stage` therefore almost never fires, though the overlay
    outside still closes. The comment at line 325 ("clicking the dark area closes the
    viewer") is now misleading. This also removes the "easy to close by accident on a phone"
    concern noted at the end of section F, which is arguably an improvement.
11. **G11 (info), lines 196–217, 191.** Shift+Tab from inside the built-in controls jumps to ✕.
    With the sound button gone, keyboard users unmute through the built-in controls. In
    Chrome those controls are tabbable inside the video's shadow DOM, but
    `document.activeElement` is the `<video>` the whole time. The video is the first
    focusable element, so Shift+Tab from, say, the built-in mute button wraps to ✕ instead of
    moving back to the play button. Forward Tab works. Whether keyboard unmuting works at all
    differs by browser; Safari's built-in controls are not keyboard-reachable by default.
    Needs a keyboard test in Chrome, Safari and Firefox.
12. **G12 (info), lines 38–42, 447, 456.** These constants have to match the CSS, and they do
    today. `PANEL_WIDTH_PIXELS` (360) matches `360px` on line 456. The overlay padding
    `48px 24px 24px` matches 48 for the sides (24 + 24) and 72 for top and bottom (48 + 24).
    `PHONE_LAYOUT_MAX_WIDTH_PIXELS` (760) matches the media query. They're kept in sync by
    hand, with comments. Passing the panel width as a CSS variable from the script would
    remove one of the three copies.
13. **G13 (info), outside this file: this report.** The earlier "Needs a real browser check"
    section still lists "Tap for sound" items (Low Power Mode starting the video, where
    "Tap for sound" sits over a tall video). Those no longer apply after this change, and
    S3-6 (focus lost after "Tap for sound") is now moot. I haven't edited them; they're
    flagged so the list doesn't send anyone testing a button that's gone.

**Checked, no issues**

- Sizing maths, desktop. 512×512 gives 512×512. 1080×1920 at 1920×1080 gives 484×860.
  100×100 scales up to 320×320. 4000×500 gives a 1512×320 area with thin top and bottom bars.
  500×4000 gives a 320×860 area with side bars. A small panorama (400×100) gives 1280×320.
  The scale-up is capped by `maxWidth`, so wide media never overflows. Rounding can't push
  the viewer past the window.
- Sizing maths, phone. Full width, height kept between 40% and 70% of the screen. The guard
  in `rememberShape` means `shape.width` is never 0, so there's no division by zero or NaN.
  NaN or 0 sizes from the browser (for example audio-only video) are ignored.
- Window resize while open. `mediaAreaSize` is a `$derived.by` of the window size and the
  current shape, so it updates on every resize.
- Cached images firing `load` early: Svelte calls `$.replay_events(img)`. Videos' `loadedmetadata`
  is always async.
- `loadedShapes` as a `$state` record: assigning an index is reactive, and going back to an
  item reuses its shape.
- `grid-template-columns` transition: two px tracks interpolate in Chrome 107+, Safari 16+
  and Firefox 66+. The `min-height: 0` on `.stage` and `.panel` stops a large image's natural
  size from stretching the grid row.
- Close button: absolutely positioned against the fixed `.overlay` (`.viewer` isn't
  positioned), so on desktop it sits in the 48 px top padding, outside the viewer's
  `overflow: hidden`. On a phone it stays over the media with `z-index: 1`.
- Dots and arrows on the narrowest (320 px) media: they fit, even with 10 dots.
- Sound: `startVideo` sets `muted` and ignores any `play()` failure, including `AbortError`
  from a removed element. There's no shared mute state, so the A2 race is gone. The effect
  only depends on `videoElement`. Svelte's `bind:this` doesn't null out a newer element when
  the old one is torn down.
- No leftover sound code in this file: no `videoMuted`, `bind:muted`, `turnSoundOn`, sound
  button markup or its CSS. The comments at lines 12–13 and 161–163 describe the new
  behaviour correctly.
- Focus: ✕ still gets focus on open, and focus goes back to the tile on close. The focus trap
  selector still includes `video[controls]`. Removing the sound button also removes S3-6
  (focus lost after pressing it).
- `svelte-check` (0 errors, no warnings in this file) and `eslint` (clean).

**Needs a browser or phone test:** G1 (how big the jump on open looks), G3 (a long post next
to a wide photo), G4 (browser zoom near 760 px), G8 (dragging the window edge), G9 (any
grow-from-nothing animation on open), G11 (keyboard unmuting in each browser), phone
landscape (over 760 px wide, so it uses the desktop layout at about 318 px tall), and on iOS
whether the built-in speaker button unmutes without pausing.

## H. Group C fixes review

Review of the uncommitted group C changes (code, the new `tests/unit/communityMediaServer.test.ts`
and the doc edits), done by reading the diff and running `vitest` (32 tests pass), `eslint` (clean
on the changed files) and `svelte-check` (0 errors; the 8 warnings are all in unrelated files).
Nothing has been fixed. The changes are small and mostly correct. The one real gap is S3-6: the
arrow keys still remove the focused ‹ › button. The rest are wording quirks from
`formatMegabytes`, one S3-11 example that's still there by design, test names that claim more
than they check, and one stale line in the plan.

1. **Medium: arrow keys still lose focus (S3-6 only half fixed).**
   `src/lib/components/Community/MediaViewer.svelte:273-279` (`handleKeydown`). Only clicks go
   through `showNextFromButton` and `showPreviousFromButton`. If a keyboard user has Tab'd to ›
   and presses ArrowRight on the second-to-last item, `handleKeydown` calls plain `showNext()`.
   The focused button is removed and focus drops to `<body>`. The same happens with ArrowLeft on
   ‹ at item 2. `isTypingOrSeeking` doesn't skip buttons, so this path is reachable. This is
   exactly the S3-6 symptom, and the Status line in section C says S3-6 is done.

2. **Low: two "under 1 MB" in one message.** `src/lib/communityMedia.ts:51-53`, used at
   `PostComposer.svelte` in `reasonFileCannotBeAdded`. When a small file doesn't fit the small
   space left, both sides say "under 1 MB", e.g. "photo.jpg is under 1 MB, but this post only has
   under 1 MB left of its 30 MB." That reads like it should fit. Outside the under-1-MB band the
   rounding works: whenever the file is bigger than the space left, its rounded-up size is always
   shown as larger than the rounded-down space.

3. **Low: one S3-11 example is still there.** `PostComposer.svelte:296-300` (size-used line).
   S3-11 listed "29.96 MB shows '30 MB of 30 MB used' though a little is free". Rounding "used" up
   keeps that, and widens it: anything over 29.9 MB shows "30 MB of 30 MB used", yet a small file
   can still be added. This is the fix the review suggested, and the comment at
   `communityMedia.ts:48` accepts it, so it's a decision more than a bug. Still, section C's
   "all done" covers an example that hasn't changed.

4. **Low: odd output for zero, negative and NaN.** `src/lib/communityMedia.ts:50-67`.
   `formatMegabytes(-524288, 'down')` gives "-0.5 MB", `NaN` gives "NaN MB", and 0 gives "0 MB",
   while 1 byte gives "under 1 MB". None of these can happen today: `bytesLeft` can't go negative,
   because every added file is checked against the total, and `File.size` is never NaN. But
   nothing guards the function, and no test covers it.

5. **Low: the composer lets an empty (0-byte) file through.** `PostComposer.svelte`
   `reasonFileCannotBeAdded`. A 0-byte file passes the client check and starts uploading. It then
   fails with the server's new `bad_size` message, "This file is empty or its size couldn't be
   read". That toast has no file name, unlike every other composer message. While it's attached,
   the size line reads "0 MB of 30 MB used". The API contract is fine: the client shows the
   server's message text and never matches on the error code, so the new `bad_size` code doesn't
   break anything.

6. **Low: a test name claims something it doesn't check.**
   `tests/unit/communityMediaServer.test.ts:167`, "refuses another therapist's upload before
   asking storage". `headObject` is a plain function, not a `vi.fn()` spy, so the test can't tell
   whether storage was asked. It only checks the `bad_key` result. That part is a real check:
   the file is stored with a valid type, so the test would fail if the ownership check were
   removed.

7. **Low: the plan's summary table still says 10 MB per photo.** `docs/mixed_media_posts_plan.md:29`
   "Size per photo | 10 MB | 10 MB (unchanged, see Q1)" is still there. Line 30 also implies a
   video-only limit. The Stage 2 text now says there's no separate photo limit, so the plan
   contradicts itself. S2-7 only named the Stage 2 section, but this is the same stale fact.

8. **Info: a code comment leaves cases out.** `src/lib/server/communityMedia.ts:31` says
   `bad_size` is for "missing, not a number, or 0". It also covers negative numbers, `NaN` and
   `Infinity`, which are numbers in JS.

9. **Info: when too many files are picked, a wrong-type file counts as "left out".**
   `PostComposer.svelte:155`. Once 4 files are attached, every later file in the same pick is
   counted as "left out", even a PDF that would otherwise get the type error. The message is still
   true, and the server checks the type anyway. Mentioned only because the order of the checks
   changed.

10. **Info: naming and style.** `leftOutForCount` (`PostComposer.svelte:152`) is an unclear name;
    `filesLeftOutCount` or `tooManyFilesCount` would read better. `MediaViewer.svelte:329` does the
    capitalisation inline (`word.charAt(0).toUpperCase() + word.slice(1)`), which the style rules
    would put in a small named helper.

**Checked, no issues:**

- **Rounding.** For any whole number of bytes, `bytes / 2^20 * 10` is exact in floating point
  (`10 × bytes` is far below 2^53), so `ceil` and `floor` never misround. `30 * MB` gives exactly
  "30 MB" both ways.
- **Focus after clicking ‹ ›.** `tick()` flushes effects, and Svelte's `bind:this` sets the ref in
  an effect, so a newly mounted ‹ (2-item post, index 0 → 1) is bound before `.focus()`. The old
  button's ref is nulled in teardown, and `?.` covers the viewer closing during the `await`.
- **Dots.** With at most 4 dots the row is 96px, so there's no overlap with the phone ✕, even on
  320px media. The visible dot's centre stays at 20px from the top (8 + 12, same as 16 + 4 before).
  `::before` works in a flex button, and `.current::before` overrides it correctly. The
  focus ring now circles the whole 24px tap area, which is reasonable.
- **Phone CSS.** The `100vh` then `100dvh` fallback matches `Dialog.svelte`.
  `overscroll-behavior: contain` is on both the desktop `.panel` and the phone `.viewer`. The phone
  `.close-button:hover` override sits inside the media query, so it doesn't affect desktop.
- **Server.** The `sizeBytes <= 0` check in `verifyUploadedMedia` matches `headObject`'s
  `ContentLength ?? 0` and the presigned POST's `content-length-range` minimum of 1. The new
  `bad_size` code is mapped in `UPLOAD_ERROR_MESSAGES`, and the `Record` type makes that complete.
- **Removed names and shared helpers.** No references are left to `MAX_MEDIA_MEGABYTES_PER_POST`,
  the composer's old local `formatMegabytes`, `MAX_IMAGE_BYTES`, `MAX_VIDEO_BYTES` or
  `maxBytesForMediaKind`. The route messages still read "…at most 30 MB".
- **Tests.**
  - The `vi.mock` is hoisted, and the factory only reads `fakeStoredFiles` when called, so there's
    no temporal-dead-zone problem.
  - The dynamic `await import` happens after the mock is registered. The tests would fail with
    an env or S3 error if the real storage module loaded.
  - The Map is cleared in `beforeEach`.
  - Every assertion can fail. For example, the 0-size test fails without the new check, and the
    "+1 byte" tests fail on an off-by-one.
- **Docs.** The S1-8 line matches `community.schema.ts:176` (`s3_key ... unique()`). The
  `rateLimit.ts` and `types/community.ts` comments match the plan's claims. `queue.md` is updated.
