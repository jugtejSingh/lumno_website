# Edit your own post

## Goal

- An "Edit" option on your own posts in the feed. It lets you change the post's text (keeping any attached photos or videos as-is) and marks the post as `edited`.

## Questions for you

1. **Text only, or editing media too?** This plan edits the post's text only (existing photos/videos stay untouched), matching comment editing and keeping the inline edit form fast and simple. Adding/removing/reordering media when editing can be a follow-up if needed. OK?
2. **Empty text on a media post:** On a post with at least one photo or video, clearing the text to empty (`""`) is allowed (matching post creation). On a text-only post, saving empty/whitespace-only text is refused with a `400`. OK?
3. **Inline edit in `PostCard`:** Same pattern as `PostComments` — clicking "Edit" swaps the post body for a textarea with "Cancel" and "Save" (hiding Edit/Delete while open), and updates the card in place without reloading the feed. OK?

## Flows

1. Edit your own post (this plan). Only flow.

## Stages (flow 1)

- **Database:** nothing (`edited_at` already exists on `community_post` from migration `0009_community_posts.sql`). Skipped.
- **Backend:**
  - `src/lib/types/community.ts`: add `edited: boolean` to `LatestPost`.
  - `src/lib/server/rateLimit.ts`: add `communityPostEditRatelimit` (5 per 60 seconds, keyed by therapist id).
  - `src/lib/server/communityPosts.ts`:
    - Select `editedAt` in `listLatestPosts()` (`edited: row.editedAt !== null`) and return `edited: false` in `createPost()`.
    - Add `editPost(therapistId, rawPostId, rawBody)`. Checks member (`403`), valid id via `parsePostId` (`400`), trimmed body length `<= 5000` with no NUL character (`400`), rate limit (`429`), then updates your own non-deleted, non-hidden post in a transaction (`404` if missing, hidden, deleted, or not yours). If trimmed body is empty, verifies at least one attached `community_post_media` row exists (`400` if text-only). Sets `body`, `editedAt`, and `updatedAt`.
  - `src/routes/(app)/community/+page.server.ts`: wire `edited: post.edited` in `toFeedPost()`, and add `editPost` form action returning `fail(status, { postMessage })` on error or `{ editedPost: { id, body, editedAt } }` on success.
- **Frontend:** (next stage, after backend review)
  - `src/lib/components/Community/PostCard.svelte`: when `post.isMine`, add an "Edit" button alongside "Delete", an inline edit form posting to `/community?/editPost` with `use:enhance`, updating `post.body` and `post.edited` in place on success.

## Decisions / risks

- Missing, deleted, hidden, or someone else's post all return `404 Post not found` so it never reveals posts you cannot edit (matches `editComment`). Notice that checking media presence for an empty body only happens _after_ confirming the post is yours and visible, so submitting an empty body for someone else's post still returns `404` rather than leaking whether it has media.
- Refuses `\u0000` (NUL character) in `editPost` with `400` so Postgres does not throw a `500`.
- `PostHeader.svelte` already renders `· edited` when `post.edited` is true, so populating `edited` in `listLatestPosts()` and `toFeedPost()` lights it up automatically.

## Tests

- Unit tests in `tests/unit/communityPostsEdit.test.ts` (mocked DB/rateLimit/membership): `403` non-member, `400` bad id, `400` over 5000 chars / NUL / non-string, `429` rate limit, `404` missing/hidden/other author (even when body is empty), `400` empty body on text-only post, `200` empty body on media post, `200` edited text saving `editedAt`, `listLatestPosts` `edited` flag, and `editPost` form action.
- Integration tests for later (once local test DB is reachable): edits your own post + sets `edited_at`; empty body refused on text-only post and allowed on media post; someone else's / missing / hidden / deleted → `404`; bad id → `400`; non-member → `403`; `429` doesn't save.

## Reviews

(none yet)
