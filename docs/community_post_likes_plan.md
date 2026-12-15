# Community post likes: plan (revision 4)

Revision 4 (2026-12-12): you asked to redo the work as tiny flows built one on top of the
other, instead of one big block. The backend code from revision 3 was cut back to flow 1 only.
Revisions 1–3 (the full design: private counts, the owner-only modal, cursor paging) are in
git history if we want to reuse ideas from them.

## Flows, in order

| # | Flow | Status |
| - | ---- | ------ |
| 1 | **Like and unlike** a post | Committed (`d11e717`) |
| 2 | **Like count** | Committed (`4fea5bf`) |
| 3 | **The heart remembers you liked it** after a reload | Committed (`fda9ff5`) |
| 4 | **"Who liked this" modal** for the post's owner | Backend and frontend written, reviews below |

Each flow gets its own plan section, stages, review and commit. Later flows aren't designed
yet, so nothing for them is in the code.

## Flow 1: like and unlike

### Goal

A therapist in the community can like someone else's post and unlike it. The like is saved
in `community_post_like`. Nothing else is shown yet: no count, and after a reload the heart
starts empty again (flow 3 fixes that).

### Decisions already made (from your earlier answers)

- **Endpoints:** idempotent `PUT /community/posts/<id>/like` to like and
  `DELETE /community/posts/<id>/like` to unlike. Sending either twice gives the same result.
- **Your own post:** can't be liked. The server answers 400.
- **Rate limit:** 10 likes and unlikes together per minute per therapist (was 15; changed 2026-12-15).
- **Deleted or hidden posts:** 404 for both like and unlike.
- **Blocks and groups:** not built yet. `findVisiblePost` has TODOs for both.
- **Notifications:** none.
- **Database:** no change. The table and its primary key `(post_id, therapist_id)` already
  exist.

### Stages

| Stage | What | Status |
| ----- | ---- | ------ |
| Database | Nothing to do | Skipped |
| Backend | The two endpoints | Committed (`9be633a`) |
| Frontend | The Like button sends `PUT` / `DELETE`, flips back with a toast if it fails | Written, review below |

### Backend files

| File | What it does |
| ---- | ------------ |
| `src/lib/server/communityLikes.ts` (new) | `findVisiblePost`, `likePost` (insert, does nothing if already liked), `unlikePost` (delete), `parsePostId`. |
| `src/routes/(app)/community/posts/[postId]/like/+server.ts` (new) | `PUT` and `DELETE`. Checks: community member (403) → valid id (400) → visible post (404) → not your own post, `PUT` only (400) → rate limit (429) → write. Returns `{ liked }`. |
| `src/lib/server/rateLimit.ts` | `communityLikeRatelimit`: 10 per 60 s sliding window (was 15), per therapist. |
| `tests/integration/communityLikes.test.ts` (new) | Like twice gives one row. Unlike when you never liked is fine. Own post gives 400. Deleted, hidden and missing posts give 404. A bad id gives 400. A non-member gets 403. The rate limit gives 429 without saving. |

### Frontend stage (approved 2026-12-15: option A, "basic working prototype")

- **Option A:** the heart flips straight away and every click sends `PUT`/`DELETE`. If a save
  fails, the heart and count flip back and a toast shows the server's message. There's no lock
  for clicks made while a request is still in flight.
- **Count:** the loaded count, plus or minus 1 for your own click, on the page only. It resets
  on reload.
- **Own posts:** the button still shows (`isMine` is always `false`). The server refuses with
  400 and a toast. Logged in the queue.
- **Files:**
  - `src/lib/communityLikesClient.ts` (new): `saveLike(postId, liked)`.
  - `src/routes/(app)/community/+page.svelte`: `toggleLike` now saves, and the "Likes aren't
    saved yet." note is removed.

### Follow-up: simple Facebook/Instagram-style failures (approved and written 2026-12-15)

Your answers: the limit is likes and unlikes together; an expired session goes to `/login`;
nits 3 and 4 are included; rollback option A.

**Goal:** keep option A (every tap sends a request; no "last tap wins"). On a failed save, the
heart goes back to how it was before that tap, the way Facebook and Instagram do it. Lower the
limit to 10 likes and unlikes a minute.

**Questions for you**

1. Are the 10 a minute **likes and unlikes together** (as now), or **likes only**, with unlikes
   free? Recommended: together. It's simpler, and a script flipping likes on and off is the thing
   the limit stops.
2. **Expired session** (review risk 2): send the user to `/login` the way FB/IG do, or leave it
   for now? Recommended: send them to `/login`, about 5 lines.
3. Review nits 3 and 4 (a safer way to read the error message, and the `Accept` header): fold
   them in, or leave them? Recommended: leave them. Today's endpoint never triggers them.

**Options for the rollback (review bug 1)**

