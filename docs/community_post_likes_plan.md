# Community post likes

All 4 flows built and committed. Older revisions, options and full reviews are in git history.

## Flows

| # | Flow | Commit |
| - | ---- | ------ |
| 1 | Like and unlike (form actions) | `d11e717` |
| 2 | Like count on every post | `4fea5bf` |
| 3 | Heart remembers you liked it after a reload | `fda9ff5` |
| 4 | "Who liked this" modal for the post's owner | `92fbe56`, `c5dfd1f` |

## How it works

- **Like / unlike:** `?/like` and `?/unlike` form actions on `/community`, via `setPostLike` in
  `src/lib/server/communityLikes.ts`. Checks in order: member (403) → valid id (400) → visible
  post (404) → not your own post, like only (400) → rate limit (429) → write. Both are idempotent.
- **Rate limit:** 10 likes and unlikes together per minute per therapist (`rateLimit.ts`).
- **`LikeButton.svelte`:** the heart flips at once and every tap sends a request. On failure it
  rolls back (only if no newer tap changed it) and shows a toast. No `update()` on success.
- **Count and heart:** `countLikesByPostId` in `communityLikeCounts.ts`, one grouped query
  (`count(*)::int` + `bool_or`). A snapshot from page load.
- **Likers list:** `GET /community/posts/<id>/likes?offset=…`, owner only (404 for anyone else),
  20 at a time, newest first. `PostLikesButton.svelte` replaces the Like button on your own posts.
- **Your calls:** likes from people who left the community still count. Blocks and groups aren't
  built yet (TODOs in `findVisiblePost`). No notifications. No DB changes.

## Open review items (pick which to fix)

- **A. Fix (recommended):** a repeated name between "Show more" pages crashes the likers list
  (`PostLikesButton.svelte:83`, keyed by slug). Skip slugs already shown before `push`. About 2 lines.
- **B. Fix (recommended):** a Wi-Fi drop or 504 shows raw "Failed to fetch" or a JSON parse error in
  the toast (`LikeButton.svelte:38-42`). Use `result.error.message` only when the result has a
  `status`. Correct the comments at `:30` and `:66` at the same time (the site-wide 429 doesn't
  arrive as an `error` result).
- **C. Optional, 1 line:** `community/+layout.server.ts:5-7` comment names
  `requireCommunityMember`; reword to "check membership themselves (see `setPostLike`)".
- **Later (edge case):** two fast taps at the rate limit that both fail leave the heart wrong
  until a reload.

## Plan: fix A and B (approved 2026-12-16: A1, B1; wrong comments deleted, incl. C)

Frontend only. No database or backend changes.

**A. Repeated name in the likers list**
- **A1. Skip names already shown (recommended).** Add a helper, `addNewLikers(page.likers)`,
  that skips any slug already in `likers` before `push`. About 8 lines.
  - Pro: no crash, no repeated names, no server change.
  - Con: if someone *unlikes* mid-scroll, one name can be skipped (missed, not repeated).
- **A2. Key the list by position instead of slug.** One-line change.
  - Pro: smallest change.
  - Con: the same name visibly shows twice.
- **A3. Go back to cursor paging.** About 60 lines; you already turned this down for the prototype.

**B. Raw browser error in the toast**
- **B1. Show the fallback message for every `error` result (recommended).** Delete the `error`
  branch in `readFailureMessage`. Server-side `error` results only ever say "Internal Error", so
  nothing useful is lost. The useful messages (own post, too many likes, post gone) come from
  `fail()` as `failure`, and they don't change. Also fix the two wrong comments (`:30`, `:66`).
  - Pro: removes code; no new helper.
- **B2. Use the message only when the result has a `status`.** Keeps server error text.
  - Con: a new helper, just to show "Internal Error".
- Optional: a separate "Check your connection" message when offline. Not recommended for now.

**Files:** `PostLikesButton.svelte` (A), `LikeButton.svelte` (B).

**Questions for you**
1. A1 or A2? (Recommended: A1.)
2. B1 or B2? (Recommended: B1.)
3. Do C (the 1-line comment fix in `community/+layout.server.ts`) in the same change?

## Tests for later

Blocker: the local test DB is unreachable (`tests/integration/global-setup.ts:28`).

- **Like/unlike actions:** liking twice gives one row; unliking when you never liked is fine;
  own post gives 400 (unliking your own post is allowed); deleted, hidden and missing posts give
  404 with no row written; a bad or missing `postId` gives 400; a non-member gets 403, even
  with a bad id; 429 doesn't save, and doesn't remove an existing like. Test 403/400/429 on
  `unlike` as well as `like`.
- **Rate limit:** called with the therapist id for both like and unlike; not called when an
  earlier check (403/400/404/own post) fails.
- **Count and heart:** the count matches the rows, 0 with no likes; a like or unlike shows on
  the next load; `likedByMe` is true only for your own likes.
- **Likers list:** a non-owner gets 404; a missing, deleted or hidden post gets 404; a bad id or
  offset gets 400; the owner gets 20 newest first, and `offset=20` gives the next 20.
- **`isMine`:** true on your own posts, false on everyone else's.

## Reviews

### Fix A and B review (2026-12-16)

No bugs. Checked: repeated slugs across pages are skipped; offset paging still loses no names;
`fail()` messages (own post, 429, post gone, non-member) still show; rollback and redirect
unchanged; C removed only a comment.

1. **Note (edge case, no fix for the prototype):** if 20+ people like the post while the modal is
   open, a whole page can be names already shown, so "Show more" keeps loading the same page
   until the modal is reopened. No data lost.
