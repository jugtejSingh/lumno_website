# Community post likes, flow 1 backend: review

Reviewed (uncommitted): `src/lib/server/communityLikes.ts`,
`src/routes/(app)/community/posts/[postId]/like/+server.ts`, the new `communityLikeRatelimit`
in `src/lib/server/rateLimit.ts`, and `tests/integration/communityLikes.test.ts`, against
`docs/community_post_likes_plan.md` revision 4, "Flow 1".

**Nothing serious found.** No bugs or authorization gaps. The check order matches the plan
(member 403, then id 400, then visible post 404, then own post 400 on PUT only, then rate limit 429,
then write). Both endpoints are idempotent: the insert uses `ON CONFLICT DO NOTHING` on the
`(post_id, therapist_id)` primary key, and the delete is a plain filtered delete.
Requests that aren't signed in, or come from someone with no therapist row, are already
caught by the `(app)` gate in `hooks.server.ts`, so `locals.therapistId!` is safe (other
`(app)` endpoints do the same). CSRF isn't a concern: a cross-site page can't send PUT or DELETE
without a CORS preflight. `npm run check` gives 0 errors (the 8 warnings are in files outside
this stage) and `npx eslint` on the four files is clean.

I read the integration tests closely and expect them to pass. They match the schema
(`community_post` only needs `therapistId` and `body`), the helpers (`mkTherapist` creates a
settings row with `referralVisible` false by default, so the outsider really is a non-member),
and the mocking pattern already used in `phoneVerification.test.ts`. The items below are gaps
and small points only.

## Findings

1. **risk: the tests never call DELETE for the 403, 400 and 429 cases**
   `tests/integration/communityLikes.test.ts:120-144`
   The non-member, bad id and rate limit tests only call `PUT`. `DELETE` is only tested for
   "never liked" and "hidden post".
   Failure scenario: someone later edits `DELETE` and drops `requireCommunityMember` or
   `enforceLikeRateLimit` (for example, thinking "unlike is harmless"). Then a non-member can
   unlike posts, or a script can unlike without limit, and every test still passes.
   Suggested fix: in each of those three tests, also send `likeRoute.DELETE(...)` and check
   that it gives the same status. In the 429 case, also check that an existing like row is
   **not** removed.

2. **risk: nothing checks that the rate limit is shared, keyed by therapist, and only used after the other checks**
   `tests/integration/communityLikes.test.ts:136-144`, `+server.ts:50` and `+server.ts:64`
   The plan says likes and unlikes share one limit per therapist, and the limit runs only
   after the 400/404 checks. The mock is never checked for what it was called with, or
   whether it was called.
   Failure scenarios: (a) someone moves `enforceLikeRateLimit` above `loadPostFromUrl`, so
   clicking a deleted post uses up the minute's likes; (b) someone keys the limiter by
   `${therapistId}:${postId}` or gives unlike its own limiter, so "15 per minute in total" no longer holds.
   No test would fail in either case.
   Suggested fix: in the success tests, check `expect(likeLimit).toHaveBeenCalledWith(liker.id)`
   for both PUT and DELETE. In the own-post, 404, 400 and 403 tests, check
   `expect(likeLimit).not.toHaveBeenCalled()`.

3. **nit: no test for the check order between 403 and 400/404**
   `tests/integration/communityLikes.test.ts:128-134`
   The plan says the member check comes first. Nothing tests a non-member sending a bad or
   missing post id.
   Failure scenario: someone moves `requireCommunityMember` below `loadPostFromUrl`. A
   non-member could then tell which post ids exist (404 vs 403), and the tests would still pass.
   Suggested fix: add `expect(await statusOf(likeRoute.PUT(likeEvent(outsider.id, 999999)))).toBe(403)`
   and the same with `'abc'`.

4. **nit: deleted posts are only tested with PUT, and the like row isn't checked on 404**
   `tests/integration/communityLikes.test.ts:100-118`
   DELETE is tested on the hidden post but not on the deleted one. None of the 404 cases checks
   that no row was written.
   Failure scenario: small. It would only matter if the two checks in `findVisiblePost` were
   split up later.
   Suggested fix: add `DELETE` on `deletedPostId`, and check `countLikeRows(...)` is 0 after
   the PUTs.

5. **nit: a like row survives when the post is hidden or deleted later, and unlike then gives 404**
   `src/routes/(app)/community/posts/[postId]/like/+server.ts:62`
   This is what the plan asks for ("404 for both like and unlike"), so it isn't a bug. But it means
   that once a liked post is hidden by a moderator, the row stays and the liker can't remove it.
   Failure scenario: a moderator un-hides the post later, and the old like is still counted
   (this matters once flow 2/3 show counts). It's probably correct, but worth a deliberate decision.
   Suggested fix: none needed now. Decide on it when counts are built.

6. **nit: if the author's account is deleted between the post check and the insert, the request gives 500**
   `src/lib/server/communityLikes.ts:36-38`
   `findVisiblePost` and `likePost` are two separate statements. Posts are only ever
   soft-deleted, but `community_post.therapist_id` has `ON DELETE CASCADE`. If a therapist's
   account is deleted in the gap between the two statements, the insert fails with a foreign key
   error and the request gives 500 instead of 404.
   Failure scenario: very unlikely (it needs an account deletion within milliseconds of the
   like). It would show up in Sentry as one 500 error.
   Suggested fix: probably leave it. If you want it closed, catch the foreign key violation
   (code `23503`), the same way `isUniqueViolation` is used elsewhere, and send a 404.

7. **nit: the 429 message talks about liking, but unlike shares the limit**
   `src/routes/(app)/community/posts/[postId]/like/+server.ts:35`
   Someone who hits the limit while unliking sees "You're liking posts too quickly."
   Suggested fix: use a neutral message, for example "You're doing that too quickly. Please
   wait a minute and try again."

8. **nit: `onConflictDoNothing()` has no conflict target**
   `src/lib/server/communityLikes.ts:37`
   It works, because the primary key is the only unique constraint on the table. But with no
   target it would also silently swallow conflicts on any unique index added later.
   Suggested fix: write `.onConflictDoNothing({ target: [communityPostLike.postId, communityPostLike.therapistId] })`
   so it's clear which conflict is expected.

9. **nit: `parsePostId` accepts leading zeros**
   `src/lib/server/communityLikes.ts:50-60`
   `'007'` is read as post 7. This is harmless and the code is readable. It's noted only so it's a
   deliberate choice.
   Suggested fix: none needed.

## Checked and fine

- The rate limiter uses a 15 per 60 s sliding window with its own `ratelimit:community-like`
  prefix, so it doesn't clash with other limiters.
- The style matches your rules: named helpers (`loadPostFromUrl`, `enforceLikeRateLimit`,
  `parsePostId`, `countLikeRows`, `statusOf`), clear names, no clever one-liners.
- `vi.clearAllMocks()` doesn't clear `likeLimit`'s default `{ success: true }`. The
  `mockResolvedValueOnce` in the 429 test is used up inside that test.
