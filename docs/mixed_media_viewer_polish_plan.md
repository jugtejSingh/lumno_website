# Plan: media viewer polish (layout + sound)

Status: **code done** (uncommitted). Checked in Chrome; review agent report in
`docs/mixed_media_combined_review.md` (section G).

**Answers:**
- **Q1:** (a), scale small media up, keeping its shape. No cropping.
- **Q2:** S1, the browser's built-in speaker button.
- **Q3:** the starting sizes are OK.
- **Q4:** yes, the viewer resizes smoothly to each item's shape.
Part of the mixed media work (`docs/mixed_media_posts_plan.md`). Follows the combined review
(`docs/mixed_media_combined_review.md`, items A2, A3 and B).

## 1. Goal

1. **Less black around the media.** Today the media area is always the same size (as wide as
   the space allows, up to 800px tall), and the photo or video is fitted inside it. So a
   portrait phone video gets wide black bars on the sides, and a wide photo gets bars top and
   bottom. Instead, the media area should take the shape of the photo or video, within a
   minimum and maximum size:
   - Media **bigger than the space** is scaled down to fit.
   - Media **smaller than the minimum** is scaled up to the minimum.
2. **Sound button:** a small icon-only button at the **bottom right** of the video (🔇 / 🔊).
   No "Tap for sound" text.
3. **Sound doesn't carry over.** Every video starts muted, including when you move to another
   video in the viewer.
4. **Fix A2 and A3** from the review.

## 2. What the sound answers change (good news: less code)

- **The browser's own video controls already have exactly that button:** a small speaker icon
  at the bottom right, no text. So the simplest version is to **remove our "Tap for sound"
  button and rely on the built-in one.** That's option S1 below.
- **"Doesn't carry over" removes A2 completely.** A2 happened because the "sound on" setting
  was shared between videos. If every video starts muted, there's nothing to switch off by
  mistake. The shared `videoMuted` state, `bind:muted` and the "try with sound, fall back to
  muted" code all go.
- **A3 goes away with our button.** It was our button unmuting without starting the video. The
  built-in controls show a ▶ play button whenever the video is paused, so a phone that blocks
  autoplay simply shows ▶ and the person taps it.

## 3. Questions for you

1. **"Stretch":** for media smaller than the minimum, do you mean:
   - **(a) Scale it up**, keeping its shape. Nothing is cut off, but a tiny photo may look
     blurry. *(Recommended.)*
   - **(b) Crop it to fill** the area. No black at all, but the edges of the photo or video are
     cut off.
2. **Sound button:** OK to use the browser's built-in speaker button (option S1), or do you
   want our own (S2)? The difference is shown below.
3. **Sizes:** the numbers I'd start with are below (section 4, L1). Change any you like.
4. **Moving between items of different shapes** (e.g. a wide photo, then a tall video): the
   media area changes shape with each item. OK, or should it keep the first item's shape and
   fit the rest inside it (some black bars come back for mismatched items)? I recommend letting
   it change shape, with a quick smooth resize.

## 4. Options

### Layout

| Option | How | Pros | Cons |
| --- | --- | --- | --- |
| **L1. Media area takes the media's shape (recommended)** | Once the photo or video loads, the browser knows its width and height. The media area is given that shape, then scaled to fit between a minimum and a maximum. Starting sizes: **height** at least 320px, at most 85% of the window (and never more than 860px); **width** at least 320px, at most whatever is left beside the 360px text panel. The text panel stays the same height as the media. | No black bars in almost every case. Small photos and videos are scaled up, big ones scaled down. No cropping. | The viewer changes shape between items of different shapes (Q4). There may be a brief resize while a photo loads. If media is wider or taller than the limits allow, a thin bar can still appear. |
| L2. Blurred backdrop | Keep today's fixed-size area, but fill the black bars with a blurred, darkened copy of the same photo or frame (like Instagram and Facebook). | Viewer never changes shape. No black. | The size stays fixed, so it doesn't meet the min/max idea. A blurred video backdrop means playing the video twice. More CSS. |
| L3. Crop to fill | `object-fit: cover`: the media always fills the area. | Simplest. No black at all. | Cuts off the edges of every photo and video, including what people are showing. Not good for videos. |

L1 can get L2's blurred backdrop added later for the rare thin bars, if you want.

### Sound button

| Option | How | Pros | Cons |
| --- | --- | --- | --- |
| **S1. Use the browser's built-in controls (recommended)** | Delete our sound button. The built-in bar already has a small speaker icon at the bottom right, plus play/pause, the timeline and full screen. | Least code. Works with keyboards and screen readers. Fixes A3 for free. Looks native on each device. | It sits inside the control bar, so it looks a little different in Chrome, Safari and Firefox. On some browsers the bar hides until you hover or tap. |
| S2. Our own icon button | A small round 🔇/🔊 button at the bottom right, sitting above the built-in bar so they don't overlap. Our button and the built-in speaker both work, and stay in sync. | Always visible. Same look everywhere. | Two mute buttons on screen. More code. Must also start the video if it's paused (the A3 fix). |

## 5. Files to change

- `src/lib/components/Community/MediaViewer.svelte`
  - **Layout (L1):**
    - Read each item's width and height when it loads (`onload` for photos, `onloadedmetadata`
      for videos), and keep it for that item.
    - A small, well-named helper works out the media area's size from that shape, the window
      size and the min/max limits.
    - The media area uses that size, with a short CSS transition between items.
    - Until the size is known, it uses a default 4:3 shape so nothing jumps around.
    - The text panel's height matches the media area. Its contents scroll if they're longer.
    - **Phones:** the media spans the full width, and its height follows the media's shape
      between 40% and 70% of the screen. The text goes below, as today.
  - **Sound (S1):**
    - Remove the `videoMuted` state, `bind:muted`, `turnSoundOn`, the "Tap for sound" button
      and its CSS.
    - Every `<video>` gets `muted`.
    - `startVideo` becomes "try to play muted; if the browser refuses, leave it paused with its
      ▶ button". There's no unmuted path any more, so the A2 race can't happen.
- `docs/mixed_media_posts_plan.md`: update the Q4 decision (built-in speaker button; sound
  doesn't carry over).
- `docs/mixed_media_combined_review.md`: mark A2, A3 and B as resolved by this change.

No backend or database changes.

## 6. Decisions I'd be making, and risks

- **The starting sizes in L1** are a guess. They're easy to tune after you see it.
- **Scaling up small media** (if Q1 is "a") can look soft for very small photos. That's
  unusual for phone photos and videos.
- **The viewer changes shape between items** (Q4). It's a smooth resize, but some people find
  that a bit busy.
- **Built-in controls look different per browser** (S1). That's normal for web video.
- **Risk:** the viewer needs the browser's video sizing to arrive (`loadedmetadata`) before it
  can size a video. On a very slow connection, the default 4:3 shape shows for a moment, then
  adjusts.
- The rest of group C from the review stays untouched until you pick those items.
