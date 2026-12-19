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

#### Flow 3 — Backend (detail)

- **Visible post** = not deleted, not hidden, and (no group, or its group isn't deleted/hidden).
  Any community member can read a public group's posts (schema doc: "anyone in the community can
  read any group"), so likes/comments follow that same rule. Only **posting** needs `active`
  membership.
- `communityPosts.ts`:
  - `listLatestPosts(viewerId)`: main-feed posts + posts from groups where the viewer is `active`;
    each post gets `group: { slug, name } | null`.
  - `listGroupPosts(groupId)`: one group's visible posts, newest first.
  - `createPost(author, body, media, group)`: saves `groupId`; returns the group on the post.
  - `editPost`: also refuses (404) a post whose group is deleted/hidden. `deletePost` unchanged.
- `communityLikes.findVisiblePost`: adds the group check (drops the `TODO(groups)`).
- `community/media/[mediaId]`: same group check.
- `POST /community/posts`: optional `groupId`; 400 if not a valid id, 403 if the viewer isn't an
  `active` member of a visible group (`findGroupForPosting`, via `groupRole`).
- `LatestPost` type: new `group` field.
- `toFeedPost` / like-count assembly moves from `/community/+page.server.ts` into
  `$lib/server/communityFeed.ts` (`buildFeedPosts`) so `/community/g/[slug]` can reuse it.
- `/community/g/[slug]/+page.server.ts` load: adds `posts`. Like/comment/edit/delete forms post
  to the existing `/community` actions (frontend stage).

#### Flow 3 — Frontend (detail)

Already works on any page, no change needed: like, comment, edit and delete forms post to absolute
`/community?/...` actions, and the likes/comments fetches use absolute URLs.

- **Your answers (approved 2026-12-19):** only active members post (others see "Join this group to
  post"); no auto-refresh after posting (same as the main feed); group name is a link to
  `/community/g/<slug>` right below the author's name, shown whenever the post has a group.
- **Files:**
  - `src/lib/communityMediaClient.ts`: `createCommunityPost(body, keys, groupId?)` sends `groupId`
    only when it's given.
  - `PostComposer.svelte`: optional `groupId` prop, passed through.
  - `PostHeader.svelte`: when `post.group` is set, a link to the group right below the author name
    (also shows in the media viewer, which reuses `PostHeader`).
  - `/community/g/[slug]/+page.svelte`: replaces the "coming soon" card with the composer (active
    members) or the join line, then the `PostCard` list with the same like/edit/delete page
    handlers as `/community` (copied, about 20 lines), plus an empty state.
- **Decisions / risks:** the link also shows on the group's own page (you said show it whenever there's a
  group). The page handlers are copied rather than shared; a shared helper would be a refactor (logged,
  not done).

### Flow 4 — Edit group info, cover image & delete group

- **Features:**
  - **Founder & Admins:** edit name (slug never changes), description, rules, tags, and upload or
    remove a cover image (`cover_s3_key` in the private S3 bucket, served through an authenticated
    redirect route like post media).
  - **Founder only:** delete group (sets `deletedAt`, hiding the group and its posts).
- **Stages:** Database skipped → Backend → Frontend → Review.

#### Flow 4 — proposed split (each its own backend → frontend → review → commit)

- **4a — Edit group info** (name, description, rules, tags). Planned below.
- **4b — Delete group** (founder only).
- **4c — Cover image** (upload, remove, serve).
- **Database for 4a–4c: done once, nothing to change.** `cover_s3_key`, `deleted_at` and the
  info columns already exist (`0010_community_groups.sql`).
- **Your answers (approved 2026-12-19):** split and order OK; edit in a pre-filled modal like
  `CreateGroupDialog`; admins get the same Edit button as the founder.

#### Flow 4a — Edit group info: plan

- **Goal:** the founder and admins can change the group's name, description, rules and tags from
  the group page. The slug never changes, so links keep working.
- **Options (backend):** (a) an `updateGroup` form action on `/community/g/[slug]` (recommended,
  matches the "prefer form actions" rule); (b) a `PATCH` endpoint (no reason to need one).
- **Database:** skipped. All the columns already exist.
- **Backend files:**
  - `src/lib/server/communityGroups.ts`: new `updateGroupInfo(therapistId, rawGroupId, input)`.
    - Parses the id (400 if bad) and validates the fields with the existing
      `validateCreateGroupInput` (same rules as creating a group).
    - In one transaction: the group must be visible (`findVisibleGroupInTx`, else 404), and the
      viewer must be `active` with role `founder` or `admin` (`findMembershipInTx`, else 403).
    - Updates name, description, rules and tags, then returns the saved values.
  - `src/routes/(app)/community/g/[slug]/+page.server.ts`: new `updateGroup` action. Reads
    `groupId`, `name`, `description`, `rules`, `tags` the same way `createGroup` does. On failure
    it returns `fail(status, { updateGroupError, values })`, and on success `{ updatedGroup }`.
- **Decisions / risks:** no rate limit on edits (only admins can edit, and it's a prototype). The
  error message wording is the same as for creating a group.
- **Tests for later:** a non-admin gets 403, a deleted group gets 404, invalid fields get 400, and
  the slug doesn't change after a rename.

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

## Reviews

### Flow 3 — Backend

Nothing serious. Visibility check is applied on every post read path (feed, group feed, likes, comments list/add via `findVisiblePost`, media, edit); type-check clean apart from the known test calls.

- **risk** `src/lib/server/communityLikes.ts:21` — a `banned`/`removed` group member can still like and comment on that group's posts (any community member can). Fine for now by design; decide when bans exist. Later: Flow 5.
- **nit** `src/lib/server/communityGroups.ts:661` — `groupId: ""` or `false` gives 400 "Invalid group" rather than a main-feed post. Arguably correct; client just must omit the field. Now (no change needed).
- **nit** `src/routes/(app)/community/posts/+server.ts:60` — group lookup (2 queries) runs before the rate limiter, so refused requests aren't limited. Cheap queries; ignore for a prototype. Now.
- **nit** `src/lib/server/communityPosts.ts:118,153` — feeds order by `id` but the index is `(group_id, created_at, id)`, and the main feed's `OR … IN (subquery)` won't use an index well. Only matters at scale. Later.
- **nit** tests: `listLatestPosts()` without args fails type-check in 2 unit tests (known; tests come last).

### Flow 3 — Frontend

Nothing serious. Composer/join line follow live membership (join/leave updates it without reload); `groupId` only sent when set; long group names truncate with ellipsis in both the card and the media viewer.

- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:193` — banned users see "Join this group to post" but can't join. Show a "You can't post in this group" line for `banned`. Later: Flow 5.
- **nit** `src/lib/components/Community/PostHeader.svelte:26` — clicking the group link inside the media viewer on that group's own page navigates to the same URL, so the viewer stays open and the click seems to do nothing. Minor (link on own page is agreed). Now.
- **nit** `src/lib/components/Community/PostHeader.svelte:26` — the link is a stretched flex item in the column, so the whole row width is clickable, not just the name (same as `.author-name`). Add `align-self: flex-start` + `max-width: 100%` if it bothers you. Now.
- **nit** `src/lib/components/Community/PostHeader.svelte:26` — screen readers hear just the group name with no context; e.g. `aria-label="Posted in {name}"` or visible "in {name}". Now.
- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:206` — empty state reuses the `.join-hint` class (renamed from `.coming-soon`); naming only. Now.
- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:29` — `posts` is copied once with `untrack`, so a client-side navigation from one group page straight to another (component reused) would keep the old group's posts. No in-page link does that today. Edge case, ignore.

### Flow 4a — Backend

Nothing serious. Auth is right (visible group → 404, `active` founder/admin only → 403, checked in one transaction), slug never touched, status codes match the plan; type-check clean apart from the 2 known test calls.

- **nit** `src/routes/(app)/community/g/[slug]/+page.server.ts:65` — the group comes from the form's `groupId`, not the page's `[slug]`, so a post to `/g/a?/updateGroup` can edit group `b` (only if you're its founder/admin, so no hole). Same as join/leave. Now (no change needed).
- **nit** `src/routes/(app)/community/g/[slug]/+page.server.ts:69` — a missing `rules` or `tags` field reads as `''`, so it clears them (full replace, not partial). Fine while the modal always sends every field. Now.
- **nit** `src/lib/server/communityGroups.ts:673` — length checks use JS `.length` (UTF-16 units) but the DB check uses `char_length` (code points): a name like `😀a` passes the 3-char minimum in JS, then fails the DB check → 500 instead of 400. Already true for create; very rare. Now.
- **nit** `src/lib/server/communityGroups.ts:693` — race: a founder deleting the group (Flow 4b) at the same moment as an admin's edit can still save the edit onto the just-deleted group. Harmless (group stays hidden). Later: Flow 4b, ignore.
