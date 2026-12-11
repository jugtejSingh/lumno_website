# Mixed media posts: Stage 2 (backend) review

Scope: uncommitted changes in `src/lib/communityMedia.ts`, `src/lib/server/communityMedia.ts`,
`src/routes/(app)/community/posts/+server.ts`, `src/routes/(app)/community/posts/media/+server.ts`,
`src/lib/server/rateLimit.ts`, `src/lib/types/community.ts`, the compile fix in
`src/lib/components/Community/PostComposer.svelte`, and the new `tests/unit/communityMedia.test.ts`.

## Summary

The change does what the plan's decisions say: one 30 MB total per post, no separate per-file
limit, total checked at create-post time from S3 `HeadObject` sizes, mixing allowed. The limit
is applied consistently (`<=` total, `>` rejects per request, presigned `content-length-range`
1..30 MB inclusive), so exactly 30 MB is accepted everywhere. No references to the removed
exports (`maxBytesForMediaKind`, `MAX_IMAGE_BYTES`, `MAX_VIDEO_BYTES`, `bad_mix`) remain in
`src/` or `tests/`. Unit tests pass (7/7) and `svelte-check` reports 0 errors and no warnings in
community files.

The one real gap is that the 30 MB total can be bypassed after the post is created by re-using
the upload tickets (finding 1). Also worth knowing before deploying: the current `PostCard`
can't display mixed posts, and the backend now accepts them (finding 2).

## Findings

1. **Medium: the 30 MB total can be bypassed by re-uploading to the same keys after the post is created**
   `src/lib/server/communityMedia.ts:84` (ticket) and `:134-149` (verify), `src/lib/server/storage.ts:68-82`.
   A presigned POST is a policy, not a one-time token: S3 accepts any number of uploads to that
   key until it expires (5 minutes). A client can upload 4 tiny files, create the post (the
   total passes), then within the 5 minutes POST a 30 MB file to each of the 4 keys again. S3
   overwrites the objects, and the post ends up with about 120 MB. The content type is still
   fixed by the `eq $Content-Type` condition, so it's still a valid photo or video, just bigger.
   This was possible before too (old worst case was 1 × 100 MB video or 4 × 10 MB photos), but
   the new rule is about the total per post, and this breaks it by up to 4x.
   Why it matters: the stated goal is "at most 30 MB stored per post". Storage and egress per
   post can be 4x what's intended. Bounded by the upload rate limit (40 tickets/hour).
   Possible directions (not fixing, just context): copy each object to a new final key at
   create-post time and check its size there, shorten ticket expiry, or turn on bucket
   versioning / object lock so a second upload can't replace the first.

2. **Medium (deploy ordering): the backend now accepts posts the current feed can't show properly**
   `src/lib/components/Community/PostCard.svelte:19-21`, `:73-80`.
   `PostCard` still assumes "up to 4 photos, or exactly one video": if a post has any video it
   shows only the first video and hides everything else. With Stage 2 live, anyone calling the
   API directly (the composer still blocks mixing) can create a post with, for example, 2 videos
   and 2 photos, and the feed will show just one video. Not a Stage 2 bug and the fix is Stage 3
   work, but Stage 2 shouldn't be deployed to production on its own, or should go out together
   with the Stage 3 `PostCard` change.

3. **Low: a missing `ContentLength` from S3 counts as 0 bytes**
   `src/lib/server/storage.ts:91` (unchanged, but Stage 2 now relies on it at
   `src/lib/server/communityMedia.ts:144`).
   `headObject` returns `sizeBytes: result.ContentLength ?? 0`. Before Stage 2 the only size
   check was per file, and the same fallback applied. Now the post total is the only server
   check on stored size, so if `ContentLength` were ever missing that file would count as free.
   S3 always returns `ContentLength` for `HeadObject` on a stored object, so this is a defensive
   point rather than a live bug. Rejecting with `not_uploaded` when the size is unknown or 0
   would be stricter. (A real 0-byte upload can't happen through a ticket because
   `content-length-range` starts at 1.)

4. **Low: wrong message for a missing or invalid `sizeBytes`**
   `src/lib/server/communityMedia.ts:67-70`, `src/routes/(app)/community/posts/media/+server.ts:17`.
   A missing, non-number or 0 `sizeBytes` returns `too_large`, which now reads "A photo or video
   can be at most 30 MB". The same issue existed before Stage 2 with the old message. Only
   reachable by calling the API directly or with an empty file, but the message is misleading.

