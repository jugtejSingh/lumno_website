# Community post comments: plan

## Goal

Community members can comment on posts. Today the Comment button shows "Comments are coming
soon", the viewer's Comments section is a placeholder, and the card always shows 0 comments.

**Already there:** the `community_comment` table (body 1–2000 characters; soft delete, hide and
edit columns; one level of replies via `parent_comment_id`) and `community_comment_like`. So the
database stage is likely skipped in most flows.

## Flows, in order (your order, 2026-12-16)

| # | Flow |
| - | ---- |
| 1 | **Write a comment and see the post's comments** |
| 2 | Delete your own comment |
| 3 | Replies (one level) |
| 4 | "Show more" for posts with many comments |
| 5 | Edit your own comment |

Only flow 1 is planned in detail below. Dropped for now: comment likes, notifications, comment count.

## Your answers (2026-12-16)

- Comments open inside the post card when you click Comment.
- Newest first.
- Any community member can comment on any post they can see, including their own.
- 10 comments a minute per therapist.
- No notifications for now.
- Comment count on the card: dropped for now.
- Media viewer: left as it is. Community doesn't go live until everything is done.

## Flow 1: write a comment and see the post's comments (approved 2026-12-16, option A)

### Options for loading comments

- **A. Load when opened (recommended).** Clicking Comment fetches
  `GET /community/posts/<id>/comments` (a read, so not a form action, same as the likers list).
  - Pro: the feed stays light, and this is the same pattern as the likers list.
  - Con: a short "Loading…" the first time.
- **B. Send comments with the feed.**
  - Con: a heavier feed for every post, mostly unread.

Posting is a `?/comment` form action (`use:enhance`). On success, the new comment is added to the
list without reloading the feed.

### Stages

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped: the table and its `(post_id, created_at)` index exist. |
| Backend | `src/lib/server/communityComments.ts` (new) | `addComment(therapistId, rawPostId, body)`: member (403) → valid id (400) → visible post (404) → body trimmed, 1–2000 characters (400) → rate limit (429) → insert. Returns the new comment. `listComments(postId)`: all of a post's comments that aren't deleted or hidden, newest first, with name and slug. Reuses `findVisiblePost` and `parsePostId`. |
| | `src/lib/server/rateLimit.ts` | `communityCommentRatelimit`: 10 per minute per therapist. |
| | `src/routes/(app)/community/+page.server.ts` | `comment` action: returns `{ comment }` or `fail(status, { commentMessage })`. |
| | `src/routes/(app)/community/posts/[postId]/comments/+server.ts` (new) | `GET`: member (403) → valid id (400) → visible post (404) → the comments. |
| | `src/lib/types/community.ts` | `PostComment` `{ id, name, slug, body, createdAt }`. |
| Frontend | `src/lib/components/Community/PostComments.svelte` (new) | The comment box on top, then the comments newest first (name links to the profile, time, text). A new comment goes to the top. Loading, error with "Try again", and "No comments yet" states. |
| | `PostCard.svelte`, `+page.svelte` | Comment toggles `PostComments` inside the card, in place of the "coming soon" toast. |

### Decisions I'd make, and risks

- Comment text is shown as plain text (no markdown or links), so there's no XSS risk.
- Comments from people who left the community still show (same as likes). Blocked people are a
  later problem: a TODO next to the one in `findVisiblePost`.
- Comments are a snapshot from when the list was opened. Other people's new comments show after
  reopening.

### Tests for later

- Posting: member check 403, bad id 400, deleted or hidden post 404, empty or 2001-character body
  400, 429 doesn't save, success saves one row and returns it.
- Listing: newest first; deleted and hidden comments are left out; a non-member gets 403.

## Reviews

### Flow 1 backend review (2026-12-16)

No problems with check order, status codes, membership, hidden/deleted posts or comments, CSRF,
or what the response exposes.

1. **Bug (this stage, low), `communityComments.ts:46`:** a body containing a NUL character
   (`\u0000`) passes the checks, then Postgres refuses it, so the action gives 500 (after using a
   rate-limit slot). Fix: refuse with 400 when `body.includes('\u0000')`. Posts probably have the
   same hole (logged in the queue).
2. **Nit (this stage), `communityComments.ts:50`:** `body.length` counts an emoji as 2, Postgres
   as 1, so a very emoji-heavy comment is refused a little early. Safe direction, never a 500.
   Fix if wanted: `[...body].length`.
3. **Nit (this stage), `communityComments.ts:65-69`:** the extra query for the commenter's name and
   slug could use `locals.therapist.slug` / `locals.user.name` instead. Correct as is.
4. **Risk (frontend stage):** a `fail()` result's `commentMessage` must show only on the box that
   sent it, not every card (handle it in the `use:enhance` callback). Show the body as plain text
   with `white-space: pre-wrap`, never `{@html}`.

### Flow 1 frontend review (2026-12-16)

No bugs. Checked: posting adds the comment without a feed reload and clears the box; errors show
only on that box and keep the text; redirect, reactivity, plain-text body (no XSS), ids, `Button`
props, phone layout, `aria-expanded`; nothing else used `oncomment`.

1. **Nit (this stage), `PostComments.svelte:90`, `:154-161`:** the local `.visually-hidden` label
   class duplicates the repo's `sr-only`. Simpler: drop the label and use
   `aria-label="Write a comment"` on the textarea, like `PostComposer`.
2. **Nit (this stage), `PostCard.svelte:120-122`:** closing the comments throws away a half-typed
   comment (the component unmounts). Accept, or keep the draft in `PostCard`.
3. **Nit (this stage), `PostComments.svelte:172`:** 14px text makes iPhone Safari zoom in on focus.
   Same as the post composer and shared `Textarea` today, so a repo-wide choice.
