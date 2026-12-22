# Work queue

Updated 2026-12-21.

## In progress

- [ ] Community groups — Flow 2 (`docs/community_groups_plan.md`):
  - [x] Database: skipped (migration `0010_community_groups.sql` already exists)
  - [x] Backend: approved
  - [x] Frontend: committed (`affc404`)
- [ ] Community groups — Flow 3, group feed (`docs/community_groups_plan.md`):
  - [x] Database: skipped
  - [x] Backend: committed (`9c7500b`)
  - [x] Frontend: committed (`78ca7b0`)
- [ ] Community groups — Flow 4a, edit group info (`docs/community_groups_plan.md`):
  - [x] Database: nothing needed for 4a–4c (columns exist in `0010`)
  - [x] Backend: committed (`037b448`)
  - [ ] Frontend: written + reviewed (bug fixed, 3 nits logged), waiting for your review/commit

- [ ] Community groups — Flow 4b, delete group (`docs/community_groups_plan.md`):
  - [x] Database: nothing needed
  - [ ] Backend: written + reviewed (2 nits logged), waiting for your review/commit
  - [ ] Frontend

## Up next

- [ ] Community groups — Flows 4c, 5, 6 (`docs/community_groups_plan.md`, schema in `docs/community_groups_schema.md`)

## Done

- [x] Community groups — Flow 1: scrollable `GroupsCard` on `/community`, `/community/groups`
      directory (`Your groups` + `Explore groups`), `CreateGroupDialog` modal, and
      `/community/g/[slug]` shell (`docs/community_groups_plan.md`)

- [x] Community post known problems: NUL check on post create, `/community/media/<id>` permanent
      redirect route, locked `community/final/...` media copies, and real S3/Supabase upload error
      messages
- [x] Edit your own post: `editPost` action, inline edit in `PostCard`, and `edited` indicator
      (plan doc deleted)
- [x] Delete your own post: hard delete + S3 media cleanup, `deletePost` action, and `PostCard`
      Delete button (plan doc deleted)

- [x] Clients registering as practitioners by mistake: flows 1–6 (E1, R1, R2, "Who are you?",
      homepage hint, Google line on the invite page). P3, P4, R3, the end-of-feature review and
      its tests dropped (your call, 18 Dec)
- [x] Mixed photo + video posts and the media viewer: stages 1–3, viewer polish, Group C review
      fixes and the H1 arrow-focus fix (`b560796`, `9999a62`, `f06e2cc`). Plan docs deleted
      (`2527307`); open follow-ups moved to `docs/community_whats_left.md`
- [x] Community likes (all 4 flows) and comments (write, delete, replies, edit, "Show more")