5. **Low (style): the megabytes constant is duplicated, and the composer hardcodes "30 MB"**
   `src/routes/(app)/community/posts/+server.ts:16`, `src/routes/(app)/community/posts/media/+server.ts:13`,
   `src/lib/components/Community/PostComposer.svelte:79`.
   `MAX_MEDIA_MEGABYTES_PER_POST = MAX_MEDIA_BYTES_PER_POST / (1024 * 1024)` is defined
   separately in both route files, and the composer writes "30 MB" by hand while importing
   `MAX_MEDIA_BYTES_PER_POST`. If the limit changes, the composer message goes stale. Exporting
   a single `MAX_MEDIA_MEGABYTES_PER_POST` (or a small `formatMegabytes` helper) from
   `src/lib/communityMedia.ts` and using it in all three places would keep them in sync.

6. **Low: tests only cover the pure helpers, not the server checks**
   `tests/unit/communityMedia.test.ts`.
   Not covered:
   - `checkMediaUploadRequest`: exactly 30 MB accepted, 30 MB + 1 rejected, 0 / negative /
     `NaN` / string sizes, a bad content type.
   - `verifyUploadedMedia` with `headObject` mocked (`vi.mock('$lib/server/storage')`):
     `too_large_total` worked out from S3 sizes, a mix of photos and videos accepted, 2+ videos
     accepted (the old `bad_mix` rule is really gone), and the `invalid` / `bad_key` /
     `not_uploaded` paths.
   - `isMediaKeyOwnedBy` (the ownership check that stops attaching other therapists' files).
   The boundary and mixing rules are the core of this stage, and right now only the summing
   helper is tested.

7. **Info: the plan's Stage 2 section is out of date with the decisions at the top**
   `docs/mixed_media_posts_plan.md:112-130`.
   That section still says to keep `maxBytesForMediaKind`, a 10 MB photo limit and the name
   `MAX_TOTAL_MEDIA_BYTES_PER_POST`. The code correctly follows the Q1 answer (no per-file limit)
   and uses the name `MAX_MEDIA_BYTES_PER_POST`. Only the doc needs updating, so future readers
   aren't confused.

8. **Info: the error message text changed, but the request and response shapes didn't**
   The ticket response is still `201 { key, url, fields }`, the create-post response is still
   `201 { post }`, and the request bodies are unchanged. Only the 400 message strings changed
   (`invalid`, the new `too_large_total`, the upload `too_large` message). The frontend
   (`src/lib/communityMediaClient.ts`) shows the server's message as is and never matches on
   the text, so nothing breaks. Note: because the composer only checks each file against
   30 MB, someone picking 4 × 10 MB files will upload all of them and only then get
   `too_large_total` from the server. The planned Stage 3 composer total check fixes this.

## Checked, no issues

- Exactly 30 MB: accepted by `checkMediaUploadRequest` (`>` rejects), by the presigned policy
  (`content-length-range` 1..max is inclusive) and by `isWithinPostMediaSizeLimit` (`<=`). The
  boundaries match.
- A single file over 30 MB can't be stored: the presigned POST caps it at 30 MB on S3's side,
  whatever the browser reports as `sizeBytes`.
- Sizes for the total come only from `HeadObject`, never from the request.
- Ownership: keys still have to match `community/posts/<therapistId>/<uuid>`, and that's checked
  before any S3 call. The same key can't be used twice in one request (duplicate check) or on two
  posts (unique index, caught as `isUniqueViolation`).
- Kind still comes from the content type S3 stored, and the presigned `eq $Content-Type`
  condition stops the type being changed at upload.
- No references left to the removed exports or the `bad_mix` code in `src/` or `tests/`.
  `CommunityMediaKind` is still used in the server module (`VerifiedMedia`).
- `rateLimit.ts` and `types/community.ts` changes are comments only and are accurate.
- `PostComposer.svelte` compile fix: the import swap is correct and the per-file 30 MB check
  matches the server. The rest (mixing still blocked, no running total) is Stage 3.
- Style: plain loops and named variables (`totalMediaBytes`, `fileSizesInBytes`), clear helper
  names, no unneeded machinery.
- `npx vitest run --project unit tests/unit/communityMedia.test.ts`: 7 passed.
  `npx svelte-check`: 0 errors, no warnings in community files.
