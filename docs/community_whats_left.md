# Community: what's left

What posts still need. Groups come after all of it. This replaces the old posts, likes and
comments docs, which were deleted on 2026-12-18. The open items and tests from those docs are
copied below so nothing is lost.

**Built so far:** create posts (text plus up to 4 photos or videos, 30 MB in total), delete and
edit your own posts, the feed, likes (all 4 flows), and comments (write, delete, one level of
replies, edit, "Show more").

## 1. Missing post features

- [x] **Delete your own post.** Hard-deletes the post (cascading likes, comments, media rows,
      and reports) and deletes attached S3 media objects best-effort (`deletePost` action +
      `PostCard` Delete button).
- [x] **Edit your own post.** Edits the post's text in place (`editPost` action + `PostCard`
      inline edit + `edited` label via existing `edited_at` column).
- [ ] **Report a post or comment.** The `community_report` table exists but nothing uses it.
- [ ] **Moderators hide a post or comment.** `hidden_at` is filtered everywhere but never set.
- [ ] **Like a comment.** The `community_comment_like` table exists (dropped 2026-12-16).
- [ ] **Follow and block.** The tables exist (migration `0011`, see `community_follows.md`),
      but nothing uses them.
- [ ] **Leaving the community hides your posts and comments.** `listLatestPosts` still shows
      them today. Likes stay (your call, 2026-12-15).

## 2. Known problems

- [x] A post body with a NUL character (`\u0000`) probably gives a 500. Refuse it with a 400
      (`checkPostBody` in `communityPosts.ts`).
- [x] Media links expire after 1 hour (`signedUrl` in `storage.ts`), so a feed left open shows
      blank media. Fixed with `/community/media/<id>` redirecting (`302`, `private, no-store`) to a
      fresh signed link.
- [x] Mixed media: copy uploads to a locked final location (`community/final/...`) when a post is
      created and delete staging copies on success. (Refused posts intentionally keep valid staging
      files so `PostComposer` retries work; configure a bucket lifecycle rule on `community/posts/`
      to expire abandoned staging uploads.)
- [x] Show Supabase's real upload error instead of "The file couldn't be uploaded" (`uploadToS3` in
      `resourceActionClient.ts`).

## 3. Open review items (pick which to fix)

From comments (checked against the code 2026-12-18, none fixed yet):

1. Saving one edit closes another edit box (`PostComments.svelte:206-238`). Fix: only close the
   box or show the error if `editingCommentId === commentId`.
2. Clicking "Reply" again wipes a half-typed reply. Fix: `openReplyBox` returns early for the
   same comment.
3. Reply, Edit and Delete still show while you're editing. Fix: hide `.comment-actions` for
   the comment being edited.
4. Saving an edit that's only spaces says "…before posting". Fix (`communityComments.ts:29`):
   "Your comment can't be empty".
5. "Show more comments" does nothing after you delete all 10 comments shown. Fix: with an empty
   list, load without a cursor.
6. "Loading…" doesn't look disabled. Fix: `.link-button:disabled { opacity: 0.5 }`.

- Polish, suggested to leave: focus and aria on reply and edit boxes, iPhone zoom at 14px,
  emoji counting as 2 characters, closing comments drops typing, an extra name query, an
  unreachable check in the reply loop.
- Dropped: the delete warning can miss replies (your call, 2026-12-18).
- Likes edge cases (no fix needed for the prototype): two fast taps at the rate limit can leave
  the heart wrong; 20+ new likes while the modal is open can repeat a page.

## 4. Tests for later (posts, likes, comments)

Blocker: the local test database can't be reached (`tests/integration/global-setup.ts:28`).

- **Like and unlike:** liking twice gives one row; unliking when you never liked is fine; your
  own post gives 400; deleted, hidden or missing posts give 404 with no row written; a bad
  `postId` gives 400; a non-member gets 403; 429 doesn't save. Test both actions.
- **Like rate limit:** keyed by therapist id; not called when an earlier check fails.
- **Count and heart:** the count matches the rows; `likedByMe` is true only for your likes.
- **Likers list:** a non-owner, or a missing, deleted or hidden post, gives 404; a bad id or
  offset gives 400; you get 20 at a time, newest first.
- **`isMine`:** true only on your own posts and comments.
- **Delete a post:** hard-deletes yours and cascades likes/comments/media rows; someone
  else's or a missing post gives 404; bad id gives 400; non-member gives 403; your own hidden post
  can still be deleted.
- **Edit a post:** saves trimmed body and `edited_at`; empty body refused on text-only post and
  allowed on media post; someone else's, missing, hidden or deleted gives 404; bad id or NUL
  gives 400; non-member gives 403; `429` doesn't save.
- **Write a comment:** 403 / 400 / 404 / 429 cases; an empty or 2001-character body gives 400;
  success saves one row.
- **List comments:** newest first; hidden and deleted comments left out; a non-member gets 403.
- **Delete a comment:** removes yours; someone else's or a missing one gives 404; your own
  hidden comment can still be deleted.
- **Replies:** saved with the right parent; a reply to a reply gives 400; a parent on another
  post, hidden or missing gives 404; replies come oldest first.
- **Show more:** 10 per page, `beforeId` gives the next 10 with none repeated, `hasMore` is
  right, a bad `beforeId` gives 400.
- **Edit a comment:** saves the body and `edited_at`; 404 / 400 (including NUL) / 429 / 403
  cases; `edited` is true only on edited comments.

## 5. Rules that still hold (from the old posts schema)

- "Deleted" and "hidden" both remove a post or comment from view; every query filters both.
- Members only: nothing is shown to logged-out visitors or on public profiles.
- Decided against for now: stored like or comment counts, bookmarks, @mentions, reactions other
  than likes, sharing, polls, link previews, edit history, view counts.

## 6. After all of the above: groups

- The tables already exist (migration `0010`). The design and decisions are in
  `community_groups_schema.md`.
- Nothing in the app uses them yet. Groups get their own plan, split into flows, once
  everything above is done.