- **A. Restore only if nothing changed since (recommended).** Remember what this tap sent. On
  failure, undo only if the heart still shows that value (a later tap wins).
  - Pro: a failed old request can't undo a newer tap. About 5 lines.
  - Con: if the newer tap's request also fails, its own rollback handles it.
- **B. Always restore the state from before the tap.**
  - Pro: simplest.
  - Con: a slow failed request can wipe out a newer tap. That's the same bug in a smaller form.

**Files**

| File | Change |
| ---- | ------ |
| `src/routes/(app)/community/+page.svelte` | `toggleLike` remembers what the tap sent. On failure it uses option A's rollback instead of flipping again. If you say yes to Q2, it sends the user to `/login` when the session has expired. |
| `src/lib/communityLikesClient.ts` | Only if you say yes to Q2: `redirect: 'manual'`, plus a new result, `{ ok: false, sessionExpired: true }`. |
| `src/lib/server/rateLimit.ts` | `slidingWindow(15, …)` becomes `slidingWindow(10, …)`, and its comment is updated. The tests mock the limiter, so they don't change. |

**Risks:** requests can still arrive at the server out of order (accepted with option A).
Someone tapping quickly hits the 10-a-minute limit sooner. They get a toast and the heart goes
back.

### Switch to form actions (approved 2026-12-15)

Your answers: two actions, a new `LikeButton` component, and the existing tests pointed at the actions.

**Status:** backend and frontend stages written (frontend 2026-12-15).
- Frontend change from the plan: `LikeButton` takes `postId`, `liked` and `onlikechange(liked)`
  instead of the whole `post`. Svelte warns about changing a prop you don't own
  (`ownership_invalid_mutation`), so the page keeps changing its own `posts` through
  `setLikeOnPage`, and `PostCard` and `MediaViewer` pass `onlikechange` through (it replaces `onlike`).
- Backend review's frontend items are built in: `error` results are treated like `failure`
  (rollback + toast), and there's no `update()` on success.
- The tests were pointed at the actions in the **backend** stage, because the actions are what
  they test. The endpoint itself is deleted in the frontend stage.
- Lint is clean and `npm run check` gives 0 errors. The test run stops in its global setup
  (`tests/integration/global-setup.ts:28`) before any test runs, the same "local test DB
  unreachable" problem as before.

**Goal:** liking and unliking become SvelteKit form actions on `/community`, and the
`PUT`/`DELETE` endpoint and `communityLikesClient.ts` go away. Same behaviour as now: the heart
flips at once, every tap sends a request, it rolls back with a toast on failure, and the limit is
10 a minute in total. From now on, writes are form actions unless they can't be.

**Questions for you**

1. **One action or two?** `?/like` and `?/unlike` (recommended: each is safe to repeat, like
   PUT/DELETE were), or one `?/like` with a `liked=true|false` field?
2. **Where the form lives.** Recommended: a small new `LikeButton.svelte` (a real `<form>` with
   `use:enhance`), used by both `PostCard` and `MediaViewer` in place of the `onlike` callback.
   The alternative is to keep `onlike` and have the page post to `?/like` with `fetch`, the way
   `resourceActionClient.ts` does. That's less change, but it isn't a real form and doesn't work
   without JS.
3. **The existing integration tests** call the endpoint, so they break when it's deleted.
   (a) Point the same tests at the actions (the cases stay the same; only the calls change).
   Recommended, though it does touch tests inside this flow. (b) Delete the file and move the
   cases to "Tests for later".

**Options**

- **A. Real form + `use:enhance` (recommended).** SvelteKit handles redirects (an expired
  session goes to wherever the server says), errors come from `fail()`, and it works without JS.
  - Con: by default `use:enhance` reloads the page's data after every action. We skip that
    (no `update()` on success) so the feed isn't fetched again.
- **B. `fetch('?/like')` + `deserialize`.** Matches `resourceActionClient.ts`.
  - Con: we'd still handle redirects ourselves, and it doesn't work without JS.

**Stages**

| Stage | Files | Change |
| ----- | ----- | ------ |
| Database | none | Skipped |
| Backend | `src/lib/server/communityLikes.ts` | Move the checks out of `+server.ts` into `setPostLike(therapistId, rawPostId, liked)`: member, then id, then visible post, then not your own post (like only), then the rate limit, then write. It returns `{ ok: true }` or `{ ok: false, status, message }`. |
| | `src/routes/(app)/community/+page.server.ts` | `actions = { like, unlike }`: each reads `postId` from the form, calls `setPostLike`, and returns `fail(status, { likeMessage })` on failure. |
| Frontend | `src/lib/components/Community/LikeButton.svelte` (new) | The form, with a hidden `postId` and a button that posts to `/community?/like` or `?/unlike`. In `use:enhance`: flip at once; on `failure` roll back (same rule as now) and show a toast; on `redirect` call `applyAction`; on `success` do nothing. |
| | `PostCard.svelte`, `MediaViewer.svelte` | Use `LikeButton` and drop the `onlike` prop. |
| | `community/+page.svelte` | Remove `toggleLike`, `setLikeOnPage`, the `saveLike` import and the `goto` import. |
| | `posts/[postId]/like/+server.ts`, `src/lib/communityLikesClient.ts` | Deleted. |
| | `tests/integration/communityLikes.test.ts` | Depends on Q3. |

