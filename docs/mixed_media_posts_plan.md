# Plan: mixed photo and video posts

Status: **approved** (revision 2). Stage 1 (database) in progress.

## Decisions (answers to the questions below)

- **Q1:** no per-file limit beyond the post total. Any single photo or video can be up to 30 MB;
  the whole post can be at most 30 MB.
- **Q2:** (a). Build the viewer now with a "Comments are coming soon" area.
- **Q3:** 30 MB is the max for now.
- **Q4 (updated in `docs/mixed_media_viewer_polish_plan.md`):** every video starts **muted**,
  including when moving to another video in the viewer; sound doesn't carry over. Sound comes
  on only from the small speaker button in the video's own built-in controls (bottom right, no
  text). There's no separate "Tap for sound" button.
- **Q5:** yes, photos open in the viewer too.
- **Q6:** there are no existing posts with media, so there's nothing old to keep working.
- **Options:** A1 (check the total at create-post time, plus in the composer), B1
  (browser-drawn first frame), C1 (new `MediaViewer.svelte`).

## 1. Goal

A community post can have **up to 4 items, each a photo or a video, in any mix**. That includes
4 videos. **All the files on a post together can be at most 30 MB.**

| Limit                | Now                        | New                                   |
| -------------------- | -------------------------- | ------------------------------------- |
| Items per post       | 4                          | 4 (unchanged)                         |
| Mix                  | 4 photos, or 1 video alone | any mix, up to 4 videos               |
| Size per photo       | 10 MB                      | 10 MB (unchanged, see Q1)             |
| Size per video       | 100 MB                     | 30 MB (a single file can't exceed the post total) |
| Total size per post  | none                       | **30 MB**, photos and videos together |

**In the feed**, a video looks like a photo: a still tile with a ▶ icon, in the same 1/2/3/4
grid. Clicking any tile, photo or video, opens a **media viewer** modal:

```
┌───────────────────────────────────────┬──────────────────────┐
│                                       │ (avatar) Name        │
│   ‹        photo or video        ›    │ headline · 2h        │
│           (video autoplays)           │                      │
│                                       │ Post text…           │
│                 ● ○ ○ ○               │ ♥ 3 · 2 comments     │
│                                       │ [Like] [Comment]     │
│                                       │ ──────────────────── │
│                                       │ Comments             │
│                                       │ (see Q2)             │
└───────────────────────────────────────┴──────────────────────┘
```

- The item you clicked opens first. A video in the viewer starts playing on its own, muted
  (see Q4).
- **‹ › arrows, the ← → keys and swiping** move between the post's photos and videos. A video
  pauses when you move away from it.
- The post's text sits on the right, with the comments below it.
- **Escape, the ✕ button or clicking the backdrop** closes the viewer.
- **On mobile** the right-hand panel moves below the media, since there's no room beside it.

## 2. Questions for you

1. **Per-file limit for photos:** keep 10 MB per photo, with only the 30 MB total on top? Or drop
   the per-photo limit too, so any single file up to 30 MB is fine? I recommend keeping 10 MB
   for photos, because a photo bigger than that is almost always an unresized camera original.
   Videos get 30 MB per file, since a single file can't be bigger than the post anyway.
2. **Comments in the viewer:** comments aren't built yet. The feed's Comment button only shows
   "Comments are coming soon". The options are:
   - **(a) Recommended:** build the viewer now with a comments area that shows "Comments are
     coming soon", and fill it in when the comments feature is built.
   - **(b)** Build comments first, as their own database → backend → frontend task, then this.
   - **(c)** Build comments as part of this task. This makes the task much bigger.
3. **Is 30 MB right for video?** 30 MB is about 15–30 seconds of 1080p phone video. Fine if
   videos here are meant to be short clips. Long ones will need trimming first.
4. **Autoplay sound:** browsers block autoplay with sound unless the click counts as the user
   choosing to play. Clicking the tile usually does count, so I'll **try with sound, and fall
   back to muted with an "unmute" control** if the browser refuses. OK?
5. **Photos open in the viewer too?** I'm assuming yes: clicking any tile opens the viewer,
   so photos and videos behave the same.
6. **Existing posts:** posts that already have one video up to 100 MB stay as they are, and
   only new posts follow the new limits. OK?

## 3. Options

### A. Where the 30 MB total is checked

| Option | How | Pros | Cons |
| ------ | --- | ---- | ---- |
| **A1. At create-post time, plus in the composer (recommended)** | `verifyUploadedMedia` already asks S3 for each file's real size. Add them up and refuse the post if the total is over 30 MB. The composer checks the same thing before uploading, so people find out straight away. | Uses the sizes S3 actually stored, so it can't be faked. Small change. | Someone using the API directly could upload files past 30 MB and then have the post refused, leaving unused files in S3. This is already bounded by the upload rate limit, and it's no different from today's "upload, never post". |
| A2. Also at upload-ticket time | The ticket request sends the sizes of the files already picked. | Catches it one step earlier. | Those sizes come from the browser, so they can't be trusted and A1 is still needed. Extra code for no real security gain. |

### B. Getting the still frame for a video tile

| Option | How | Pros | Cons |
| ------ | --- | ---- | ---- |
| **B1. Let the browser show the first frame (recommended)** | A muted `<video preload="metadata">` with no controls, with `#t=0.1` on the URL so browsers draw a frame. ▶ overlaid. | No backend or storage work. Nothing to keep in sync. | Each tile loads a small piece of the video. Some browsers may show a black tile until the frame loads. |
| B2. Make a thumbnail image on upload | The composer captures a frame to a JPEG and uploads it alongside. Store its key in a new column. | Fast and identical everywhere. | A new DB column, a second upload per video and more backend code. Can be added later if B1 looks bad. |

### C. How the viewer is built

| Option | How | Pros | Cons |
| ------ | --- | ---- | ---- |
| **C1. New `MediaViewer.svelte` (recommended)** | A dedicated full-screen modal for this layout. | The layout (wide media, side panel, arrows) is unlike the existing `Dialog`, which is a centred form-style box. | One new component. |
| C2. Reuse `Dialog.svelte` | Put the viewer inside the existing dialog. | Reuses existing code. | It would mean fighting `Dialog`'s width, padding and title bar. |

## 4. Files to change, by stage

### Stage 1: database

- `src/lib/server/db/community.schema.ts`: remove the `community_post_media_one_video_uq`
  partial unique index, which allows only one video per post. Update the comment above the
  table. The 0–3 position check stays, and it still caps a post at 4 items.
- New migration from `npm run db:generate`. It only drops that index, with no data change.
  **I won't run it.**
- `docs/community_posts_schema.md`: update table 2's rules and the overview line.

### Stage 2: backend

*Updated to match what was built. This follows the Q1 answer: there's no per-file limit
beyond the post's 30 MB, so there's no separate photo or video limit.*

- `src/lib/communityMedia.ts`:
  - `MAX_MEDIA_BYTES_PER_POST = 30 MB`, the whole post's limit.
  - `MAX_MEDIA_BYTES_PER_FILE`, the same 30 MB, named separately so code about a single file
    reads as such.
  - The old `MAX_IMAGE_BYTES`, `MAX_VIDEO_BYTES` and `maxBytesForMediaKind` are gone.
  - `totalMediaBytes` and `isWithinPostMediaSizeLimit`, shared by the server and the composer.
  - Added after the review: `formatMegabytes(bytes, 'up' | 'down')` and `mediaKindLabel`.
- `src/lib/server/communityMedia.ts`:
  - `isAllowedMediaMix` and the `bad_mix` error are deleted.
  - Upload passes allow up to `MAX_MEDIA_BYTES_PER_FILE`.
  - `verifyUploadedMedia` adds up the sizes storage reports and returns `too_large_total` if
    they're over 30 MB. A file with no reported size is refused as `not_uploaded`.
  - A missing or zero size in the upload request is refused as `bad_size`.
- The routes' error messages are built from the shared constants with `formatMegabytes`:
  - `invalid`: "Attach up to 4 photos or videos";
  - `too_large_total`: "…add up to at most 30 MB";
  - `too_large`: "A photo or video can be at most 30 MB";
  - `bad_size`: "This file is empty or its size couldn't be read".
- `src/lib/server/rateLimit.ts` and `src/lib/types/community.ts`: comments updated.
- Tests:
  - `tests/unit/communityMedia.test.ts`: the shared helpers.
  - `tests/unit/communityMediaServer.test.ts`: the upload check, ownership, and creating a post
    with storage faked (mixed media, 4 videos, exactly and over 30 MB, missing sizes).

### Stage 3: frontend

- `src/lib/components/Community/PostComposer.svelte`:
  - Drop both "video has to be on its own" checks.
  - Add a check that the attached files plus the new one stay at or under 30 MB.
  - `canAttachMore` becomes only `attached.length < 4`.
  - Show the running total under the thumbnails, e.g. "18 MB of 30 MB".
  - Update the button and error text.
- `src/lib/components/Community/PostCard.svelte`:
  - Render `post.media` in order in the existing grid. A video is a still tile with ▶ (option
    B1), styled like a photo.
  - Every tile is a button that opens the viewer at that item.
  - Remove the separate `photos` / `video` split.
- `src/lib/components/Community/MediaViewer.svelte` (new):
  - The modal described in section 1: media on the left with ‹ › arrows, keyboard and swipe
    navigation, and dots.
  - Autoplays the current video, falling back to muted, and pauses it when you move away.
  - Right-hand panel with the author, time, post text, like/comment counts, the Like button and
    the comments area (per Q2).
  - Escape and the backdrop close it, and focus returns to the tile that opened it.
  - Stacks vertically on mobile.
- `src/routes/(app)/community/+page.svelte`: passes the existing like handler through, so liking
  works in the viewer as well.

## 5. Decisions I'd be making, and risks

- **Display order is the order the files were picked**, mixed freely. This is the same as today.
- **No change to existing data.** Old 100 MB videos stay valid. They display as a tile and play
  in the viewer like any other.
- **One video plays at a time.** Tiles never play in the feed, only in the viewer.
- **Bandwidth:** feed tiles load only a small piece of each video for the frame, never the whole
  file.
- **Orphaned uploads** (uploaded, never posted) can still happen. This isn't new, and cleaning
  them up is out of scope.
- **Risk:** someone mid-upload during the deploy with a 30–100 MB video gets an error on posting.
  This is rare and harmless.
- **Risk:** the first-frame tile (B1) can look black on some browsers or videos. If it does, B2
  (real thumbnails) is the follow-up, and it needs a schema change.
- **Deploy order:** dropping the index while the old code still runs is safe, because the old
  code already refuses 2 videos.

## 6. Follow-up after Stage 3: lock files in place when a post is created

Found in the Stage 2 review (S2-1 in `docs/mixed_media_combined_review.md`). **Agreed: option 1,
to be done after Stage 3.**

**The problem.** An upload pass is valid for 5 minutes and can be used more than once. Someone
using the API directly can create a post with small files, then use the same passes again to
swap each file for a 30 MB one. The post ends up with up to 4 × 30 MB = 120 MB, past the 30 MB
total. Normal users of the website can't do this. A Supabase bucket setting can't stop it,
because Supabase only sees one file at a time, not which files belong to the same post.

**The fix.** When a post is created, for each file:

1. The server copies the uploaded file to a final location,
   `community/posts/<therapistId>/final/<uuid>`. No upload pass is ever issued for that
   location, so nobody can write to it. Supabase Storage supports this copy, and it happens
   inside Supabase, so the file never passes through our server.
2. The server checks the **copy's** type and size, and the 30 MB total, instead of the
   original's.
3. The post's `s3_key` stores the final location. No database change is needed.
4. The original upload is deleted (see the question below).

Re-using an old upload pass after this only writes a stray file that no post uses.

**Files:** `src/lib/server/storage.ts` gets a new `copyObject`. `src/lib/server/communityMedia.ts`
copies, then checks the copies. `src/lib/server/communityPosts.ts` may need small changes. Plus
tests.

**Also agreed: delete uploads when a post is refused.** If creating a post is refused for any
media reason (over 30 MB, wrong type, a file missing), the server deletes the uploaded files
that request named, since no post will ever use them. Only keys that passed the ownership check
(the therapist's own folder) are deleted, never anyone else's. A real user who hits this, e.g. on
an old cached composer during a deploy, only has to pick the files again. This is cleanup only;
it doesn't close the swap-after-posting gap, which the copy fix does.

**Still to decide:**
- Delete the original upload after copying? (Recommended: yes, so each file isn't stored twice.)
- If creating the post fails after the copies are made, delete the copies? (Recommended: yes,
  as a best-effort cleanup.)
