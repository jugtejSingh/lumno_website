# Community post likes: plan (revision 4)

Revision 4 (2026-12-12): you asked to redo the work as tiny flows built one on top of the
other, instead of one big block. The backend code from revision 3 was cut back to flow 1 only.
Revisions 1–3 (the full design: private counts, the owner-only modal, cursor paging) are in
git history if we want to reuse ideas from them.

## Flows, in order

| # | Flow | Status |
| - | ---- | ------ |
| 1 | **Like and unlike** a post | Backend written; frontend next |
| 2 | **Like count** | Not started; planned when we get to it |
| 3 | **The heart remembers you liked it** after a reload | Not started |
| 4 | **"Who liked this" modal** for the post's owner | Not started |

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
- **Rate limit:** 15 likes and unlikes together per minute per therapist.
- **Deleted or hidden posts:** 404 for both like and unlike.
- **Blocks and groups:** not built yet. `findVisiblePost` has TODOs for both.
- **Notifications:** none.
- **Database:** no change. The table and its primary key `(post_id, therapist_id)` already
  exist.

### Stages

| Stage | What | Status |
| ----- | ---- | ------ |
| Database | Nothing to do | Skipped |
| Backend | The two endpoints | Written, review pending |
| Frontend | The Like button sends `PUT` / `DELETE`, flips back with a toast if it fails | Not started |

### Backend files

| File | What it does |
| ---- | ------------ |
| `src/lib/server/communityLikes.ts` (new) | `findVisiblePost`, `likePost` (insert, does nothing if already liked), `unlikePost` (delete), `parsePostId`. |
| `src/routes/(app)/community/posts/[postId]/like/+server.ts` (new) | `PUT` and `DELETE`. Checks: community member (403) → valid id (400) → visible post (404) → not your own post, `PUT` only (400) → rate limit (429) → write. Returns `{ liked }`. |
| `src/lib/server/rateLimit.ts` | `communityLikeRatelimit`: 15 per 60 s sliding window, per therapist. |
| `tests/integration/communityLikes.test.ts` (new) | Like twice gives one row. Unlike when you never liked is fine. Own post gives 400. Deleted, hidden and missing posts give 404. A bad id gives 400. A non-member gets 403. The rate limit gives 429 without saving. |

### Risks

- With no `likedByMe` yet, the heart starts empty after a reload, even on posts you liked.
  Clicking it then sends a like again, which does nothing harmful (the endpoint is
  idempotent). Flow 3 fixes this.
