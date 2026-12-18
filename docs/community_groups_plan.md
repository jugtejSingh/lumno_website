# Community groups — plan

Design and table rules live in `docs/community_groups_schema.md`. All database tables
(`community_group`, `community_group_member`, `community_post.group_id`, `community_report.group_id`)
already exist from migration `0010_community_groups.sql`.

## Rules across every flow

- **Members only:** Only community members (`referralVisible` on) can see, browse, join, or post in
  groups.
- **Hidden / deleted:** Every query filters out groups with `deletedAt` or `hiddenAt` set.
- **One permission layer:** All role and access checks go through shared helpers
  (`groupRole`, `canViewGroupContent`) rather than inline string checks.
- **Public only for v1:** No private/secret groups, invites, or pinned posts yet (per
  `docs/community_groups_schema.md`).

## Flows (in order)

### Flow 1 — Create a group & browse real groups

Replaces the fake group data in `src/routes/(app)/community/+page.svelte` with real database queries.

- **Features:**
  - Create a group: name (3–80 chars), description (1–1,000 chars), optional rules (up to 3,000
    chars), up to 5 tags (trimmed, case-insensitive duplicates dropped). Server generates a unique
    slug (`/community/g/[slug]`) and inserts the creator as `active` `founder` in one transaction.
  - Real `Your groups` sidebar card (`GroupsCard.svelte`) and `Browse all groups` dialog
    (`BrowseGroupsDialog.svelte`) with live member counts (`count(*)`), name/tag search, and a
    **Create group** button/modal.
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 2 — Join & leave a group

- **Features:**
  - One-click **Join**: inserts an `active` `member` row, or reactivates an existing `left` or
    `removed` row (role reset to `member`, fresh `joinedAt`). Refuses `banned` users cleanly.
  - **Leave**: sets `status = 'left'` and resets role to `member`. Refuses a `founder` until they
    hand over the role (Flow 5). Posts/comments stay visible.
  - Wired into `BrowseGroupsDialog.svelte`, `GroupsCard.svelte`, and the group page.
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 3 — Group page (`/community/g/[slug]`) & posting in a group

- **Features:**
  - Group page showing group header (name, description, rules, tags, cover banner if set, member
    count, Join/Leave button) and the group's post feed.
  - `PostComposer` + `POST /community/posts` accept an optional `groupId`; server enforces that the
    poster is an `active` member of that group.
  - Comments/likes/edit/delete on group posts reuse `PostCard`, checking group visibility.
  - Main feed (`/community`) includes group posts **only from groups where the viewer is an
    `active` member**, with a small group badge/link on each group post.
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 4 — Edit group info, cover image & delete group

- **Features:**
  - **Founder & Admins:** edit name (slug never changes), description, rules, tags, and upload or
    remove a cover image (`cover_s3_key` in the private S3 bucket, served through an authenticated
    redirect route like post media).
  - **Founder only:** delete group (sets `deletedAt`, hiding the group and its posts).
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 5 — Member list, roles, bans & founder handover

- **Features:**
  - Member list on the group page showing `Founder`, `Admin`, and `Member` badges.
  - **Founder & Admins:** remove a member (`removed`), ban/unban a member (`banned` / `removed`),
    promote a `member` to `admin`, and remove any post or comment inside the group.
  - **Founder only:** demote, remove, or ban an `admin`, and **Hand over founder** (in one
    transaction, chosen active member becomes `founder` and old founder becomes `admin`).
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 6 — Leaving & rejoining the community

- **Features:**
  - When turning off "List Me in the Community" (`referralVisible = false`), run inside one
    transaction: for each group where the therapist is `founder`, hand `founder` to the
    longest-serving `admin` (else longest-serving `member`, or leave no founder if empty), then set
    all their `active` group memberships to `away` (`role = 'member'`).
  - When turning "List Me in the Community" back on, set their `away` rows back to `active`
    (`role = 'member'`, new `joinedAt`), leaving `left`, `removed`, and `banned` rows untouched.
- **Stages:** Database skipped → Backend → Tests → Review.
