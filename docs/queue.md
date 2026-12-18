# Work queue

Updated 2026-12-18.

## In progress

- [ ] Edit your own post (`docs/community_edit_post_plan.md`):
  - [x] Database: skipped (`edited_at` already exists on `community_post`)
  - [ ] Backend: written, waiting for review
  - [ ] Frontend: next after backend review

## Up next

(nothing)

## Done

- [x] Delete your own post: hard delete + S3 media cleanup, `deletePost` action, and `PostCard`
      Delete button (plan doc deleted)

- [x] Clients registering as practitioners by mistake: flows 1–6 (E1, R1, R2, "Who are you?",
      homepage hint, Google line on the invite page). P3, P4, R3, the end-of-feature review and
      its tests dropped (your call, 18 Dec)
- [x] Mixed photo + video posts and the media viewer: stages 1–3, viewer polish, Group C review
      fixes and the H1 arrow-focus fix (`b560796`, `9999a62`, `f06e2cc`). Plan docs deleted
      (`2527307`); open follow-ups moved to `docs/community_whats_left.md`
- [x] Community likes (all 4 flows) and comments (write, delete, replies, edit, "Show more")
