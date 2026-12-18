# Work queue

## In progress

- [ ] Mixed photo + video posts (up to 4 items, 30 MB total per post) + media viewer modal.
      Plan: `docs/mixed_media_posts_plan.md` (revision 2), approved
  - [x] Stages 1–3 + viewer polish committed (`b560796`). Polish plan:
        `docs/mixed_media_viewer_polish_plan.md`
  - [ ] Group C fixes from `docs/mixed_media_combined_review.md` (all of them, including tests
        and docs) — code done; review in section H of
        `docs/mixed_media_combined_review.md`, waiting for you to pick items
  - [ ] Fix H1 (arrow keys lose focus on ‹ ›). Plan: `docs/mixed_media_h1_focus_fix_plan.md`,
        waiting for your approval

- [ ] Community: what's left in posts, then groups. One list: `docs/community_whats_left.md`
      (2026-12-18). Likes and comments are built and committed; their old plan docs were deleted,
      and their open review items and "Tests for later" were moved into that file

- [ ] Clients registering as practitioners by mistake, then getting stuck on their invite.
      Brainstorm and plan: `docs/client_registers_as_therapist_plan.md`. Flows in order:
      E1, R1, R2, P1+R4+P2, P3, P4, R3
  - [x] Flows 1–3 (E1, R1, R2): committed (`277392e`, `c038fc6`, `1d87053`, `554a440`).
        E1 prod check, review item 2 and integration tests dropped for now (your call)
  - [ ] Flow 4 (P1 + R4): "Who are you?" before sign-up and first-time Google sign-in. Planned in
        section 5d. Backend + frontend written; review logged (section 7), items 1 and 2 fixed
  - [ ] Flow 5 (P2): `InvitedClientHint` under the homepage sign-up buttons. Planned in section
        5e. Frontend written; review logged (section 7)
  - [ ] Flow 6: invite page points Google-only accounts to "Continue with Google"
  - [ ] End of feature: you review every flow's findings (section 7 of the plan)
  - [ ] Tests for the whole plan, once every flow is committed (each flow's "Tests for later")

## Up next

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
