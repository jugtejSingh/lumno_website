# Community groups: database tables

The tables for groups, plus the changes groups need in the posts tables. Part of
`docs/community.md` (features 5 and 6), narrowed by the decisions below. Follows the same rules
as the "Rules" in `docs/community_whats_left.md`.

All of it goes in `src/lib/server/db/community.schema.ts`, built in a new migration
`drizzle/0010_community_groups.sql` (0009 is already on prod).

**IDs.** Groups use `bigint` auto-increment IDs (`generated always as identity`), like posts.
Columns pointing at a therapist stay `text`, because therapists use UUIDs. The member table has
no ID; its primary key is the pair.

## Decisions

| Question                         | Decided                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| Who can create a group           | Any community member. They become the group's **founder**.           |
| Privacy                          | **Public only** for now. Anyone in the community can read any group. |
| Joining                          | Instant, one click. No requests, no approval.                        |
| Who can post and comment         | Group members only.                                                  |
| Roles                            | **Founder**, **admin**, **member**. Any number of admins.            |
| Where group posts show           | On the group page, and in the main feed of the group's members.      |
| Deleting a group                 | **Only the founder.**                                                |
| Admin powers                     | Remove any post or comment in the group; remove and ban members; make members admin. |
| Admin vs admin                   | Only the founder can demote, remove or ban an admin.                 |
| Founder leaving                  | The founder hands the founder role to another member first, then can leave. |
| Founder gone without handing over | Founder passes to the longest-serving admin; if there are none, the longest-serving member. |
| Group info                       | Name (duplicates allowed), description, rules, up to 5 free-text tags, cover image. |
| Leaving the community            | Hides everything of yours (posts, comments, likes) and sets your group rows to `away`. Rejoining restores it all, as a normal member. |
| Membership rows                  | **Never deleted.** Leaving, removal and bans are statuses on the same row. One row per therapist per group, forever. |
| Bans                             | Just the banned status; no who, when or reason.                      |
| Invites                          | **Not now.** Added later.                                            |
| Pinned posts                     | Not now.                                                             |

## Overview

| # | Table / change              | What it holds                                 |
| - | --------------------------- | --------------------------------------------- |
| 1 | `community_group`           | The group itself                              |
| 2 | `community_group_member`    | Who is in the group, their role, or a ban     |
| 3 | `community_post` (change)   | `group_id` column                             |
| 4 | `community_report` (change) | Groups can be reported too                    |

```
therapist ──< community_group_member >── community_group
                (role: founder/admin/member)   │
                                               ├──< community_post (group_id; null = main feed)
                                               │
                                               └──< community_report (group_id)
```

---

## 1. `community_group`

| Column                    | Type        | Notes                                                        |
| ------------------------- | ----------- | ------------------------------------------------------------ |
| `id`                      | bigint, PK  | auto-increment                                               |
| `slug`                    | text        | unique; the URL `/community/g/[slug]`                        |
| `name`                    | text        | 3–80 characters (DB check)                                   |
| `description`             | text        | 1–1,000 characters (DB check)                                |
| `rules`                   | text        | optional, up to 3,000 characters (DB check)                  |
| `tags`                    | text[]      | topic tags for search, 0–5 (DB check), default empty. **Free text** typed by admins; the server trims them and drops case-insensitive duplicates |
| `cover_s3_key`            | text        | optional banner image in the existing S3 bucket              |
| `created_by_therapist_id` | text        | → `therapist.id`. History only: who made it. **Set to null** if that therapist is deleted. The current founder is in the member table. |
| `deleted_at`              | timestamptz | set when the **founder** deletes it; row stays               |
| `hidden_at`               | timestamptz | set when a **Lumno moderator** removes it                    |
| `created_at`              | timestamptz |                                                              |
| `updated_at`              | timestamptz |                                                              |

**Index:** `(created_at, id)` for the group directory.

**Names don't have to be unique.** Two groups can share a name; the slug tells them apart.

