# Community posts: database tables

Every table needed for posts and the things around them, designed together so they ship in
**one migration**. Part of `docs/community.md` (features 2, 3 and 10).

All tables go in a new `src/lib/server/db/community.schema.ts`, exported from `schema.ts`.

**IDs.** Posts, images, comments and reports use `bigint` auto-increment IDs
(`generated always as identity`): smaller and faster than text UUIDs, and newer rows have
higher IDs, so the feed can page with `id < last_id`. Columns pointing at a therapist or user
stay `text`, because those tables use UUIDs. Like tables have no ID; their primary key is the
pair. Built in migration `drizzle/0009_community_posts.sql`.

## Overview

| # | Table                    | What it holds                            |
| - | ------------------------ | ---------------------------------------- |
| 1 | `community_post`         | The post itself                          |
| 2 | `community_post_media`   | Up to 4 photos or videos per post        |
| 3 | `community_comment`      | Comments, plus one level of replies      |
| 4 | `community_post_like`    | Who liked which post                     |
| 5 | `community_comment_like` | Who liked which comment                  |
| 6 | `community_report`       | Reports on a post or comment             |

```
therapist ──< community_post ──< community_post_media
                   │
                   ├──< community_post_like >── therapist
                   │
                   ├──< community_comment ──< community_comment_like >── therapist
                   │         └── parent_comment_id (one level of replies)
                   │
                   └──< community_report >── therapist (reporter)
                             (also points at community_comment)
```

---

## 1. `community_post`

| Column                | Type        | Notes                                                    |
| --------------------- | ----------- | -------------------------------------------------------- |
| `id`                  | bigint, PK  | auto-increment                                           |
| `therapist_id`        | text        | the author → `therapist.id`, deleted with the therapist  |
| `body`                | text        | 0–5,000 characters (DB check). See "Post text" below     |
| `edited_at`           | timestamptz | null until the author edits it; shows "edited"           |
| `deleted_at`          | timestamptz | set when the **author** deletes it; row stays            |
| `hidden_at`           | timestamptz | set when a **moderator** hides it                        |
| `created_at`          | timestamptz |                                                          |
| `updated_at`          | timestamptz |                                                          |

**Indexes:** `(created_at, id)` for the feed, `(therapist_id, created_at)` for profile pages.

**Post text.** `body` is plain text in a `text` column:

- **Emojis** work as-is (Postgres stores UTF-8).
- **Links** are stored as typed. When the post is shown, URLs are detected and turned into
  clickable links. No HTML is ever stored.
- **Line breaks** are kept.
- **Empty is allowed** (`''`) for a media-only post. A post with neither text nor media is
  refused by the server; the DB can't check that, since the media lives in another table.
- **Formatting (bold, lists, …)** isn't supported in v1. If wanted later, it can be added by
  rendering the same `text` as markdown with the existing sanitized `renderMarkdown`. That needs
  no schema change.

## 2. `community_post_media`

Photos and videos on a post. Built as `community_post_image` in `0009`, replaced by this
table in `0012`; `0013` dropped the width, height and duration columns `0012` first added;
`0014` dropped the one-video-per-post index so photos and videos can be mixed.

| Column       | Type        | Notes                                                  |
| ------------ | ----------- | ------------------------------------------------------ |
| `id`         | bigint, PK  | auto-increment                                         |
| `post_id`    | bigint      | → `community_post.id`, deleted with the post           |
| `kind`       | enum        | `image` or `video`                                     |
| `s3_key`     | text        | where the file is in the existing S3 bucket; unique    |
| `position`   | integer     | display order, 0–3 (DB check), so at most 4 per post   |
| `created_at` | timestamptz |                                                        |

**Nothing else is stored.** Media is shown in fixed-size boxes and scaled to fit, so no width,
height or duration is needed. The S3 key is a UUID made by the server, so no user file name or
extension is ever kept, and S3 holds the content type checked at upload.

**Unique:** `(post_id, position)`, and `s3_key` (a file can only be on one post).

