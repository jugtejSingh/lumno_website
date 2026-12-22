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
- **4c — Cover image** (upload, remove, serve). **Skipped for now (2026-12-22).** The
  `cover_s3_key` column stays, unused and always empty.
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

#### Flow 4a — Frontend: plan

- **Goal:** the founder and active admins see an **Edit group** button in the group page header.
  It opens a modal pre-filled with the current name, description, rules and tags, and saving
  calls the `updateGroup` action from the 4a backend.
- **Questions for you:**
  1. Is a separate `EditGroupDialog` OK? It copies about 60 lines of form markup from
     `CreateGroupDialog` (see the options below).
  2. Should the button sit in the header's top-right, next to "Leave group"? Admins would see
     both buttons and the founder only Edit.
  3. After saving, should it show a `Group updated` toast and close the modal?
- **Options (component):**
  - (a) **New `EditGroupDialog.svelte`** (recommended). Flow 1's code stays untouched, but the
    four fields are written twice.
  - (b) Turn `CreateGroupDialog` into a dialog for both creating and editing, with props for the
    action, the starting values and the button labels. There's no duplicate markup, but it
    changes reviewed Flow 1 code and adds `mode` branches.
- **Options (refreshing the page after a save):**
  - (a) **Let `enhance` do what it does by default** (recommended). On success it re-runs the
    page load, so `data.group` refreshes and the header shows the new values. No code to write.
    The posts list is a one-time copy, so it doesn't change.
  - (b) Copy `updatedGroup` into a local override, the same way `membershipOverride` works. It
    skips one reload but adds more state to keep in step.
- **Files:**
  - `src/lib/components/Community/EditGroupDialog.svelte` (new). Props: `open`, `onclose`,
    `group` (`id`, `name`, `description`, `rules`, `tags`).
    - When it opens, it resets the fields to the group's saved values, so a cancelled edit
      doesn't stick. Tags are joined with `", "`.
    - Posts to `?/updateGroup` with a hidden `groupId`. It shows `updateGroupError` (or a
      fallback message) inline, the same way the create dialog does.
    - On success it calls `enhance`'s own `update()`, which re-runs the load. Then it shows the
      toast and closes.
  - `src/routes/(app)/community/g/[slug]/+page.svelte`: an `editOpen` state, an **Edit group**
    button (`variant="secondary" size="sm"`) shown when
    `myStatus === 'active' && (myRole === 'founder' || myRole === 'admin')`, and the dialog.
- **Decisions / risks:** no unsaved-changes warning when closing the modal. Rules keep their
  line breaks only if the page already shows them that way; this flow doesn't change how they
  display.
- **Tests for later:** only the founder and admins see the Edit button; the modal opens
  pre-filled; the header shows the new name after saving.

#### Flow 4b — Delete group: plan (backend)

- **Goal:** only the founder can delete their group. Deleting sets `deletedAt`, which hides the
  group page, the group in every list, and its posts.
- **Already handled, nothing to change:** every group and post query already skips groups with
  `deletedAt` set: `findGroupBySlug` → 404, the directory, `GroupsCard`, `postGroupIsVisible`,
  edit post, posting into a group, and media access.
- **Questions for you:**
  1. Should it be a soft delete only, with membership rows, posts and S3 media all kept? It
     can't be undone from the app, but the data stays in the database.
  2. After a delete, should the founder be sent to `/community/groups` with a
     `Group deleted` toast?
  3. In the frontend stage, which confirm step: a plain "Delete this group?" modal, or making
     the founder type the group's name?
- **Options:**
  - (a) **Soft delete: set `deletedAt`** (recommended). One update, the existing filters
    already hide everything, and nothing is lost.
  - (b) Hard delete with cascades and S3 cleanup. That's more code, it's permanent, and it
    loses posts.
- **Your answers (approved 2026-12-21):** soft delete; redirect to `/community/groups` with a
  toast; a plain confirm modal.
