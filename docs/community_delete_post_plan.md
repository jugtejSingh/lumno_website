# Delete your own post

## Goal

- A "Delete" option on your own posts in the feed. It sends the post id to the server, which checks
  you own the post and deletes it.

## Questions for you

1. **"Separate api":** I read this as a separate server function (`deletePost` in
   `src/lib/server/communityPosts.ts`) that a `deletePost` form action calls, the same way
   `deleteComment` works. Not a `+server.ts` endpoint (your rule: form actions first). OK?
2. **Therapist id:** the form sends only the post id. The therapist id comes from the session
   (`locals.therapistId`), never the form, or anyone could send someone else's id and delete their
   post. OK?
3. **Soft or hard delete?** Decided: **hard delete** (Option B, same as `deleteComment`). Removes the
   `community_post` row (cascading likes, comments, media rows and reports) and cleans up
   attached S3 media objects best-effort.
4. **Confirm box** ("Delete this post?") before deleting? Recommend yes, same as comment delete.

## Options

- **A. Soft delete (`deleted_at = now()`).** No migration, matches the column's purpose,
  recoverable. Uploaded media stays in storage.
- **B. Hard delete — chosen.** Frees rows, matches `deleteComment`, and cleans up uploaded S3
  media objects best-effort after the DB delete.

## Flows

1. Delete your own post (this plan). Only flow.

## Stages (flow 1)

- **Database:** nothing (`on delete cascade` already exists on `community_post_media`,
  `community_comment`, `community_post_like`, and `community_report`). Skipped.
- **Backend:**
  - `src/lib/server/communityPosts.ts`: add `deletePost(therapistId, rawPostId)`. Checks member
    (403), valid id via `parsePostId` (400), then in one transaction reads attached `s3_key`s and
    runs `DELETE FROM community_post WHERE id = ? AND therapist_id = ?`. No row deleted → 404.
    Deletes attached S3 objects best-effort (logging failures). Returns `{ ok }` /
    `{ ok: false, status, message }` like `deleteComment`.
  - `src/routes/(app)/community/+page.server.ts`: add `deletePost` action. Reads `postId`, calls
    `deletePost`, `fail(status, { postMessage })` on error, `{ deletedPost: true }` on success.
- **Frontend:**
  - `src/lib/components/Community/PostCard.svelte`: when `post.isMine`, a "Delete" button in a
    form posting to `/community?/deletePost` with `use:enhance`, confirm first, then remove the
    post from the feed list via `ondelete` (or toast on error).

## Decisions / risks

- Someone else's post or a missing post both give 404 (doesn't reveal which).
- Hidden posts (moderator) can still be deleted by their author, same as comments.
- S3 media objects are deleted best-effort after the DB delete commits; an S3 failure is logged and
  leaves an unreachable object rather than failing the delete.

## Tests

- Unit tests in `tests/unit/communityPostsDelete.test.ts` (mocked DB/storage): 403 non-member, 400
  bad id, 404 missing/other author, hard delete with and without media, S3 error logged without
  failing delete, and `deletePost` form action behavior.
- Integration tests for later (once local test DB is reachable): deletes your own post + cascades
  likes/comments/media rows; someone else's / missing → 404; bad id → 400; non-member → 403.

## Reviews

(none yet)
