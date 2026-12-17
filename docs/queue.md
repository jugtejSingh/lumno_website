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

- [ ] Community post comments. Plan: `docs/community_post_comments_plan.md`. 5 flows (comment
      likes, notifications and count dropped for now)
  - [x] Flow 1: write a comment and see the post's comments. Committed (`32371b6`)
  - [x] Flow 2: delete your own comment (hard delete). Committed (`a3b9be2`, `90b062b`)
  - [x] Flow 3: replies, one level. Committed (`0346e06`); reviews logged in the plan (1 bug: delete warning can miss replies)
  - [ ] Flow 4: "Show more" for posts with many comments. Approved (option B + parent index, all three stages). Database written (migration `0015`, you run it; review: no bugs). Backend and frontend written, reviews logged in the plan (no bugs; 1 risk, 4 nits). Paging cut to `beforeId` only (your call, 2026-12-17). Whole-change review logged in the plan (no bugs; 1 risk, 2 nits); risk 1 and nit 2 fixed. Run migration `0015_community_comment_indexes`, then ready for you to try and commit
  - [x] Flow 5: edit your own comment (before flow 4). Committed (`72d0b35`, `5343741`); reviews logged in the plan (no bugs; 1 risk, 4 nits)

- [ ] Community post likes. All 4 flows built and committed (last: `92fbe56`, `c5dfd1f`).
      Plan: `docs/community_post_likes_plan.md`. **Next: steps 1 and 2 below.**
  - [x] Flow 1: like and unlike (form actions, `LikeButton`). Committed (`d11e717`)
  - [x] Flow 2: like count on everyone's posts. Committed (`4fea5bf`)
  - [x] Flow 3: the heart remembers you liked it after a reload. Committed (`fda9ff5`)
  - [x] Flow 4: "who liked this" modal for the owner, real `isMine`. Committed (`92fbe56`,
        `c5dfd1f`, incl. the Escape/arrow-key fix)
  - [ ] **Step 1: fix A and B.** A1 + B1 written, C comment deleted; review: no bugs (logged in plan). Ready for you to commit. A (repeated name
        crashes the likers list) and B (raw "Failed to fetch" toast) recommended, C optional
  - [ ] **Step 2: tests**, their own plan and commit, from "Tests for later" in the plan.
        Blocker: the local test DB is unreachable (`tests/integration/global-setup.ts:28`)

- [ ] Clients registering as practitioners by mistake, then getting stuck on their invite.
      Brainstorm and plan: `docs/client_registers_as_therapist_plan.md`. Flows in order:
      E1, R1, R2, P1+R4+P2, P3, P4, R3
  - [x] Flow 1 (E1): every email is lowercase, so invites match accounts (the capital-letter bug).
        Done. Prod check, review item 2 and integration tests dropped for now (your call)
    - [x] Database: skipped (no migration, by your choice)
    - [x] Backend: committed (`277392e`)
    - [x] Frontend: `autocapitalize="off"` + `autocorrect="off"` on the "Add client" email box,
          committed (`c038fc6`)
  - [x] Flow 2 (R1): an unverified same-email account can accept the invite. Committed
        (`1d87053`); review logged in section 7 of the plan for your end-of-feature review
  - [x] Flow 3 (R2): logged in with a different email → logged out automatically.
        Committed (`554a440`)
    - [x] Database: skipped (no change)
    - [x] Backend: `load` logs out a different-email session. Written; review logged (section 7)
    - [x] Frontend: "Wrong account" screen removed. Written; review logged (section 7)
  - [ ] Flow 4 (P1 + R4, P2): "Who are you?" before sign-up and first-time Google sign-in, plus
        homepage wording. Planned in section 5d, approved (all recommendations, plus the two
        Log in tab changes). P2 split out as its own flow
    - [x] Database: skipped (no change)
    - [x] Backend: callback, `/login/who-are-you` server, email/Google login, hooks, layout
          `pending_plan`. Written; review logged (section 7); review items 1 and 2
          fixed, destination helpers simplified
    - [x] Frontend: "Who are you?" cards on `/login` and the new page, `?as=practitioner`,
          client-login banner, Google `from` field. Written; review logged (section 7)
  - [ ] Flow 5 (P2): homepage wording for invited clients. Planned in section 5e, approved
    - [x] Database and backend: skipped (no change)
    - [x] Frontend: `InvitedClientHint` line under the three homepage sign-up buttons. Written;
          review logged (section 7)
  - [ ] Flow 6: invite page points Google-only accounts to "Continue with Google"
  - [ ] End of feature: you review every flow's findings (section 7 of the plan)
  - [ ] Tests for the whole plan, once every flow is committed (each flow's "Tests for later")

## Up next

- [ ] Community posts: a body with a NUL character (`\u0000`) probably gives a 500 when saved
      (found in the comments flow 1 backend review). Check and refuse it with 400
- [ ] Community: liking a comment. Dropped from comments for now (2026-12-16); the
      `community_comment_like` table already exists
- [ ] Community: when someone leaves the community (turns it off in Settings), hide their posts
      (and comments, once built) from the feed. Their likes stay (your call, 2026-12-15). Today
      `listLatestPosts` still shows their posts
- [ ] "Add client" doesn't check the email's format on the server, only that it isn't empty
      (`src/routes/(app)/clients/+page.server.ts`). Found in the E1 review (item 8)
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

- [x] Likes: your own posts showed a Like button (`isMine` always `false`). Fixed in likes flow 4
- [x] Rewrite global `~/.claude/CLAUDE.md` with the new workflow (plan: `docs/claude_md_workflow_plan.md`)
- [x] Block `.env` reads in `~/.claude/settings.json`
- [x] Global `~/.claude/CLAUDE.md`: added "One tiny flow at a time"
- [x] Global `~/.claude/CLAUDE.md`: no half-done features ship, so don't flag gaps a later flow fills
- [x] Global `~/.claude/CLAUDE.md`: "Simplest version first" (prototype; edge cases are later)