The endpoint stays until the frontend stage, so the button keeps working between the two stages.

**Effect on open review items:** "every redirect is treated as an expired session" and "several
`goto` calls" go away, because SvelteKit follows the real redirect. The "two failed taps leave
the heart wrong" bug stays (the rollback rule doesn't change). It's still yours to pick.

**Risks:** without JS, a like reloads the page, and the heart then shows empty (flow 3). The
`LikeButton` changes `post` from its props, which works because `post` is the page's `$state`.

### Risks

- With no `likedByMe` yet, the heart starts empty after a reload, even on posts you liked.
  Clicking it then sends a like again, which does nothing harmful (the endpoint is
  idempotent). Flow 3 fixes this.

## Flow 2: like count (approved 2026-12-15)

### Goal

Every post in the feed shows its real like count from `community_post_like`, on everyone's
posts, not only the ones you tapped. Today the load always sends `likeCount: 0`
(`community/+page.server.ts:21`), so only your own taps move it.

### Questions for you

1. ~~Who sees the count?~~ Answered: every community member, on every post.
2. ~~Display?~~ Answered: keep `♥ 3`, so no frontend stage.
- Your note: liking a post you already like does nothing (already true on the server:
  `onConflictDoNothing`). A full heart means liked, an empty one unliked (flow 3).

### Options

- **A. A separate count query, merged in the load (recommended).** New
  `countLikesByPostId(postIds)`: one `select post_id, count(*) … where post_id in (…) group by
  post_id`, same pattern as `loadMediaByPostId`. Uses the primary key `(post_id, therapist_id)`.
  - Pro: no schema change, `LatestPost` and `GET /community/posts` don't change. 1 extra query.
  - Con: counts are read on every feed load (fine at 20 posts).
- **B. A count subquery inside `listLatestPosts`.**
  - Pro: no extra round trip.
  - Con: `LatestPost` grows, so `GET /community/posts` and `createPost` change too.
- **C. A stored `like_count` column on `community_post`.**
  - Pro: cheapest reads.
  - Con: needs a migration and has to be kept in sync on every like and unlike. Too much for now.

### Stages (option A)

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped (the primary key already covers counting by post) |
| Backend | `src/lib/server/communityLikeCounts.ts` (new) | `countLikesByPostId(postIds): Promise<Map<number, number>>`. Its own module so it doesn't import `rateLimit.ts` (backend review item 4). Posts with no likes aren't in the map. |
| | `src/routes/(app)/community/+page.server.ts` | The load collects the post ids, calls `countLikesByPostId`, and passes each post's count into `toFeedPost…` (0 when missing). The function name and comment change, since likes aren't empty any more. |
| Frontend | none | Skipped: the counts row already shows `♥ N`. |

### Decisions I'd make, and risks

- Likes from deleted therapists are already gone (`on delete cascade`). Blocks aren't built yet,
  so nobody's likes are hidden.
- The count is a snapshot from the page load. Other people's new likes show after a reload, not live.

### Tests for later

- The count matches the rows in `community_post_like`; a post with no likes gets 0.
- A like or unlike changes the count on the next load.

## Flow 3: the heart remembers you liked it (approved 2026-12-15: option A, no rename)

### Goal

After a reload, a post you've liked shows a full heart (♥), and one you haven't shows an empty
heart (♡). Today the load always sends `likedByMe: false` (`community/+page.server.ts:24`).
Tapping a full heart unlikes, tapping an empty one likes; liking twice still does nothing.

### Questions for you

- None. The heart already shows ♥ / ♡ from `liked`, so only the load changes. Just pick an option.

### Options

- **A. One query for the count and "liked by me" (recommended).** `countLikesByPostId` becomes
  `loadLikesByPostId(postIds, viewerTherapistId)`, returning `{ likeCount, likedByMe }` per post:
  `count(*)` plus `bool_or(therapist_id = <me>)` in the same grouped query.
  - Pro: the count and the heart always agree (fixes flow 2 review item 1). Still one query.
  - Con: the function and its file get a slightly broader job, so it's renamed.
- **B. A second query** for the viewer's own likes on these posts.
  - Pro: each query is very simple.
  - Con: an extra round trip, and the count and heart can disagree (flow 2 review item 1).

