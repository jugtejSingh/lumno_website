# Community follows and blocks: database tables

The tables for following (feature 7 of `docs/community.md`) and for blocking, which moves here
from feature 10. They follow the same rules as the "Rules" in `docs/community_whats_left.md` and
`docs/community_groups_schema.md`.

Both tables go in `src/lib/server/db/community.schema.ts`, built in a new migration
`drizzle/0011_community_follows.sql` (0010 is already the latest).

**IDs.** Neither table has an ID column. The primary key is the pair of therapists. Columns
pointing at a therapist are `text`, because therapists use UUIDs.

## Decisions that shape the tables

| Question                  | Decided                                                     | What it means for the tables |
| ------------------------- | ----------------------------------------------------------- | ---------------------------- |
| Kind of follow            | One-way and instant. No requests or approval.               | No status column. A row exists, or it doesn't. |
| Following yourself        | Not allowed.                                                | DB check.                    |
| Following twice           | Not possible.                                               | Primary key on the pair.     |
| Unfollow / remove follower | Both delete the row. A removed follower can follow again.  | No "removed" status. The row is simply deleted. |
| Counts                    | Only the owner sees their counts and lists.                 | No counter columns. Counts use `count(*)`, so they can't drift out of sync. |
| Leaving the community     | Rows stay, and are hidden while the person is out.          | No change to rows. Queries filter on `therapistSettings.referralVisible`. |
| Notifications             | None for follows or blocks.                                 | Nothing extra stored.        |
| Blocking                  | Applies both ways: no follows, no seeing or interacting with each other's content, hidden from the directory, and the profile gives a 404. | Its own table. Who blocked whom is stored. The rules are applied in both directions by queries. |
| Blocking and follows      | Blocking removes follows both ways. Unblocking doesn't restore them. | Follow rows are deleted in the **same `db.transaction`** as the block insert. Never as two separate writes, so a failure can't leave the follows removed without the block. |
| Two tables, not one       | Follows and blocks are kept in separate tables, not one table with a `kind` column. | A follow query can't return a block by mistake, so nobody can find out they were blocked from a follower list or count. |
| Telling the blocked person | Never.                                                     | Nothing stored for them to see. |
| Deleted account           | Its follows and blocks go with it.                          | Foreign keys cascade on delete. |

## Overview

| # | Table              | What it holds                       |
| - | ------------------ | ----------------------------------- |
| 1 | `community_follow` | Who follows whom                    |
| 2 | `community_block`  | Who has blocked whom                |

```
therapist ──< community_follow >── therapist      (follower → followee)
therapist ──< community_block  >── therapist      (blocker → blocked)
```

---

## 1. `community_follow`

| Column        | Type        | Notes                                                          |
| ------------- | ----------- | -------------------------------------------------------------- |
| `follower_id` | text        | → `therapist.id`, cascade on delete. The one doing the following. |
| `followee_id` | text        | → `therapist.id`, cascade on delete. The one being followed.   |
| `created_at`  | timestamptz | Default now. Sorts the lists, newest first.                    |

**Primary key** `(follower_id, followee_id)`. You can follow someone only once. It also covers
"who I follow", "do I follow X" and the home feed's "posts from people I follow".

**Index** `(followee_id, created_at)`. Covers "my followers" (newest first) and the follower
count.

**Check** `follower_id <> followee_id`.

## 2. `community_block`

| Column       | Type        | Notes                                                  |
| ------------ | ----------- | ------------------------------------------------------ |
| `blocker_id` | text        | → `therapist.id`, cascade on delete. The one blocking. |
| `blocked_id` | text        | → `therapist.id`, cascade on delete. The one blocked.  |
| `created_at` | timestamptz | Default now. Sorts the "Blocked people" list in Settings. |

**Primary key** `(blocker_id, blocked_id)`. Covers "who I've blocked".

**Index** `(blocked_id)`. Covers "who has blocked me". Blocks apply both ways, so every check
looks up both sides.

**Check** `blocker_id <> blocked_id`.

If both people block each other, there are two rows. That's fine. Unblocking deletes only your own
row, so the other person's block still applies.

## Relations (Drizzle)

- `communityFollow`
  - `follower` → `therapist`
  - `followee` → `therapist`
- `communityBlock`
  - `blocker` → `therapist`
  - `blocked` → `therapist`