- **Database:** skipped. `deleted_at` already exists.
- **Files:**
  - `src/lib/server/communityGroups.ts`: a new `deleteGroup(therapistId, rawGroupId)`.
    - It parses the id (400 if it's bad).
    - In one transaction: `findVisibleGroupInTx` (404 if the group isn't found or is already
      deleted), then `findMembershipInTx`. The viewer must be `active` with role `founder`,
      else 403 "Only the group's founder can delete it".
    - It sets `deletedAt` and `updatedAt` to now and returns `{ ok: true }`.
  - `src/routes/(app)/community/g/[slug]/+page.server.ts`: a new `deleteGroup` action. It reads
    `groupId`, returns `fail(status, { deleteGroupError })` on failure, and on success calls
    `redirect(303, '/community/groups')`, the same way `createGroup` redirects.
- **Decisions / risks:** no rate limit. The deleted group's slug stays taken, so a new group
  with the same name gets a different slug (`pickAvailableSlug` already handles that).
- **For Flow 6:** the founder handover there must skip deleted groups.
- **Frontend (next stage, outline only):** a **Delete group** button that only the founder
  sees, a confirm modal, and the toast plus redirect.
- **Tests for later:** an admin or member gets 403; a group that's already deleted gets 404; a
  deleted group's page gives 404 and its posts disappear from the main feed.

#### Flow 4b — Delete group: plan (frontend)

- **Goal:** the founder sees a **Delete group** button on the group page. They confirm in a plain
  modal, then land on `/community/groups` with a `Group deleted` toast.
- **Questions for you:**
  1. Which confirm modal: the browser's own `confirm()`, as `PostCard` uses for deleting a post, or
     our own `Dialog`?
  2. Button text: `Delete group`, styled `secondary` next to `Edit group`? `Button` has no red
     "danger" variant. Should I add one, or leave it for later?
- **Options:**
  - (a) **Native `confirm('Delete this group? This can't be undone.')`** inside the form's
    `enhance` callback (recommended). It's about 25 lines in `+page.svelte`, it needs no new
    component, and it works the same way as post delete. Con: it looks like the browser, not
    like our app.
  - (b) A new `DeleteGroupDialog.svelte` built on `Dialog`, with Cancel and Delete buttons and
    an error line, like `EditGroupDialog`. Con: about 80 more lines and one more component.
- **Files (option a):** `src/routes/(app)/community/g/[slug]/+page.svelte`:
  - Shows `canDelete = myStatus === 'active' && myRole === 'founder'`.
  - Adds a `<form action="?/deleteGroup">` with a hidden `groupId` and a `Delete group` button
    (`Deleting…` while the request runs), next to `Edit group`.
  - The `enhance` callback calls `cancel()` if the founder says no to the confirm.
  - On a `redirect` result it shows `toast.success('Group deleted')`, then
    `applyAction(result)`.
  - On `failure` it shows a `toast.error` with `deleteGroupError`, or a fallback message.
- **Decisions / risks:** I'd show the toast just before navigating. Sonner's toaster sits in the
  layout, so the toast stays on screen after the page changes.
- **Your answers (approved 2026-12-22):** option (a), native `confirm()`; grey `secondary`
  button, no danger variant.
- **Tests for later:** only the founder sees Delete; cancelling the confirm sends nothing; after
  a delete the founder lands on `/community/groups` and sees the toast.

#### Flow 4b — Delete group: change (own modal instead of `confirm()`)

- **Approved 2026-12-22:** inline `Dialog` in `g/[slug]/+page.svelte`, no new component. Error
  shows inside the modal (stays open); default button colour, no danger variant. Other
  `confirm()` uses queued in `docs/queue.md`, one at a time.
- **Change:** header button opens the modal; the `?/deleteGroup` form moves into it with
  Cancel + Delete group; `submitDeleteGroup` drops `confirm()`/`cancel()`; failures set
  `deleteError` instead of a toast.
- **Tests for later:** modal opens on click; Cancel sends nothing; failure keeps modal open with
  the error.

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

### Flow 4a — Frontend

One real bug in the success path; the rest is minor. `canEdit` and the button match the plan, failure/error paths keep the typed values, and the header refreshes after a save (`group` is re-derived from the new `data.group`, with or without `membershipOverride`).

- **bug** `src/lib/components/Community/EditGroupDialog.svelte:59,76` — `update()` resets the `<form>` *before* it awaits `invalidateAll()`, and Svelte 5 `bind:value` follows the reset, so all four fields go blank while the load re-runs. `submitting` is already `false`, so Save is clickable again with empty fields (it gives a 400). Fix: `await update({ reset: false })`, and set `submitting = false` only after it. Now. **Fixed 2026-12-21.**
- **nit** `src/lib/components/Community/EditGroupDialog.svelte:42-46` — the `$effect` also tracks `group.*` (read inside `fillFieldsFromGroup`), so any reload of the page data while the modal is open would overwrite what the user typed. Today that only happens right after a save, when the modal is closing anyway. Wrap the call in `untrack(...)` so it only depends on `open`. Now.
- **nit** `src/lib/components/Community/EditGroupDialog.svelte:76-78` — a `redirect` result (e.g. an expired session) falls through to `update()`, which navigates away, and then still shows "Group updated". Handle it like the create dialog does (`applyAction` + return). Now.
- **nit** `src/lib/components/utils/Dialog.svelte:31` — the shared dialog doesn't move focus inside on open, has no Escape key, and isn't linked to its title (`aria-labelledby`). Existed before this flow and affects every dialog; log only.

### Flow 4b — Backend

Nothing serious. Auth matches the plan (bad id → 400, deleted/hidden group → 404, only an `active` `founder` → 403, all in one transaction); the action redirects like `createGroup`; type-check clean apart from the 2 known test calls. The "hidden everywhere" claim holds: group page (`findGroupBySlug` → `canViewGroupContent`, and `listGroupPosts` only runs after it), directory and `GroupsCard` (`communityGroups.ts:242,285`), main feed (`communityPosts.ts:143`), likes, like list, comment list and add comment (`findVisiblePost`), media route (`media/[mediaId]/+server.ts:32`), edit post (`communityPosts.ts:361`), posting (`communityGroups.ts:795`), join/leave/update (`findVisibleGroupInTx`). No post permalink page, reports or notifications code reads groups yet.

- **nit** `src/lib/server/communityComments.ts:327` — `editComment` has no post or group check, so a crafted request can still edit your own comment on a deleted group's post. Nothing is shown to anyone (the comments can't be listed), and it was already true for hidden posts. Ignore. Now.
- **nit** `src/lib/server/communityGroups.ts:736` — a founder can't delete a group a moderator has hidden (404). Probably fine. Now (no change needed).