### Stages (option A)

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped (the primary key covers it) |
| Backend | `src/lib/server/communityLikeCounts.ts` | The existing `countLikesByPostId` (your call: no new function, no rename) takes `viewerTherapistId` too and returns `Map<postId, { likeCount, likedByMe }>`. Posts with no likes aren't in the map. Adds the `::int` comment (flow 2 review nit 3). |
| | `src/routes/(app)/community/+page.server.ts` | The load passes `locals.therapistId` and fills both `likeCount` and `likedByMe` (0 / false when missing). |
| Frontend | none | Skipped: `LikeButton` already shows ♥ / ♡ and picks like or unlike from `liked`. |

### Decisions I'd make, and risks

- `isMine` (your own post still shows a Like button) stays in the queue; not part of this flow.

### Tests for later

- A post you liked loads with `likedByMe: true`; others' likes don't set it for you.
- A post with no likes loads with `likeCount: 0, likedByMe: false`.

## Flow 4: "who liked this" for the post's owner (approved 2026-12-15)

### Goal

On your own posts, the Like button is replaced by a "♥ Likes" button. It opens a modal listing
who liked the post, newest first, 20 at a time with "Show more". Only the owner can see the list.

### Your answers (2026-12-15)

- One flow, not split.
- Owner only. The server answers 404 to anyone else, so it doesn't reveal the list exists.
- 20 at a time, "Show more" loads the next 20.
- People who left the community stay in the count and the list. (Their posts still showing in
  the feed is a separate item, logged in the queue.)

### Questions for you

- Answered: one simple modal; each person shows initials, name (links to their profile) and
  "2h ago". From the media viewer it opens on top, and closing it goes back to the viewer.

### Options for loading the list

- **A. `GET /community/posts/<id>/likes?offset=…` endpoint (recommended).** The modal fetches
  it when it opens and on "Show more". It's a read, not a write, so a form action doesn't fit
  (same as `GET /community/posts`).
  - Pro: the feed stays light; names are only loaded when the owner asks.
- **B. Send the names with the feed for your own posts.**
  - Con: heavier feed, no paging, and names go stale while the page is open.

**Paging (changed 2026-12-16, your call: simplest for the prototype):** "skip N" with
`?offset=20, 40, …`, not a cursor. The cursor cost ~60 extra lines for one rare case (a like
arriving mid-scroll can repeat or skip one name), which is now a later problem.

### Stages (option A)

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped. The primary key finds a post's likes; sorting a post's likes is cheap at this size. |
| Backend | `src/lib/server/communityLikeCounts.ts` | `listPostLikers(postId, offset)`: 20 likers (name, slug, liked-at), newest first, plus `hasMore`. Same file as the counts (your preference). |
| | `src/lib/types/community.ts` | `PostLiker` `{ name, slug, likedAt }` and `PostLikersPage` `{ likers, hasMore }`. |
| | `src/routes/(app)/community/posts/[postId]/likes/+server.ts` (new) | `GET`: member (403) → valid id (400) → visible post (404) → you're the author (404) → valid offset (400) → the page. |
| | `src/routes/(app)/community/+page.server.ts` | `isMine` is true when the author's slug is yours (`locals.therapist.slug`, slugs are unique), instead of always `false`. Fixes the queue item. |
| Frontend | `src/lib/components/Community/PostLikesButton.svelte` (new; was `PostLikesDialog`, one file holds the button and its modal) | Uses `Dialog`. Loads the first 20 when opened. Shows loading, an error with "Try again" (any failure, including an expired session), "No likes yet", the rows, and "Show more". |
| | `PostCard.svelte`, `MediaViewer.svelte` | On your own post, "♥ Likes" opens `PostLikesDialog` instead of showing `LikeButton`. |

### Decisions I'd make, and risks

- **Blocks (later):** `listPostLikers` will need to leave out people the owner blocked. I'll
  leave a TODO next to the one in `findVisiblePost`.
- **The count on the card is from page load.** The modal shows the live list, so the two can
  differ until a reload.

### Tests for later

- A non-owner gets 404; a missing, deleted or hidden post gets 404; a bad id gets 400.
- The owner gets 20 newest first; `offset` 20 gives the next 20; a bad offset gets 400.
- Your own posts load with `isMine: true`, everyone else's with `false`.

## Reviews

### Flow 1 frontend review (2026-12-15)

Scope: `src/lib/communityLikesClient.ts`, `src/routes/(app)/community/+page.svelte`. No problems
found with Svelte 5 reactivity (`post` is the `$state` proxy, so changes after `await` update
the card and MediaViewer), unhandled rejections (`saveLike` never throws), or reading
`error()` JSON (fetch sends `Accept: */*`, which SvelteKit answers with `{ message }`).