**Rules the server enforces** (the DB can't express them simply):

- A post has **up to 4 items, photos and videos in any mix** (the DB's 0–3 position check
  also caps it at 4).
- All the files on a post **add up to at most 30 MB**, checked against the sizes S3 stored.
- **Only photo and video files** can be uploaded. Nothing else (PDFs, documents, …) can be
  attached to a post.

## 3. `community_comment`

| Column                | Type        | Notes                                                       |
| --------------------- | ----------- | ----------------------------------------------------------- |
| `id`                  | bigint, PK  | auto-increment                                              |
| `post_id`             | text        | → `community_post.id`, deleted with the post                |
| `commenter_id`        | text        | → `therapist.id`, deleted with the therapist                |
| `parent_comment_id`   | text        | null = top-level comment; set = the top-level comment it replies to |
| `body`                | text        | 1–2,000 characters                                          |
| `edited_at`           | timestamptz |                                                             |
| `deleted_at`          | timestamptz | author deleted it                                           |
| `hidden_at`           | timestamptz | moderator hid it                                            |
| `created_at`          | timestamptz |                                                             |

- **Replies are one level only.** `parent_comment_id` always points at a **top-level**
  comment, never at a reply. If someone replies to a reply, the server attaches the new reply
  to that reply's top-level comment instead (like Facebook). The server enforces this, since a
  simple DB constraint can't express it.
- **Index:** `(post_id, created_at)`.

## 4. `community_post_like`

| Column         | Type        | Notes                                  |
| -------------- | ----------- | -------------------------------------- |
| `post_id`      | text        | → `community_post.id`, deleted with it |
| `therapist_id` | text        | → `therapist.id`, deleted with it      |
| `created_at`   | timestamptz |                                        |

**Primary key:** `(post_id, therapist_id)`, so you can only like a post once.

## 5. `community_comment_like`

Same shape as post likes, with `comment_id` in place of `post_id`.
**Primary key:** `(comment_id, therapist_id)`.

> **Why two like tables instead of one shared one?** Each gets a real foreign key, so likes
> are cleaned up automatically when a post or comment goes, and the database can't hold a like
> pointing at nothing.

## 6. `community_report`

> **Table only for now.** It's created in the same migration so the schema is complete, but no
> reporting feature is built yet.

| Column                  | Type        | Notes                                                    |
| ----------------------- | ----------- | -------------------------------------------------------- |
| `id`                    | bigint, PK  | auto-increment                                           |
| `reporter_therapist_id` | text        | → `therapist.id`                                         |
| `post_id`               | text        | set when reporting a post                                |
| `comment_id`            | text        | set when reporting a comment                             |
| `reason`                | enum        | see below                                                |
| `details`               | text        | optional, up to 1,000 characters                         |
| `status`                | enum        | `open` / `actioned` / `dismissed`                        |
| `resolved_by_user_id`   | text        | the Lumno admin who handled it                           |
| `resolved_at`           | timestamptz |                                                          |
| `created_at`            | timestamptz |                                                          |

- **Exactly one of** `post_id` / `comment_id` is set (DB check constraint).
- **Reasons:** `client_identifiable` (could identify a client), `harassment`, `spam`,
  `misinformation`, `other`.
- **Unique:** one open report per reporter per post or comment, so the same person can't
  report the same thing over and over.

---

## Decided against (for now)

| Thing                                     | Why not                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| Like / comment counts stored on the post  | Counting at read time is fast at this size; stored counts drift.        |
| Save / bookmark                           | Later: one small table when wanted.                                     |
| @mentions                                 | Later, together with notifications.                                     |
| `group_id` on posts                       | Added as one column in the groups migration.                            |
| Reactions beyond "like"                   | Just likes for now.                                                     |
| Sharing / reposts, polls, link previews   | Not planned. Sharing is much later.                                     |
| Edit history, view counts                 | Not planned.                                                            |

## Rules that apply to all of these

- **"Deleted" and "hidden" both remove things from view.** Every query that shows posts or
  comments filters out rows where either is set.
- **Members only.** Everything here is visible only to community members (`referral_visible`
  on), never on a public profile to logged-out visitors.
- **One migration** creates all 6 tables. The features that use them (posting, images, comments,
  likes, reporting) can then be built one at a time without touching the schema again.
