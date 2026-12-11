# Work queue

## In progress

- [ ] Mixed photo + video posts (up to 4 items, 30 MB total per post) + media viewer modal.
      Plan: `docs/mixed_media_posts_plan.md` (revision 2), approved
  - [x] Stage 1: database (drop the one-video-per-post index) — committed
  - [x] Stage 2: backend — committed (review findings moved to "Up next")
  - [ ] Stage 3: frontend (composer, video tiles, MediaViewer modal) — code done, waiting for
        your review
  - [ ] Combined Stage 1 + 2 + 3 review: `docs/mixed_media_combined_review.md`. Waiting for
        you to pick which items to fix
        (A tested in Chrome: S3-2 and S3-3 reproduced, S3-1 not)
  - [ ] Viewer polish: media area takes the media's shape (min/max size), small icon-only
        sound button, sound doesn't carry over, fixes A2 + A3. Plan:
        `docs/mixed_media_viewer_polish_plan.md`, code done, checked in Chrome; review in section G of
        `docs/mixed_media_combined_review.md`. G1, G2, G5, G6, G7, G10 and G13 fixed; the rest are
        left as they are

## Up next

- [ ] Mixed media follow-up: copy uploads to a locked final location when a post is created
      (Stage 2 review finding 1), after Stage 3. See section 6 of `docs/mixed_media_posts_plan.md`
- [ ] Mixed media follow-up: when a post is refused (over 30 MB, wrong type, missing file, …),
      delete that request's uploaded files from Supabase, since no post will ever use them. Do it
      together with the copy fix. See section 6 of `docs/mixed_media_posts_plan.md`
- [ ] Show Supabase's real upload error instead of "The file couldn't be uploaded" (e.g. 413 →
      "This file is bigger than storage allows"). In `uploadToS3`, `src/lib/resourceActionClient.ts`,
      shared with client resources
- [ ] Watch: large video uploads on slow phone connections. Supabase recommends resumable
      uploads above ~6 MB; switch only if standard uploads prove unreliable
- [ ] Media links expire after 1 hour (`signedUrl` in `storage.ts`), so a feed left open longer
      shows blank photos and videos. You're looking into how to handle it; my suggestion is a
      permanent `/community/media/<id>` route that redirects to a fresh signed link
- [ ] Client resources upload has the same reusable-upload-pass gap (a file can be swapped
      within 5 minutes of upload). Look at it after the mixed media follow-up

## Done

- [x] Rewrite global `~/.claude/CLAUDE.md` with the new workflow (plan: `docs/claude_md_workflow_plan.md`)
- [x] Block `.env` reads in `~/.claude/settings.json`