1. **Bug (this stage), `+page.svelte:131-132`: the rollback flips the current state instead of
   restoring the state before the click.** With overlapping requests, this leaves the heart
   out of sync with the server, which is worse than the plan's "flips back".
   - Scenario: click like (PUT in flight), click again (DELETE in flight). The PUT gets a 429,
     the DELETE succeeds. The rollback flips the heart to liked, but the server has no like.
     15/min makes a 429 easy to hit when someone clicks quickly.
   - Fix: remember the value that was sent (`const wantedLiked = post.likedByMe`). On failure,
     only roll back if `post.likedByMe === wantedLiked`, and set it to `!wantedLiked` with a
     matching count change, rather than calling `flipLikeOnPage` again.
   - Not fixed: the server can also process PUT and DELETE out of order. That's the accepted
     "no lock" risk from option A.
2. **Risk (this stage), `communityLikesClient.ts:34`: an expired session shows the generic
   "Couldn't save your like" toast.** The (app) gate in `hooks.server.ts:125` sends a 302 to
   `/login`. fetch follows it and keeps PUT/DELETE as the method, so the `/login` page answers
   405 (or HTML). The user never learns they're signed out and keeps clicking.
   - Fix: pass `redirect: 'manual'` and treat `response.type === 'opaqueredirect'` as "Your
     session expired. Please sign in again." Or check `response.redirected`.
3. **Nit (this stage), `communityLikesClient.ts:14-19`: `body.message` throws if the body is
   the JSON `null`.** It also takes a non-string `message` as-is. Neither happens with this
   endpoint today.
   - Fix: a small `isErrorBody(value)` helper that checks for an object with a string `message`.
4. **Nit (this stage), `communityLikesClient.ts:34`: no `Accept: application/json` header.**
   JSON errors currently depend on SvelteKit's content negotiation picking JSON for `*/*`.
   - Fix: add `headers: { accept: 'application/json' }` to make it explicit.
5. **Note (flow 3):** after a reload the heart starts empty, and the count would show
   loaded + 1 after a click. This is already in Risks and isn't flagged further.

### Follow-up review (2026-12-15)

Scope: the follow-up changes in `communityLikesClient.ts`, `community/+page.svelte`, `rateLimit.ts`.
Earlier findings: 2, 3, 4 are fixed. 1 is fixed for "one fails, one succeeds" but not when both
fail (item 1 below). Checked and fine: the `SaveLikeResult` narrowing (`ok`, then the
`sessionExpired` literal, leaves the `message` member); `redirect: 'manual'` gives
`type === 'opaqueredirect'`, status 0, in all current browsers; the hook's own 429 and the
endpoint's 403/400/404 come back as JSON `{ message }` because of the `Accept` header; nothing
else depends on 15 (the tests mock the limiter; `community_post_likes_backend_review.md:108` and
the old review above say 15, but they are history).

1. **Bug (this stage), `+page.svelte:133-153`: two overlapping taps that both fail leave the heart
   wrong.** Each rollback restores its own "before tap" value, and the newer tap's "before" is the
   older tap's unsaved value.
   - Scenario: heart empty, user is at the limit. Tap (PUT), tap again (DELETE); both get 429 and
     arrive in order. PUT fails: heart is empty, not "liked", so no rollback. DELETE fails: heart
     is empty as it sent, so it restores its "before", liked. Heart shows liked; the server has no
     like. Being at the limit and tapping fast is when this happens, and 10/min makes it likelier.
   - Fix: keep a per-post "last value the server confirmed" (starts at the loaded value; set it on
     each success). On failure, if the heart still shows what this tap sent, restore the confirmed
     value instead of `likedBeforeTap`. Keep it in a small named helper.
2. **Risk (this stage), `communityLikesClient.ts:61` and `+page.svelte:142-146`: every redirect is
   treated as "session expired".** `hooks.server.ts:126` sends a signed-in user with no therapist
   row to `/portal`, and `:100` sends a user with neither row to `/login/who-are-you`.
   - Scenario: a practice row is removed while the therapist is on the feed. They get "Your
     session has expired", then `/login` redirects them on (`loadLoginPage` sends signed-in users
     to `destinationFor`). No loop, but the message is wrong. Rare.
   - Fix: none needed now; or say "Please sign in again" without "expired", or do a full
     `window.location.assign('/login')` and let the server pick the destination.
3. **Nit (this stage), `+page.svelte:142-146`: several requests in flight when the session ends
   give several toasts and several `goto('/login')` calls.** The gotos replace each other, so no
   harm beyond duplicate toasts.
   - Fix: a page-level `let sendingToLogin = false` flag checked before the toast and `goto`.
4. **Nit (this stage), `+page.svelte:144`: `goto('/login')` keeps the old client state and has no
   way back to `/community`.** `/login` does not redirect signed-out users, so no loop.
   - Fix (optional): `window.location.assign('/login')` for a clean reload; a return URL only if
     `/login` gains one later.
5. **Nit (this stage), `+page.svelte:153`: rapid taps past the limit show one 429 toast per tap.**
   Accepted by option A; noted only. Could pass a toast `id` so sonner replaces instead of stacking.

### Form actions backend review (2026-12-15)

