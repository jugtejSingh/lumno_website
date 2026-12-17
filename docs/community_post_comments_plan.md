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
| 1 | Write a comment and see the post's comments. Committed (`32371b6`) |
| 2 | Delete your own comment. Committed (`a3b9be2`, `90b062b`) |
| 3 | Replies (one level). Committed (`0346e06`) |
| 4 | "Show more" for posts with many comments |
| 5 | Edit your own comment (doing before flow 4) |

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

## Flow 2: delete your own comment (approved 2026-12-16: hard delete)

### Goal

Your own comments get a "Delete" button. After you confirm, the comment disappears from the list
and stays gone after reopening.

### Your answers (2026-12-16)

- Only your own comments.
- Ask to confirm first (browser `confirm`).
- **Hard delete** the row. Soft delete helps nothing here, and replies (flow 3) go with it
  (`on delete cascade`).

### Stages

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped: nothing changes. |
| Backend | `src/lib/server/communityComments.ts` | `deleteComment(therapistId, rawCommentId)`: member (403) → valid id (400) → one query: `DELETE … WHERE id AND commenter_id = you RETURNING id`; no row → 404 (missing or not yours, same message). No hidden-comment or visible-post check: deleting your own comment is always fine (changed 2026-12-16). Returns `{ ok }` or `{ ok: false, status, message }`. `listComments` takes the viewer's id and adds `isMine` to each comment. |
| | `src/lib/types/community.ts` | `PostComment` gets `isMine: boolean`. |
| | `src/routes/(app)/community/+page.server.ts` | `deleteComment` action: reads `commentId`, returns `{ deleted: true }` or `fail(status, { commentMessage })`. The `comment` action returns `isMine: true` on the new comment. |
| | `posts/[postId]/comments/+server.ts` | Passes the viewer's id to `listComments`. |
| Frontend | `src/lib/components/Community/PostComments.svelte` | On your own comments, a small "Delete" form (hidden `commentId`) posting to `/community?/deleteComment`. Asks to confirm first; on success removes the comment from the list; on failure shows the message under that comment. |

### Decisions I'd make, and risks

- No rate limit on deleting: you can only delete your own comments, and each only once.
- Deleting the row also deletes its likes, replies and any **reports** on it (all `on delete
  cascade`). So someone can wipe a report by deleting the reported comment. Fine for now; revisit
  when reports are built.
- The `deleted_at` column stays (no schema change) but comments never set it.
- A comment's id is never parsed from anything but the form, using the same rules as `parsePostId`.

### Tests for later

- Deleting your own comment removes the row and it's gone from the list; someone else's comment or
  a missing one gives 404; your own hidden comment, or one on a hidden post, can still be deleted; a bad id gives 400; a non-member gets 403.
- `isMine` is true only on your own comments.

## Flow 3: replies, one level (approved 2026-12-17, option A)

### Goal

Under each comment there's a "Reply" button. It opens a small box under that comment; the reply
shows under the comment, indented. One level only, as the table already enforces.

### Your answers (2026-12-17)

- A comment shows 5 replies; "Show more" under them shows 5 more.
- One level only: no Reply button on replies, and the server refuses a reply to a reply (400).
- Deleting a comment deletes its replies (already cascades).
- "Show more" reveals replies that are already loaded (option a), and the GET sends them nested (option A).
- Replies oldest first. Confirm says "Delete this comment and its replies?" when it has replies.

### Options for sending replies to the page

- **A. Nested (recommended):** the GET returns top-level comments newest first, each with a
  `replies` list oldest first. One query for all the post's comments, grouped in a loop.
  - Pro: the page just draws what it gets; fits flow 4, which pages top-level comments.
  - Con: a little grouping code on the server.
- **B. Flat:** one list with `parentCommentId`; the page groups them.
  - Con: grouping in the component, and the order rules split between server and page.

Posting a reply reuses the `comment` action with an optional `parentCommentId` (no new action).

### Stages (option A)

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped: `parent_comment_id` exists; all comments load by `post_id`, which is indexed. |
| Backend | `src/lib/types/community.ts` | `PostCommentThread` = `PostComment` + `replies: PostComment[]`. |
| | `src/lib/server/communityComments.ts` | `addComment` takes an optional raw parent id. If given: valid id (400) → parent exists on the same post and isn't hidden (404 "Comment not found") → if the parent is itself a reply, refuse (400 "You can only reply to a comment"). Update the schema comment that says replies to replies attach to the top comment. Same body checks and the same 10/min limit. `listComments` returns `PostCommentThread[]`: top-level newest first, replies oldest first; a reply whose parent is hidden isn't shown. |
| | `src/routes/(app)/community/+page.server.ts` | `comment` action reads the optional `parentCommentId` and passes it on. |
| Frontend | `src/lib/components/Community/PostComments.svelte` | "Reply" under each top-level comment only opens a reply box under it (one open at a time). Shows 5 replies, then "Show more" for 5 more. Posting adds the reply to the end of that comment's replies and shows it even if it was past the 5; errors show under that box. Replies are indented with a smaller avatar; your own get Delete, which removes them from their comment's replies. Confirm says "Delete this comment and its replies?" when it has replies, else "Delete this comment?". |

