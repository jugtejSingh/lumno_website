# Work queue

## In progress

- [ ] Mixed photo + video posts (up to 4 items, 30 MB total per post) + media viewer modal.
      Plan: `docs/mixed_media_posts_plan.md` (revision 2), approved
  - [x] Stage 1: database (drop the one-video-per-post index) — committed (644166d); the 0014
        migration SQL + snapshot still need adding to git
  - [ ] Stage 2: backend — code done, waiting for your commit (review findings moved to
        "Up next", to look at after Stage 3)
  - [ ] Stage 3: frontend (composer, video tiles, MediaViewer modal)

## Up next

- [ ] Go through the remaining Stage 2 review findings in `docs/mixed_media_stage2_review.md`
      after Stage 3 (finding 1 is the copy fix below; still open: 3 missing size counts as 0,
      4 misleading size error, 5 "30 MB" defined in three places, 6 test gaps, 7 plan doc out of
      date; also the optional `MAX_MEDIA_BYTES_PER_FILE` rename for readability)
- [ ] Mixed media follow-up: copy uploads to a locked final location when a post is created
      (Stage 2 review finding 1), after Stage 3. See section 6 of `docs/mixed_media_posts_plan.md`
- [ ] Mixed media follow-up: when a post is refused (over 30 MB, wrong type, missing file, …),
      delete that request's uploaded files from Supabase, since no post will ever use them. Do it
      together with the copy fix. See section 6 of `docs/mixed_media_posts_plan.md`
- [ ] Client resources upload has the same reusable-upload-pass gap (a file can be swapped
      within 5 minutes of upload). Look at it after the mixed media follow-up

## Done

- [x] Rewrite global `~/.claude/CLAUDE.md` with the new workflow (plan: `docs/claude_md_workflow_plan.md`)
- [x] Block `.env` reads in `~/.claude/settings.json`
