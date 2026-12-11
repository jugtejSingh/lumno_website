# Work queue

## In progress

- [ ] Mixed photo + video posts (up to 4 items, 30 MB total per post) + media viewer modal.
      Plan: `docs/mixed_media_posts_plan.md` (revision 2), approved
  - [x] Stage 1: database (drop the one-video-per-post index) — committed
  - [x] Stage 2: backend — committed (review findings moved to "Up next")
  - [x] Stage 3: frontend (composer, video tiles, MediaViewer modal), committed
  - [x] Viewer polish (media-shaped area, built-in speaker button, A2/A3, G fixes), committed
        (`b560796`). Plan: `docs/mixed_media_viewer_polish_plan.md`
  - [ ] Group C fixes from `docs/mixed_media_combined_review.md` (all of them, including tests
        and docs) — code done; review in section H of
        `docs/mixed_media_combined_review.md`, waiting for you to pick items
  - [ ] Fix H1 (arrow keys lose focus on ‹ ›). Plan: `docs/mixed_media_h1_focus_fix_plan.md`,
        waiting for your approval

- [ ] Community post likes: like / unlike saved to the database. You can't like your own post;
      there, the button opens an owner-only "who liked this" modal.
      Plan: `docs/community_post_likes_plan.md` (revision 3), questions answered, waiting for
      your approval to start the backend
  - [x] Stage 1: database (skipped, no change needed)
  - [ ] Stage 2: backend (like/unlike endpoints, owner-only likes list, real counts in the feed)
  - [ ] Stage 3: frontend (wire the Like button, likes modal, remove "not saved yet" note)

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