**Slug.** Made from the name when the group is created (with a number added if it's taken). It
doesn't change when the group is renamed, so links keep working.

**No privacy column yet.** Every group is public. When private groups are added, it's one
column (`privacy`, default `public`) plus a `pending` member status.

## 2. `community_group_member`

| Column         | Type        | Notes                                              |
| -------------- | ----------- | -------------------------------------------------- |
| `group_id`     | bigint      | → `community_group.id`, deleted with the group     |
| `therapist_id` | text        | → `therapist.id`, deleted with the therapist       |
| `role`         | enum        | `founder` / `admin` / `member`                     |
| `status`       | enum        | `active` / `left` / `away` / `removed` / `banned`  |
| `joined_at`    | timestamptz | when they last became `active`                     |
| `updated_at`   | timestamptz | last role or status change                         |

**Primary key:** `(group_id, therapist_id)`, so a therapist has one row per group.

**Unique:** one `founder` per group (a partial unique index on `group_id` where
`role = 'founder'`).

The row is **never deleted** while the therapist's account exists. Because the key is the
therapist's own ID, which never changes for an account, history and bans always line up with
the same person. (Deleting the whole account still removes their rows with them.)

**Indexes:** `(therapist_id, status)` for "my groups" and the main feed,
`(group_id, status, joined_at)` for the member list and picking the longest-serving admin.

**Membership.**

| Status    | Meaning                                  | Can rejoin?               |
| --------- | ---------------------------------------- | ------------------------- |
| `active`  | in the group                             | –                         |
| `left`    | left the group themselves                | yes, one click            |
| `away`    | left the **community** while active here | comes back automatically when they rejoin the community |
| `removed` | taken out by an admin, or unbanned       | yes, one click            |
| `banned`  | banned by an admin                       | no, until an admin unbans |

- **Joining** inserts an `active` `member` row, or, if a row already exists with `left` or
  `removed`, sets it back to `active` (role `member`, new `joined_at`). A `banned` row refuses.
- **Leaving the group** sets `left`. **Being removed** sets `removed`. Both reset role to
  `member`.
- **Banning** sets `banned` (role reset to `member`). Nothing else is recorded about a ban (no
  who, when or reason). **Unbanning** sets `removed`: they can join again, but aren't put back.
- **Leaving the community** (turning off "List Me in the Community") sets every `active` row
  to `away`, after the founder handover below, with role reset to `member`. `left`, `removed`
  and `banned` rows are untouched, so leaving and rejoining the community doesn't lift a ban or
  bring back a group they chose to leave.
- **Rejoining the community** sets every `away` row back to `active` (role `member`, new
  `joined_at`). Founder and admin roles don't come back; someone else holds them by then.
- An admin can still ban an `away` row; it then stays `banned` when they rejoin.

**Leaving a group vs leaving the community.** Both are soft: nothing is deleted.

- **Leaving a group:** only the membership changes. Their posts and comments in that group
  **stay visible**.
- **Leaving the community:** everything of theirs is **hidden** while they're out: posts
  (main feed and groups), comments and likes. It all comes back if they rejoin. This is a read
  rule (every query that shows content checks the author is still a community member), not a
  change to the content rows.
- `status` is an enum, so `pending` and `invited` can be added later.

**Who can do what** (the server enforces this; all checks go through one `groupRole()` helper,
never inline string comparisons):

| Action                                   | Founder | Admin | Member |
| ---------------------------------------- | ------- | ----- | ------ |
| Post and comment in the group            | ✓       | ✓     | ✓      |
| Edit name, description, rules, tags, cover | ✓     | ✓     |        |
| Remove any post or comment in the group  | ✓       | ✓     |        |
| Remove or ban a member                   | ✓       | ✓     |        |
| Make a member an admin                   | ✓       | ✓     |        |
| Demote, remove or ban an admin           | ✓       |       |        |
| Hand over founder                        | ✓       |       |        |
| Delete the group                         | ✓       |       |        |
| Leave the group (sets `left`)            | after handing over | ✓ | ✓ |

**The founder role.**

- **Hand over:** in one transaction, the chosen member becomes `founder` and the old founder
  becomes `admin`. The old founder can then leave.
- **Founder gone without handing over:** when the founder's account is deleted (their row is
  removed with them) or they leave the community (turn off "List Me in the Community"), the
  server gives `founder` to the longest-serving admin, or the longest-serving member if there are
  no admins. If they rejoin the community later, they are back in the group as a `member`.
- **No one left:** if the last `active` member goes, the group stays, with no founder, until the Lumno
  team removes it.

## 3. Change to `community_post`

| Column     | Type   | Notes                                                               |
| ---------- | ------ | ------------------------------------------------------------------- |
| `group_id` | bigint | → `community_group.id`. **Null = a main-feed post.** If a group row is ever really removed, its posts go with it |

**New index:** `(group_id, created_at, id)` for a group's feed.

A post lives in exactly one place: the main feed, or one group. It can't be moved between them.
Group posts also show in the main feed of people who are `active` members of that group.

## 4. Change to `community_report`

| Column     | Type   | Notes                                       |
| ---------- | ------ | ------------------------------------------- |
| `group_id` | bigint | set when reporting a whole group            |

- The "exactly one target" check becomes: **exactly one of** `post_id` / `comment_id` /
  `group_id` is set.
- **New unique index:** one open report per reporter per group, the same as for posts and
  comments.

---

## Decided against (for now)

| Thing                                   | Why not                                                          |
| --------------------------------------- | ---------------------------------------------------------------- |
| Private and secret groups               | Public only to start. Private is one column + one status later.  |
| Invites                                 | Added later, as an `invited` status on the member row.           |
| Moderator role                          | Founder + admins is enough.                                      |
| Pinned posts                            | Not now; a `pinned_at` column on posts when wanted.              |
| `member_count` stored on the group      | Counting at read time is fast at this size; stored counts drift. |
| Tags as their own table                 | A `text[]` column is enough for 5 tags and simple search.        |
| Questions on join requests, post approval queue | v2.                                                      |
| Group chats, events, files              | v2.                                                              |
| Auto-created groups for organizations   | Maybe later; groups stay separate from `organization`.           |

## Rules that apply to all of these

- **"Deleted" and "hidden" both remove a group from view**, along with its posts. Every query
  that shows groups or group posts filters out groups with either set.
- **Members only.** Groups exist inside the community. Only community members
  (`referral_visible` on) can see or join any group.
- **One permission check.** Every group page load and group post query goes through
  `canViewGroupContent(therapistId, group)` in `src/lib/server/community/permissions.ts`.
