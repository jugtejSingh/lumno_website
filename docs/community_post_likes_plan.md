# Community post likes: plan (revision 3)

Status: **section 5 answered. Waiting for your approval to start the backend.** Nothing has been
changed yet.

Revision 3 makes the like count private. Only the post's owner sees how many people liked it.
Everyone else sees only whether they've liked it themselves.

Revision 2 adds the "who liked this" modal for the post's owner. You can no longer like your own
post. On your own post, the Like button opens the modal instead.

## 1. Goal

- **Other people's posts:** the Like button saves a like to the database. Clicking it again
  removes the like. The feed shows the real count and whether you've liked each post.
- **Your own posts:** you can't like them. The Like button opens a modal listing who liked the
  post. Only the post's owner can see this list, and the server enforces that.

## 2. What already exists

- **Table:** `community_post_like` (migration 0009) has `post_id`, `therapist_id` and
  `created_at`. The primary key is `(post_id, therapist_id)`. Each like is a row, so who liked
  what is already stored.
- **UI:** `PostCard.svelte` and `MediaViewer.svelte` have a Like button, a ♥ count and an
  `onlike` callback. `+page.svelte` toggles the like only in the browser.
- **`FeedPost.isMine`** exists in the type, but is always `false` right now.
- **`Dialog.svelte`** in `utils/` (used by `BrowseGroupsDialog`) is reused for the modal.

## 3. Answers so far (2026-12-11)

1. Liking your own post: **not allowed.** The button on your own post opens the likes modal
   (revision 2).
2. Rate limit: **new `communityLikeRatelimit`, 15 per minute per therapist. Likes and unlikes
   both count toward it.**
3. "Who liked it" list: **yes, owner only, in a modal** (revision 2).
4. Notifications: **none.**
5. Blocks: **no separate block check.** Like, unlike and the likes list all use the same "can
   this viewer see this post" check as the feed (`findVisiblePost`). When blocking is built,
   that check gets the block rule. The likes list will also need to leave out people the owner
   has blocked, which I'll note in a comment.
6. Integration test: **yes.**
7. Database stage: **skipped.** Still no schema change needed (see section 4).

## 4. Stages

| Stage    | What |
| -------- | ---- |
| Database | **Skipped.** The primary key covers counts, "did I like it" and the owner's list for one post. Stopping people from liking their own post is done by the server (see the risks section). |
| Backend  | Like and unlike endpoints, which refuse your own post. An owner-only likes list endpoint. Real `likeCount`, `likedByMe` and `isMine` in the feed. |
| Frontend | Wire up the Like button. On your own post it opens the new `PostLikesDialog`. Remove the "not saved yet" note. |

## 5. Questions from revision 2, answered (2026-12-11)

- **5.1:** yes. Your own post shows "♥ Likes (12)".
- **5.2: no one except the owner sees the count.** The server doesn't send the count for other
  people's posts, and the like/unlike answers don't include it either. It isn't only hidden in
  the UI; it never reaches the browser.
- **5.3:** yes. Avatar, name linking to `/t/<slug>`, time ago, newest first.
- **5.4:** yes. People who left the community are left out of the list and the count.
- **5.5: 20 at a time**, with "Show more".
- **5.6:** on top of the media viewer.

### The questions as asked

1. **Button on your own post.** Should it still say "Like" with a heart, or something like
   "♥ Likes" or "See likes"? A "Like" button that doesn't like might confuse people. *My
   suggestion: "♥ Likes (12)" on your own post, and "Like" on everyone else's.*
2. **The count for everyone else.** Right now everyone sees "♥ 12" on every post. Should
   non-owners still see the number, just not the names? *My suggestion: yes. Only the names are
   private.*
3. **What each row in the modal shows.** *My suggestion: avatar (initials, as elsewhere),
   name linking to their profile `/t/<slug>`, and how long ago they liked it ("2h"). Newest
   first.*
4. **People who left the community** (turned `referralVisible` off). Follows hide them while
   they're out. *My suggestion: do the same here. Leave them out of the list **and** the count,
   so the number always matches the list. Their likes come back if they rejoin.*
5. **Long lists.** *My suggestion: load the newest 50, with a "Show more" button that loads
   the next 50. Or load everyone in one go, which is simpler but slow for a post with
   hundreds of likes.*
6. **Opening the list from the media viewer** (which is already a modal). *My suggestion: show
   the likes modal on top of the viewer. Closing it goes back to the viewer.* The other option is
   closing the viewer first.

## 6. Options

### Like / unlike: idempotent `PUT` and `DELETE` (chosen, as before)

`PUT /community/posts/<id>/like` and `DELETE /community/posts/<id>/like`. The same request twice
gives the same result, so double clicks and retries can't flip a like. A toggling `POST` and form
actions were rejected (see revision 1).

### Where "you can't like your own post" is enforced

- **A. Server check in the `PUT` handler (recommended).** Load the post, and if its author is
  you, return 400 "You can't like your own post". *Pros:* simple and readable, with a clear error
  message. *Cons:* a different code path could insert a like on your own post, but no such path
  exists.
- **B. A database trigger** that rejects the insert. *Pros:* impossible to bypass. *Cons:* a new
  migration and logic hidden in SQL. A plain check constraint can't do it, since the author is in
  a different table. That's too much for this rule.