### Flow 4b — Frontend

Nothing serious. Matches the plan: `canDelete` is `active` + `founder` only, `cancel()` on a "no" sends nothing, the toast fires before `applyAction` and the root-layout `Toaster` keeps it on screen, failure/error results reset `deleting` and show `deleteGroupError` or the fallback.

- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:130` — any `redirect` result shows "Group deleted", including the hooks' `/(app)` gate sending an expired session to `/login`. Check `result.location === '/community/groups'` before the toast if it bothers you. Same pattern as the 4a `EditGroupDialog` nit. Now.
- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:139-146` — the failure-message lookup copies `readErrorMessage` (line 84) with a different key (`deleteGroupError` vs `groupMessage`); a `key` parameter on the helper would remove the copy. Now.

### Flow 4b — Frontend change (own modal)

Nothing serious. The form only mounts while the modal is open, `deleting` blocks a double submit and closing mid-request, and the error shows inline with `role="alert"`.

- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:150-157` — if someone else already deleted the group (404) or the founder role changed (403), the modal just shows that message, and the user has to close it and reload. Edge case. Now (no change needed).
- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:249-266` — the modal isn't wrapped in `canDelete`, so a founder handover while it's open leaves it open and the delete gets a 403. Later: Flow 5.
- **nit** `src/routes/(app)/community/g/[slug]/+page.svelte:137-142` — after a redirect `deleting` stays `true`, so if `applyAction` throws the modal is stuck on "Deleting…". Very rare. Ignore.