### Decisions I'd make, and risks

- Replies count toward the same 10 comments a minute.
- A deleted top comment takes its replies with it (you chose hard delete; already cascades).

### Tests for later

- A reply saves with the right parent; a reply to a reply gives 400; a parent on
  another post, a hidden one or a missing one gives 404; a bad parent id gives 400.
- The GET nests replies under their comment, oldest first; top-level stays newest first.

## Flow 5: edit your own comment (done before flow 4, your call 2026-12-17). Approved 2026-12-17, option A

### Goal

Your own comments and replies get an "Edit" button. It swaps the text for a box with the current
text, plus Save and Cancel. Save updates the comment in place; it stays changed after reopening.

### Your answers (2026-12-17)

- Show "· edited" next to the time. No migration: `edited_at` is already in the table.
- 5 edits a minute per therapist (own limiter, separate from the 10 comments a minute).
- Hidden comments can't be edited (404). You can't see them anyway.

### Options

- **A. Edit in place (recommended):** a small form under the comment, `?/editComment` action,
  same pattern as Delete.
  - Pro: matches comments and replies already; no modal.
  - Con: one more state in `PostComments.svelte` (which comment is being edited).
- **B. Edit in a modal.**
  - Con: more code, and the comment box is short text anyway.

### Stages (option A)

| Stage | File | Change |
| ----- | ---- | ------ |
| Database | none | Skipped: `edited_at` exists. |
| Backend | `src/lib/server/communityComments.ts` | Pull the body checks out of `addComment` into `checkCommentBody(rawBody)` (trimmed 1-2000, no NUL), so both use the same rules. New `editComment(therapistId, rawCommentId, rawBody)`: member (403) → valid id (400) → body (400) → rate limit (429) → one `UPDATE … SET body, edited_at = now() WHERE id AND commenter_id = you AND hidden_at IS NULL RETURNING …`; no row → 404. Returns `{ ok, body, editedAt }`. `listComments` adds `edited` to each comment. |
| | `src/lib/server/rateLimit.ts` | `communityCommentEditRatelimit`: 5 per minute per therapist. |
| | `src/lib/types/community.ts` | `PostComment` gets `edited: boolean`. |
| | `src/routes/(app)/community/+page.server.ts` | `editComment` action: reads `commentId` and `body`, returns `{ editedComment }` or `fail(status, { commentMessage })`. `comment` action returns `edited: false`. |
| Frontend | `src/lib/components/Community/PostComments.svelte` | "Edit" next to Delete on your own comments and replies. One edit box open at a time; Cancel or a successful Save closes it and shows the new text with "· edited". Same as the reply box: textarea with `required` and `maxlength="2000"`, Cancel as a link button, Save disabled only while sending, error under the box (`role="alert"`). "· edited" after the time, like `PostHeader`. |

### Decisions I'd make, and risks

- No edit history: the old text is overwritten.
- Saving the same text still marks it edited. Fine for a prototype.

### Tests for later

- Editing your own comment saves the new body and `edited_at`; someone else's, a missing or a
  hidden one gives 404; empty, 2001 characters or NUL gives 400; a 6th edit in a minute gives 429
  and doesn't save; a non-member gets 403.
- `listComments` returns `edited` true only for edited comments.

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

### Flow 2 backend review (2026-12-16)

No bugs or security holes. Checked: check order and the same 404 message for all three cases,
`parsePostId` against the bigint id column, ownership compare, auth on actions (`hooks.server.ts`)
plus the membership check, `isMine` in both places, `deleted_at` never set (harmless).

1. **Risk (frontend stage):** a failed delete returns `commentMessage`, the same key as posting.
   The frontend must handle it inside the delete form's own `use:enhance`, remove the comment by
   the id it sent, and show the error under that comment only. (Already what the plan says.)
2. **Nit (this stage), `communityComments.ts:167`:** two deletes of the same comment at once both
   return ok. Nothing is lost; leave it.

### Flow 2 frontend review (2026-12-16)

Two layout bugs, two nits, all this stage, all in `PostComments.svelte`. Nothing loses data.
Checked and fine: confirm/cancel, `deletingCommentId` reset on every path, removal by the sent id
without `update()`, redirect, error only under that comment, no stale errors, `filter` + `unshift`
reactivity, `use:enhance` with an argument in a keyed each.

