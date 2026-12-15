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

- [ ] Community post likes, built as 4 tiny flows, one at a time.
      Plan: `docs/community_post_likes_plan.md` (revision 4)
  - [ ] Flow 1: like and unlike
    - [x] Database: skipped (no change needed)
    - [x] Backend: committed (`9be633a`). Review items in
          `docs/community_post_likes_backend_review.md` still to pick; integration tests not
          run yet (local test DB unreachable)
    - [ ] Frontend: the Like button saves likes (option A). Written; review logged in the plan
          ("Reviews" → "Flow 1 frontend review"): 1 bug, 1 risk, 2 nits, none fixed yet
    - [ ] Follow-up: FB/IG-style rollback, expired session → `/login`, review nits 3 and 4,
          10/min limit. Written; review logged in the plan ("Follow-up review"): 1 bug,
          1 risk, 3 nits, none fixed yet
    - [ ] Switch likes to form actions (endpoint + browser client removed). Approved
      - [ ] Backend: `setPostLike` + `like`/`unlike` actions, tests pointed at the actions.
            Written; review logged in the plan ("Form actions backend review"): no bugs,
            2 risks for the frontend stage, 1 for flows 2–3, 4 nits
      - [ ] Frontend: `LikeButton` with `use:enhance`; endpoint and `communityLikesClient.ts`
            deleted. Written; review logged in the plan ("Form actions frontend review"):
            no bugs, 2 risks, 3 nits. Nit 4 (prettier) fixed; no-JS, item 3 (site-wide limit toast) and doc items dropped (your call)
  - [x] Flow 2: like count on everyone's posts. Committed (`4fea5bf`)
  - [x] Flow 3: the heart remembers you liked it after a reload. Committed (`fda9ff5`)
  - [ ] Flow 4: "who liked this" modal for the owner (one flow, also fixes `isMine`). Approved
    - [x] Database: skipped
    - [ ] Backend: `listPostLikers`, `GET /community/posts/<id>/likes`, real `isMine`. Written; switched to simple `?offset=` paging
          (your call); re-review: no bugs. Old review item 3 is for the frontend
    - [ ] Frontend: `PostLikesButton` (button + modal), "♥ Likes" on your own posts. Written;
          review logged in the plan ("Flow 4 frontend review"): 1 bug, 2 risks, 1 nit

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

- [ ] Community: when someone leaves the community (turns it off in Settings), hide their posts
      (and comments, once built) from the feed. Their likes stay (your call, 2026-12-15). Today
      `listLatestPosts` still shows their posts
- [ ] Likes: your own posts show a Like button, because `isMine` is always `false` in
      `src/routes/(app)/community/+page.server.ts`. Clicking it gets a 400 and a toast. Fix by
      sending the real `isMine` from the load (or, on the page, compare the author's slug with yours)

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

- [x] Rewrite global `~/.claude/CLAUDE.md` with the new workflow (plan: `docs/claude_md_workflow_plan.md`)
- [x] Block `.env` reads in `~/.claude/settings.json`
- [x] Global `~/.claude/CLAUDE.md`: added "One tiny flow at a time"
- [x] Global `~/.claude/CLAUDE.md`: no half-done features ship, so don't flag gaps a later flow fills
- [x] Global `~/.claude/CLAUDE.md`: "Simplest version first" (prototype; edge cases are later)