Scope: `setPostLike` in `communityLikes.ts`, the `like`/`unlike` actions in
`community/+page.server.ts`, and the retargeted `tests/integration/communityLikes.test.ts`.
Checked and fine: check order and statuses match the plan (403 → 400 id → 404 → 400 own post on
like only → 429 → write); a missing or file `postId` becomes `''` and gets 400; kit refuses
non-form bodies with 415 before the action runs; CSRF origin check is on (kit default, no `csrf`
override in `vite.config.ts`) and covers these form posts; the hook's `(app)` redirect is turned
into an action-JSON redirect by kit for `use:enhance` requests; no import cycle (`communityMembership`
and `rateLimit` don't import `communityLikes`); importing `+page.server.ts` in the test pulls in
`storage.ts`, but its S3 client is lazy, and other tests already import pages that use it;
`statusOf` can't silently pass, since a success gives 200 and every failure test asserts a 4xx,
and the success tests' `toEqual({ liked })` fails on an `ActionFailure`.

1. **Nit (this stage), `community/+layout.server.ts:5-7`: the comment says actions "must call
   `requireCommunityMember` themselves", but `setPostLike` uses `isCommunityMember` and returns a
   403 `fail()` instead of throwing.** Someone following the comment in a later action would
   throw `error(403)`, which `use:enhance` sees as `type: 'error'`, not `'failure'`.
   - Fix: reword to "must check membership themselves (e.g. `setPostLike`)".
2. **Risk (frontend stage), `+page.server.ts:42-44` and `hooks.server.ts:44-46`: some failures
   arrive as `result.type === 'error'`, not `'failure'`.** A malformed multipart body makes
   `request.formData()` throw (500), and the hook's per-IP 30/min limit throws `error(429)`.
   - Scenario: a fast tapper also loading other pages hits the hook limit; if `LikeButton` only
     rolls back on `'failure'`, the heart stays flipped with no toast.
   - Fix (frontend stage): in `LikeButton`'s enhance callback, treat `'error'` like `'failure'`
     (roll back + toast, using `result.error.message` or a generic message).
3. **Risk (frontend stage), `+page.server.ts:60`: if `LikeButton` calls `update()` (or the default
   enhance behaviour) on success, `invalidateAll` reloads the feed with `likedByMe: false`, and the
   heart empties right after a successful like.** It also re-signs every media URL per tap.
   - Fix: as the plan says, don't call `update()` on success. Flow 3 removes the visible symptom.
4. **Risk (flows 2–3), `communityLikes.ts:4-5`: `communityLikes.ts` now imports `rateLimit.ts`,
   which builds an Upstash `Redis` client from env when it loads.** Any future test or load that
   imports a read helper from here (e.g. a count or `likedByMe` query) also needs the
   `$lib/server/rateLimit` mock or Upstash env, or it logs warnings or fails.
   - Fix (when flow 2/3 adds read helpers): put them in a module that doesn't import
     `rateLimit`, or keep mocking it in those tests.
5. **Nit (this stage), `+page.server.ts:52`: `runLikeAction` has no return type.** The page's
   `ActionData` (`{ liked } | { likeMessage }`) is only inferred. An explicit
   `Promise<ActionFailure<{ likeMessage: string }> | { liked: boolean }>` makes the shape the
   frontend reads obvious, in line with the readability rule.
6. **Nit (tests for later), `communityLikes.test.ts`: the cases are the same as before, but a few
   paths are still untested:** unliking your own post (allowed), a missing `postId` field (400),
   and 429/403 on `unlike`. Add them to "Tests for later"; not a regression.
7. **Nit (this stage), `communityLikes.test.ts:51`: `statusOf(promise: unknown)` drops the
   types.** Typing it as `Promise<unknown>` (or the action's return type) would catch passing a
   non-promise by mistake.
8. **Note (frontend stage):** without JS, `likeMessage` isn't shown, because `+page.svelte`
   doesn't read the `form` prop yet. Also after a no-JS like the page reloads with an empty heart
   (already in Risks / flow 3).

### Form actions frontend review (2026-12-15)

Scope: `LikeButton.svelte` (new), `PostCard.svelte`, `MediaViewer.svelte`, `community/+page.svelte`,
deleted endpoint and `communityLikesClient.ts`. Checked against kit 2.70.3 / svelte 5.56.9.
Checked and fine: `use:enhance` reads the action URL and builds the `FormData` before the submit
callback runs (`forms.js` `handle_submit`), so the flip can't change this tap's action; with no
`update()` there's no form reset, no `invalidateAll`, no `form` prop change and no focus move;
`applyAction` on a redirect does `goto(location, { invalidateAll: true })`, and the `(app)` gate's
redirect reaches it as an action-JSON redirect; errors thrown inside the action arrive as
`{ type: 'error', status, error: { message } }`; `liked` compiles to a live `$$props` getter, so the
rollback check reads the current value (even after MediaViewer closes mid-request); hidden `postId`,
`aria-pressed` ("true"/"false") and `class:liked` are right; the like form's `flex: 1` matches the
Comment button's, and MediaViewer has no leftover `.actions button` selectors; the hidden input
isn't in MediaViewer's focus trap; eslint and svelte-check are clean for these files; no
references to `onlike`, `toggleLike`, `saveLike`, `communityLikesClient` or the endpoint remain in
`src/` or `tests/` (only history in this doc). No `paths.base` is set, so the absolute
`/community?/like` is fine; nothing outside `/community` renders the button today.

1. **Risk (this stage), `LikeButton.svelte:38-43`: browser-side errors reach the toast as raw
   text.** When `fetch` throws or the reply isn't JSON, `forms.js` sets `{ type: 'error', error }`
   with the JS error itself and no `status`.
   - Scenario: Wi-Fi drops → toast "Failed to fetch" (Chrome) / "Load failed" (Safari). A Vercel
     504 HTML page → "Unexpected token '<', "<!DOCTYPE "... is not valid JSON".
   - Fix: a small `isErrorFromServer(result)` helper (`typeof result.status === 'number'`); use
     `result.error.message` only then, else the fallback message.
2. **Nit (this stage), `LikeButton.svelte:29-30` and `:66`: the comments say the site-wide rate
   limit arrives as an `error` result. It doesn't.** The hook throws `error(429)` inside `handle`,
   so kit answers with plain `{ message }` JSON (`respond.js:427` → `handle_fatal_error`), not an
   action result. `deserialize` gives an object with no `type`. The code still rolls back and shows
   the fallback toast, but only because anything not `success`/`redirect` falls through. (The
   backend review's item 2 had the same wrong premise for the hook limit.)
   - Scenario: a user at the per-IP limit sees "Couldn't save your like" instead of "Too many
     requests…". Someone later rewriting this as a `switch` on `result.type` with no default would
     drop the rollback for this case.
   - Fix: correct both comments and add one saying the fall-through is on purpose; optionally read a
     top-level `message` in a named helper when `type` is missing.
3. **Risk (this stage, not in the stage's plan), no-JS failures show nothing.** A no-JS POST that
   fails (own post 400, 429, 404) renders the feed with a 4xx status and no message, because
   `+page.svelte` doesn't read `form.likeMessage` (backend review note 8, still open). The URL also
   stays `/community?/like`, so a browser refresh asks to resend the form (harmless: idempotent).
   - Fix: read `form?.likeMessage` in `+page.svelte` and show it as a banner, if no-JS matters now.
     The empty heart after a no-JS like is flow 3.
4. **Nit (this stage), `PostCard.svelte:254`: a blank line left before `</style>`** where the
   `.actions button.liked` rule was removed. `prettier --check` now fails on this file (HEAD passed).
   - Fix: delete the blank line (`npx prettier --write` on the file).
5. **Nit (this stage, docs), this plan is stale in places.** Line 166 says remove `setLikeOnPage`
   (the status note explains why it stayed, fine), but Risks line 176-177 still says "`LikeButton`
   changes `post` from its props", and Flow 1's Decisions (line 30-31), stage table (line 46) and
   Backend files (line 53) still describe the `PUT`/`DELETE` endpoint and `+server.ts`.
   - Fix: update those lines to the form actions, or mark them as replaced by "Switch to form actions".

### Flow 2 backend review (2026-12-15)

Scope: `communityLikeCounts.ts` (new), the load in `community/+page.server.ts`. No bugs.
Checked and fine: `count(*)::int` comes back as a JS number; map keys match post ids
(`mode: 'number'`); empty `postIds` returns early; `groupBy` is valid; the primary key covers the
query (no migration); deleted and hidden posts are already left out; no `rateLimit` import.

1. **Risk (flow 3), `+page.server.ts:40`: the count and `likedByMe` will come from two separate
   queries.** If you like a post in another tab between the two reads, you get a full heart with a
   count that doesn't include your like. Very rare, and a reload fixes it.
   - Fix (flow 3): read `likedByMe` in the same grouped query
     (`bool_or(therapist_id = $me)` next to `count(*)`).
2. **Risk (flow 4), `communityLikeCounts.ts:18-25`: every like row is counted, whoever made it.**
   If flow 4's "who liked this" list leaves people out (therapists who left the community, blocked
   users later), `♥ N` won't match the number of names.
   - Fix (flow 4): one rule for which likes count, used in both places.
   - Question for flow 4: should likes from therapists who lost community membership still
     count? Today they do.
3. **Nit (this stage), `communityLikeCounts.ts:21`: `sql<number>` is only a type label.** If
   `::int` is ever removed, the driver returns a string, and `likeCount += 1` would give `"31"`.
   - Fix: a comment saying `::int` is needed.

### Flow 3 backend review (2026-12-15)

Scope: `countLikesByPostId` (now also `likedByMe`) and the load in `community/+page.server.ts`.
No bugs or risks. Checked and fine: `bool_or` comes back as a JS boolean and is never null; the
viewer id is a bound parameter; `locals.therapistId` is always set here (hook + `parent()`);
`NO_LIKES` is copied, never changed; `likedByMe: true` always comes with a count of 1 or more, so
the count can't go negative; after a reload, a tap on ♥ unlikes (−1) and on ♡ likes (+1).

1. **Nit (this stage, docs), Flow 3 "Options" above: option A still says the function becomes
   `loadLikesByPostId` and is renamed.** That's out of date; you kept `countLikesByPostId`.
   - Fix: reword option A and drop the rename con.
2. **Note (no fix needed now), `community/+page.svelte:22`: `posts` is copied from `data.posts`
   once.** If something later reloads the page's data while it's open, new counts and hearts
   won't show. Nothing on `/community` does that today.
   - Fix (only if a reload is added later): copy `posts` again when `data.posts` changes.

### Flow 4 backend review (2026-12-15)

Scope: `parseLikersCursor` and `listPostLikers` in `communityLikeCounts.ts`, the new types, the
new `posts/[postId]/likes/+server.ts`, `isMine` in `community/+page.server.ts`. Checked and fine:
the `(time, slug) <` comparison matches `ORDER BY … DESC`; the cursor time round-trips exactly
(microseconds, UTC); 20 likes exactly → no next page; check order leaks nothing (a non-owner
with a bad cursor still gets 404); slugs are random UUIDs that never change, so `isMine` is safe
and the cursor shows nothing private; `locals.therapist` is always set; no `rateLimit` import.

1. **Bug (this stage), `communityLikeCounts.ts:79`: some impossible dates pass the cursor check
   and give a 500 instead of 400.** Node's `Date.parse` rolls `2026-02-30…` forward to Mar 2, and
   accepts year 0; Postgres refuses both. Only the owner can hit it, by editing the URL by hand.
   - Fix: a helper `isRealCursorTime(text)` that checks the parsed date's ISO text starts with the
     same `YYYY-MM-DDTHH:MM:SS`, and the year is at least 1.
2. **Note (no fix):** if someone unlikes and likes again while the owner is paging, they move above
   the cursor and won't show on later pages. Nobody is shown twice. Every cursor list works this way.
- **Update 2026-12-16:** paging switched to `offset`, so items 1 and 2 no longer apply (the
  cursor code is gone). Item 3 still stands.

3. **Risk (frontend stage), `hooks.server.ts:126`: an expired session gets a 302 to `/login`.**
   `fetch` follows it to the HTML login page (200), so `res.json()` throws.
   - Fix (in `PostLikesDialog`): `redirect: 'manual'` or check `response.redirected`, and catch a
     bad JSON body so it shows the "Try again" error.

### Flow 4 backend re-review, offset paging (2026-12-16)

No bugs or security issues. Checked: owner-only 404 and check order; `parseOffset` refuses
negatives, decimals, `1e3` and empty values (400), and a huge offset just gives an empty page;
21 rows → `hasMore`; only name, slug and liked-at are sent; slug comparison equals id comparison
(slugs unique, not null); no cursor code left in `src`.

### Flow 4 frontend review (2026-12-16)

Scope: `PostLikesButton.svelte` (new), the `isMine` switch in `PostCard.svelte` and
`MediaViewer.svelte`. Checked and fine: the modal shows above the media viewer; clicking its
background closes only the modal; `likers.push` on `$state` is reactive; an expired session shows
"Try again" (covers backend review item 3); no XSS; the actions row lines up.

1. **Bug (this stage), `MediaViewer.svelte:263-266`: Escape with the likes modal open closes the
   viewer too**, not just the modal. `Dialog` doesn't handle Escape, so the viewer's window
   listener does.
   - Fix: while open, `PostLikesButton` adds a `<svelte:window onkeydowncapture>` that closes the
     modal on Escape and stops the key reaching the viewer.
2. **Risk (this stage), `MediaViewer.svelte:268-281`: with the modal open, arrows still change the
   photo behind it, and Tab moves through the viewer's buttons too.** Clumsy, not broken.
   - Fix: the same capture listener swallows the arrow keys.
3. **Risk (this stage), `PostLikesButton.svelte:61`: a repeated name crashes the list, not just
   repeats it.** If someone likes between "Show more" clicks, the next page repeats a slug, and
   Svelte throws on the duplicate `{#each}` key, so the list stops rendering.
   - Fix: skip likers whose slug is already shown before `push`, or key the `{#each}` by index.
4. **Nit, `PostLikesButton.svelte:66`: shows "2h", the agreed design said "2h ago".** Matches
   the feed's post times, so maybe keep it.
