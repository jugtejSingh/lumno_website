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

### Flow 1 — `/community/groups` page, scrollable sidebar card, & create-group modal

Replaces the fake group data and modal browser on `/community` with a real groups directory page
and create flow.

- **Features:**
  - **Sidebar card (`GroupsCard.svelte` on `/community`):** shows the groups you've joined in a
    **scrollable list** (each group links to `/community/g/[slug]`), with a **Groups** button that
    navigates to `/community/groups` (plus updating the mobile `Groups (N)` button in
    `/community/+page.svelte` to link to `/community/groups` and retiring `BrowseGroupsDialog.svelte`).
  - **Dedicated `/community/groups` page:**
    - **Your groups** section: all groups you're an `active` member of, clicking any opens
      `/community/g/[slug]`.
    - **Explore groups** section: other public groups to discover, searchable by name/tag with live
      member counts (`count(*)`), clicking any opens `/community/g/[slug]`.
    - **Create group** button opening a **modal**: collects name (3–80 chars), description
      (1–1,000 chars), optional rules (up to 3,000 chars), and up to 5 tags (trimmed,
      case-insensitive duplicates dropped). Submitting creates the group (creator becomes `active`
      `founder` in one transaction with a unique slug) and **redirects straight to
      `/community/g/[slug]`**.
  - **Minimal `/community/g/[slug]` page shell:** renders the group header (name, description,
    rules, tags, member count) so creating or clicking a group lands on a real page right away.
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 2 — Join & leave a group

- **Features:**
  - One-click **Join**: inserts an `active` `member` row, or reactivates an existing `left` or
    `removed` row (role reset to `member`, fresh `joinedAt`). Refuses `banned` users cleanly.
  - **Leave**: sets `status = 'left'` and resets role to `member`. Refuses a `founder` until they
    hand over the role (Flow 5). Posts/comments stay visible.
  - Works on both `/community/g/[slug]` and the **Explore groups** list on `/community/groups`.
- **Stages:** Database skipped → Backend → Frontend → Review.

### Flow 3 — Group feed (`/community/g/[slug]`) & posting in a group

- **Features:**
  - Group feed on `/community/g/[slug]` listing that group's posts (`listGroupPosts`), plus
    `PostComposer` + `POST /community/posts` accepting an optional `groupId` (server checks
    `active` membership in that group).
  - Reuses `PostCard`, likes, comments, edit post, and delete post (checking group visibility).
  - Main `/community` feed includes group posts **only from groups where the viewer is an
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
  - Member list on `/community/g/[slug]` showing `Founder`, `Admin`, and `Member` badges.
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
