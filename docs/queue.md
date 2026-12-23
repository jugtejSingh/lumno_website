# Work queue

Updated 2026-12-22.

## In progress

- [ ] Login banners ("check your email" etc.) come back on refresh: read `checkEmail` /
      `emailFailed` / `therapistReady` in `afterNavigate`, then strip them with `replaceState`
      (option A, approved 2026-12-23): built + reviewed. Review found:
      BUG: on a fresh page load (e.g. become-therapist → `/login?therapistReady=1`) afterNavigate
      runs before the router has started, so `replaceState` throws in dev (unguarded in prod).
      RISK: flags start `false`, so the server HTML has no banner (flash; no banner without JS).
      Proposed fix: seed the `$state` from `page.url` + defer the strip (`queueMicrotask`).
      Nit: `bannerFlagNames` loop could be a single `if`. Waiting for you to pick

- [ ] Register with an email that already has an account says "check your email to verify"
      instead of "you already have an account" (2026-12-23): approved option A (check
      `findTherapistIdByEmail` before sign-up, show "already exists"; client emails keep the
      hidden upgrade path): built + reviewed (no bugs), waiting for your commit.
      Review nits to decide on: helper lives in `billingReferrals.ts` (odd home);
      unverified-sign-in resend is throttled to 12h (was already the case)

- [x] Debug: verification email not sent on register. Temporary `debug.signup` logs added,
      then removed (2026-12-23); you've identified the cause. Fix still to be planned.

- [ ] Delete post: shared `ConfirmDialog` + red `danger` Button variant (red only inside the
      modal), PostCard uses it, error inside the modal (approved 2026-12-23): built + reviewed, waiting for your commit.
      Review nits to decide on: `confirm-message` class is a hidden contract (fix in the group
      flow: a `message` prop?); owner-row Delete no longer says "Deleting…" 

- [ ] Group delete onto `ConfirmDialog` (red confirm button); `ConfirmDialog` wraps its
      children in its own styled message box, so callers drop the `confirm-message` class
      (option a, approved 2026-12-23): built + reviewed (no bugs; nit: `margin: 0` on the
      `.confirm-message` div does nothing). You'll commit all pending changes together later.

- [ ] Delete comment onto `ConfirmDialog`: one shared modal for the comment list, error in
      the modal, title "Delete comment" (2026-12-23): built + reviewed (no bugs), waiting for your commit

- [ ] Delete client (list + detail) onto `ConfirmDialog`, front-end only (approved
      2026-12-23): built + reviewed (no bugs); also added `aria-busy={busy}` to ConfirmDialog's
      form (the old `$lib/enhance` wrapper used to set it), waiting for your commit

## Up next

- [ ] Free trial 2 months → 1 month (referral bonuses unchanged; copy says 1 + 1 for using a
      referral + 1 for giving one, they stack): approved 2026-12-23: built + reviewed (no bugs), waiting for your commit.
      Review items to decide on: referral popup "you get a 3rd" doesn't say it comes once their
      first payment goes through; settings line 870 too long (Prettier); stale comments
      `billing.schema.ts:94` ("max 2 free months") and webhook :44 (points to missing docs/free_trial.md)

- [ ] Swap the browser `confirm()` for our own modal, one at a time (each needs a plan):
  - [ ] Delete resource: `src/lib/components/Resources/ResourceList.svelte:43` (uses fetch, not
        a form: decide then, e.g. an `onconfirm` prop)

- [ ] Community directory: wire up the profile links. Clicking a name now only shows a
      "Preview: … isn't wired up yet" toast, and which people get a link is faked
      (`src/routes/(app)/community/directory/+page.svelte:53-64`). Needs a plan.

- [ ] Community groups — Flows 5, 6 (`docs/community_groups_plan.md`). Flow 4c (cover image)
      skipped for now

## Done

- [x] Community groups — Flow 4b, delete group: backend (`940fb19`), frontend (`25f7e86`), own
      modal instead of `confirm()` (built + reviewed, **not committed yet**: still uncommitted in git)

- [x] Community groups — Flow 4a, edit group info: backend (`037b448`), frontend + save-bug fix
      (`940fb19`). 3 review nits logged in the plan
- [x] Community groups — Flow 3, group feed: backend (`9c7500b`), frontend (`78ca7b0`)
- [x] Community groups — Flow 2, join & leave: frontend (`affc404`)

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