### The likes list

- **A. `GET /community/posts/<id>/likes`, owner only (recommended).** It returns 404 unless you're
  the author, so others can't even tell whether the endpoint has data. The modal fetches it when
  it opens, so the feed doesn't load names for every post.
- **B. Send the names with the feed for your own posts.** *Pros:* no extra request. *Cons:* the
  feed gets heavier, and the names go stale while the page is open.

## 7. Files

### Backend stage

| File | Change |
| ---- | ------ |
| `src/lib/server/communityLikes.ts` (new) | `findVisiblePost(postId)` returns the post's id and author when it exists and isn't deleted or hidden, otherwise `null`. `likePost` does `insert … on conflict do nothing`. `unlikePost` deletes the row. `countPostLikes(postId)`. `loadLikedByMe(postIds, viewerTherapistId)` returns the set of those posts the viewer liked. `countLikesForPosts(ownPostIds)` runs one grouped count query, **only for the viewer's own posts**. `listPostLikers(postId, cursor)` returns 20 at a time (name, slug, liked-at), newest first, plus whether there are more. Counts and the list leave out people who left the community (if you say yes to 5.4). |
| `src/routes/(app)/community/posts/[postId]/like/+server.ts` (new) | `PUT` and `DELETE`. Each one checks membership, parses the id (400), checks `findVisiblePost` (404), applies the rate limit (429), then writes. `PUT` on your own post gives 400. Returns `{ liked }` only. No count, since the liker isn't the owner. |
| `src/routes/(app)/community/posts/[postId]/likes/+server.ts` (new) | `GET`, owner only (404 otherwise). Returns `{ likers, nextCursor }`, 20 per page. `nextCursor` is `null` on the last page. The cursor is the last row's `(created_at, therapist_id)`, so a like arriving while you scroll doesn't shift the pages. |
| `src/lib/server/communityPosts.ts` | `listLatestPosts(viewerTherapistId)` attaches `likedByMe` and `isMine` to every post, and `likeCount` to the viewer's own posts only (`null` on everyone else's). `createPost` returns `likeCount: 0`, `likedByMe: false` and `isMine: true`. |
| `src/lib/types/community.ts` | `LatestPost` gets `likeCount: number | null` (`null` when it isn't your post), `likedByMe` and `isMine`. `FeedPost.likeCount` changes to `number | null` the same way. New `PostLiker` type: `{ name, slug, likedAt }`. |
| `src/routes/(app)/community/posts/+server.ts` | `GET` passes the viewer to `listLatestPosts`. |
| `src/routes/(app)/community/+page.server.ts` | Passes the viewer to `listLatestPosts`, and uses the real `likeCount`, `likedByMe` and `isMine`. |
| `src/lib/server/rateLimit.ts` | New `communityLikeRatelimit`: 15 per minute per therapist. |
| `tests/integration/communityLikes.test.ts` (new) | Like twice gives one row. Unlike something you never liked is fine. Liking your own post gives 400. A deleted or hidden post gives 404. A non-owner asking for the list gives 404. The owner gets the list newest first, 20 per page, and "Show more" pages don't repeat or skip anyone. Someone who left the community isn't in the list or the count. The feed sends no count for other people's posts. |

### Frontend stage

| File | Change |
| ---- | ------ |
| `src/lib/components/Community/PostLikesDialog.svelte` (new) | Uses `Dialog`. Fetches `/community/posts/<id>/likes` when opened. Shows loading, an error with a retry button, "No likes yet", and the list with "Show more" (20 more each time). |
| `src/lib/components/Community/PostCard.svelte` | On your own post, the button shows "♥ Likes (n)" and opens `PostLikesDialog` instead of calling `onlike`. The "♥ n" in the counts row shows only on your own posts. |
| `src/lib/components/Community/MediaViewer.svelte` | Same rules for its Like button and count. The likes modal opens on top of the viewer. |
| `src/routes/(app)/community/+page.svelte` | Real `toggleLike`: flips `likedByMe` straight away (there's no count to change), then sends `PUT` or `DELETE`. On failure it reverts and shows a toast, with a 429 getting its own message. Extra clicks are ignored while a request for that post is running. Remove the "Likes aren't saved yet" note. |
| `PostComposer` / the new-post flow | A new post gets `isMine: true`, so its button opens the modal straight away. I'll check how a new post enters the feed and set it there. |

## 8. Decisions I'd make for you, and risks

- **404, not 403,** for deleted or hidden posts and for non-owners asking for the list. That way
  the endpoint doesn't reveal what exists.
- **"Can't like your own post" is enforced by the server, not the database.** No like rows
  exist yet (likes were never saved), so there are no old own-post likes to clean up.
- **The owner's count is as of page load.** It isn't updated live. Opening the modal shows the
  current list, and I'll update the count on the button from it when the modal loads.
- **No stored counts.** This follows `docs/community_posts_schema.md`.
- **Group posts** aren't loaded anywhere yet. When they are, like, unlike and the list will need
  a group-membership check, otherwise a non-member could like a group post by guessing its id.
  I'll leave a comment in the endpoints saying so.
- **Blocks** (later): `findVisiblePost` gets the block rule, and `listPostLikers` must leave out
  blocked people. I'll leave comments in both places.