1. **Bug, lines 163-175 and `form {}` at 208:** the shared `form { flex-direction: column }`
   stretches the Delete button across the whole line, so tapping anywhere under your comment
   starts a delete (the confirm catches it). Fix: `align-items: flex-start` on `.delete-form`.
2. **Bug, lines 307-309 vs 321-329:** the 13px size never applies; `.link-button { font: inherit }`
   comes later and wins. Fix: move `.delete-button` below `.link-button`.
3. **Nit, lines 170-173:** every Delete button is just "Delete" to a screen reader. Fix: an
   `aria-label` naming the comment's time.
4. **Nit, line 170:** about 17px tall tap target on phones. Fix: `padding: 4px 0`.

### One-query delete review (2026-12-16)

No findings. `DELETE … WHERE id AND commenter_id RETURNING id` can't touch someone else's row; no
unused imports left; the action and `PostComments.svelte` still match. This also settles flow 2
backend nit 2 (a second delete now gets 404).

### Fixes picked (2026-12-17)

You picked: flow 2 frontend bugs 1 and 2 (Delete button layout) and flow 1 backend bug 1 (NUL in
a comment → refuse with 400 before the rate limit). Everything else stays logged, not fixed.

### Picked fixes review (2026-12-17)

No findings. NUL check runs after trim and before the rate limit and its message reaches the box;
Delete button no longer stretches; its 13px now wins over `.link-button`.

### Flow 3 backend review (2026-12-17)

No bugs or security holes. Checked: parent checks and their order (a refused reply never uses a
rate-limit slot), `readTextField` gives '' for top-level, grouping and `reverse()`, hidden-parent
replies dropped, GET unchanged, frontend still compiles.

1. **Nit (this stage), `communityComments.ts` ~152:** sorting only by `createdAt` leaves ties in
   no fixed order, so two comments with the same time can swap between loads. Fix:
   `.orderBy(asc(createdAt), asc(id))`.

### Flow 3 frontend review (2026-12-17)

1 bug, 1 risk, 2 nits, all this stage, all in `PostComments.svelte`. Nothing saved is lost.
Checked and fine: reply posting (success, redirect, failure, sending flag), one box at a time,
"Show more replies", deleting a reply, keyed eaches, phone layout, earlier Delete button fixes kept.

1. **Bug, lines 248-252:** the delete confirm text is frozen when the form appears (`enhance` has
   no `update` hook). Your comment has no replies, you post a reply to it, then delete it: it says
   "Delete this comment?" and the reply goes without warning. Fix: build the message inside the
   submit function from current state.
2. **Risk, lines 125-129:** clicking "Reply" on the same comment again wipes the half-typed reply.
   Fix: do nothing if that box is already open.
3. **Nit, line 299:** `<li class="comment">` around the row makes reply rows only as wide as their
   text. Fix: a plain `<li>`.
4. **Nit, lines 236-240:** Reply has no `aria-expanded` and focus doesn't move to the reply box.

### Flow 5 backend review (2026-12-17)

No bugs or security holes. Checked: `addComment` unchanged after the `checkCommentBody` split;
`editComment` check order; the UPDATE only matches your own non-hidden comment; one 404 message
for missing, hidden and not yours; length/NUL rules refuse before the DB check would; `edited` set
on comments and replies; action return shape; `npm run check` 0 errors.

1. **Nit (this stage), `communityComments.ts:29`:** the shared empty-body message says "Write
   something before posting your comment", which editing reuses. Reachable by saving only spaces
   (`required` lets them through, like the reply box). Fix: a neutral "Your comment can't be empty".

### Flow 5 frontend review (2026-12-17)

0 bugs, 1 risk, 3 nits, all this stage, all in `PostComments.svelte`. Nothing saved is lost.
Checked and fine: in-place update re-renders (comments and replies), "· edited" survives a reload,
one box at a time, Edit again keeps text, Cancel, failure keeps box and text, redirect, field
names match the action, `.edit-form` needs no styles, deleting while editing is harmless,
posting/replies/delete unchanged, phone layout, `npm run check` 0 errors.

1. **Risk (odd timing), lines 179-200:** save A, then open Edit on B before A's answer comes back:
   A's answer closes B's box (losing B's text) or shows A's error under B. Fix: only close or set
   the error when `editingCommentId === commentId`.
2. **Nit, lines 302-361:** while editing, the Reply/Edit/Delete row still shows under Cancel/Save
   (two button rows; Delete tappable mid-edit). Fix: hide `.comment-actions` for the comment being
   edited.
3. **Nit, lines 302-324, 338-342:** focus doesn't move into the edit box, and Cancel/Save drop
   keyboard focus to the top of the page. Same kind as flow 3 frontend nit 4. Fix: focus the
   textarea on open.
4. **Nit, lines 143-151:** opening Edit on another comment drops the unsaved text in the open box
   (same as the reply box; the plan allows one box at a time). Accept, or ask before switching.
