# Community

A Facebook-style space where therapists post, comment, react, follow each other, and create and
join groups. It grows out of the existing `/community` page, which is currently only the referral
directory.

## Ground rules that apply to every feature

These are what make this different from copying Facebook.

- **Therapists only.** Clients never see anything in the community, and nothing in it is visible to
  logged-out visitors or search engines. Every load and action checks `locals.therapistId`, and
  community routes live under `(app)`, never `(portal)`.
- **No client data.** The space is professional, and the biggest risk is a therapist posting
  something that identifies a client. The product discourages it (guidelines, a warning when
  posting about cases, a report reason for it). It never links community content to the
  client, appointment or notes tables.
- **Prod app.** All schema changes go through `npm run db:generate` / `db:migrate`. New tables go
  in `src/lib/server/db/community.schema.ts`, exported from `schema.ts`.
- **No realtime infrastructure.** We're on Vercel serverless. Feeds and notifications refresh on
  navigation and through light polling. No websockets in v1.
- **Soft delete.** Posts, comments and groups get a `deletedAt` column instead of being removed,
  so reports and moderation still have something to point at.
- **Cursor pagination** (`createdAt` + `id`) for anything that's a feed. The page-number
  pagination in `listReferralTherapists` is fine for the directory, but it breaks on feeds that
  change while you scroll.

## Code layout (applies throughout)

- Schema: `src/lib/server/db/community.schema.ts`
- Server logic: `src/lib/server/community/` (`posts.ts`, `comments.ts`, `groups.ts`, `follows.ts`,
  `notifications.ts`, `moderation.ts`, `permissions.ts`)
- Routes: `src/routes/(app)/community/…`
- Components: `src/lib/components/community/`
- Rate limiters: new `Ratelimit` instances in `src/lib/server/rateLimit.ts`

---

## Phase 1: Foundations

### 1. Joining the community (the Community tab) — built

**Decided:** membership is the existing `therapistSettings.referralVisible` switch ("List Me in
the Community" in Settings). On means you're a member: you're listed, and you can open the
Community tab. Off means you're not a member: you're hidden, and the tab only shows the join page.
There are no new columns and no migration, and everyone listed before this change is a member.

Joining gets you into the **tab**. It does **not** put you in any group. Groups have their own
membership and approval (features 5–6).

**Includes**

- The profile is still built in **Settings → Community Profile**, as before.
- **The switch can't be turned on without a bio and at least one specialty.** The switch is locked
  in the UI, and the Settings save action refuses it on the server. Photo, session format, location,
  years and rate are optional.
- **The join page** (`/community/join`): anyone who opens `/community/*` without being a member is
  redirected there. It shows what's missing, links to Settings, and lists the community guidelines.
  Turning the switch on counts as agreeing to them.
- Turning the switch off takes you out of the community straight away.

**Excludes**

- Recording when someone joined or which guidelines version they accepted. Add a column for it if
  the guidelines ever change in a way everyone must re-accept.
- A join button on the Community tab. Joining only happens through the switch in Settings.

**Code**

- `src/lib/community.ts`: required fields (`missingCommunityFields`) and the guidelines text.
- `src/lib/server/communityMembership.ts`: `isCommunityMember`, plus `requireCommunityMember`,
  which **every future community form action must call**, because layout loads don't run for
  actions.
- `src/routes/(app)/community/+layout.server.ts`: the redirect gate.
- `src/routes/(app)/settings/+page.server.ts`: the server-side check before `referralVisible` can be
  saved as on.

### 2. Posts

**Includes**

- Text posts in markdown, rendered with the existing `renderMarkdown` (sanitized).
- Up to 4 images per post, uploaded straight to S3 with `presignedPost` under a `community/` key
  prefix, then confirmed with `headObject`.
- Links appear as plain links.
- Edit (shows "edited"), and delete (soft delete).
- A post goes to either the author's profile/main feed or a single group.
- An optional "case discussion" flag. It shows a de-identification reminder before posting, and
  a badge on the post.

**Excludes**

- Video, polls, GIFs, link-preview cards that fetch remote pages (they can be added later, but
  fetching pages server-side has SSRF risk).
- Sharing or reposting other posts (v2).
- Scheduled posts and drafts.
- Per-post audience pickers like "friends except…". Where a post appears is decided only by
  whether it's in a group.

**Approach**

- Tables: `community_post` (id, authorTherapistId, groupId nullable, body, isCaseDiscussion,
  editedAt, deletedAt, timestamps, and denormalized `commentCount` / `reactionCount`), plus
  `community_post_image` (postId, s3Key, width, height, position).
- Body length check in the DB as well as in the form action (like the `check` constraints in
  `resources.schema.ts`).
- Images are served through `signedUrl` because the bucket is private. Cache the signed URLs per
  request.
- Rate limit: about 10 posts per hour per therapist.

### 3. Comments and reactions

**Includes**

- Comments on posts, with one level of replies (comment → reply, no deeper).
- Edit and delete your own comments. The post author can delete comments on their post.
- Reactions on posts and comments from a small, profession-appropriate set (for example: like,
  support, insightful). One reaction per person per item, and you can change it.
- "Who reacted" list.

**Excludes**

- Infinitely nested threads.
- Images in comments (v1).
- Laughing or angry reactions. They read badly on case discussions.

**Approach**

- Tables: `community_comment` (postId, parentCommentId nullable, but only one level allowed, which
  the server enforces), and `community_reaction` (therapistId, targetType enum
  `post|comment`, targetId, kind enum), unique on (therapistId, targetType, targetId).
- Update the counters in the same transaction as the insert or delete.
- Reactions are progressively enhanced form actions (the `enhance.ts` pattern), with optimistic
  UI.

### 4. Feed

**Includes**

- A home feed at `/community` with posts from people you follow, groups you're in, and your own
  posts, newest first.
- A "Discover" tab with recent posts from public groups and from therapists you don't follow yet.
- Infinite scroll or "load more" using a cursor.

**Excludes**

- Algorithmic or engagement-based ranking, ads or "suggested for you" ML. It's chronological only.
- A separate stories or reels-style feed.

**Approach**

- Fan-out on read: a single query with
  `WHERE (author IN follows OR group_id IN my_groups OR author = me) AND deleted_at IS NULL`,
  ordered by `(created_at, id)`, with indexes on `(author_therapist_id, created_at)` and
  `(group_id, created_at)`. At our scale this is fine. Only consider a materialized feed table if
  it gets slow.
- Exclude blocked users and posts with hidden status in the same query.

---

## Phase 2: Groups

### 5. Groups: browsing and joining

**Includes**

- A group directory at `/community/groups` with search by name and topic tag.
- Group page at `/community/g/[slug]` with its feed, about section, rules and member list.
- Two kinds of privacy:
  - **Public:** anyone in the community can see posts. Joining is instant.
  - **Private:** non-members see only the name, description and member count. Joining needs admin
    approval.
- Request to join, cancel a request, leave.
- Admins can invite therapists, who get a notification to accept.

**Excludes**

- "Secret" or hidden groups that don't show up in search (v2 if anyone asks).
- Membership questions on join requests (v2).
- Groups that include clients or outside people.

**Approach**

- Tables: `community_group` (id, slug unique, name, description, rules, privacy enum, coverS3Key,
  createdByTherapistId, memberCount, deletedAt) and `community_group_member` (groupId,
  therapistId, role enum `admin|moderator|member`, status enum
  `active|pending|invited|banned`, joinedAt), unique on (groupId, therapistId).
- `canViewGroupContent(therapistId, group)` in `permissions.ts` is the one check that every
  group load and post query goes through.
- Keep this separate from `organization`. An org is a practice with billing. A group is a
  community space. Optionally, give each org an auto-created private group later.

### 6. Creating and running groups

**Includes**

- Any community member can create a group. They become its admin.
- Admins: edit details and rules, approve or deny requests, promote or demote moderators, remove
  or ban members, delete any post or comment in the group, pin up to 3 posts.
- Moderators: approve requests, delete posts and comments, remove members (but not admins).
- Transfer admin. A group always keeps at least one admin, so the last admin can't leave without
  transferring.
- Delete the group (soft delete, admin only).

**Excludes**

- Post approval queues ("all posts need admin approval") — v2.
- Group chats, group events, group files sections — v2.
- Paid groups or anything monetized.

**Approach**

- Role checks go through a single `groupRole()` helper. Never compare role strings inline in
  routes.
- Pinned posts: add a `pinnedAt` column on `community_post`, capped at 3 per group in the action.
- Rate limit group creation (about 3 per day per therapist).

---

## Phase 3: Connections and notifications

### 7. Following

**Includes**

- One-way follow (like LinkedIn or Twitter) instead of two-way friend requests. It's simpler and
  fits a professional network better.
- Follow and unfollow from profiles, posts and the directory.
- Follower and following counts and lists on profiles.

**Excludes**

- Friend requests and mutual "friends". Decided against: one-way follow covers the use case with
  half the states and UI.
- "People you may know" suggestions (v2, could use shared groups or tags).

**Approach**

- Table: `community_follow` (followerId, followeeId, createdAt), primary key on the pair, and a
  check that followerId ≠ followeeId.

### 8. Notifications

**Includes**

- In-app notifications for: comments on your post, replies to your comment, reactions (grouped,
  such as "Asha and 4 others reacted"), new followers, group join approvals and invites, and
  requests waiting for your approval (admins and mods).
- A bell with an unread count in the `(app)` layout, plus a `/community/notifications` page.
- An optional daily email digest, off by default, with a toggle in settings.

**Excludes**

- Push notifications and WhatsApp alerts for community activity.
- Real-time delivery. The count updates on navigation and with a light poll (about every 60s while
  the tab is visible).
- An email for every single event.

**Approach**

- Table: `community_notification` (recipientId, actorId, type enum, postId/commentId/groupId
  nullable, readAt, createdAt), with an index on `(recipient_id, read_at, created_at)`.
- Notifications are written in the same transaction as the action that triggers them, and never
  for your own actions.
- The digest runs as a new cron route under `src/routes/api/cron/`, using `sendEmail` /
  `wrapEmail`, and is added to `vercel.json`.

### 9. Search

**Includes**

- One search box across therapists (reusing the directory query), groups (name and description),
  and posts (body text in groups you can see).

**Excludes**

- Full-text ranking or search engines (Algolia and so on) in v1.

**Approach**

- Start with `ilike` like `listReferralTherapists` does. Switch posts to a Postgres `tsvector` and
  GIN index only when needed (that's a migration).
- Search results run through the same visibility checks as the feeds.

---

## Phase 4: Safety and moderation

Build the basic parts of this (report, block, admin delete) **alongside Phase 1**, not after. A
community launch without reporting is a liability.

### 10. Reporting, blocking and platform moderation

**Includes**

- Report a post, comment, group or therapist. Reasons include **"contains identifiable client
  information"**, plus harassment, spam, misinformation and other.
- Block a therapist: you no longer see each other's posts and comments, and they can't follow you
  or interact with your content.
- A platform admin queue (for the Lumno team) to review reports, hide content, suspend a
  therapist's community access, and remove groups.
- Content with 3+ open reports is hidden automatically until someone reviews it.
- Community guidelines page, with the version recorded when someone joins (see feature 1).

**Excludes**

- Automatic AI moderation in v1. A possible v2: an optional AI check (`ai.ts` exists) that flags
  likely client identifiers before posting. It would only flag, never auto-block.
- Appeals workflow beyond emailing support.

**Approach**

- Tables: `community_report` (reporterId, targetType, targetId, reason, details, status,
  resolvedBy, resolvedAt), `community_block` (blockerId, blockedId), and a
  `communitySuspendedAt` column on `therapistSettings`.
- A `hiddenAt` column on post, comment and group, separate from `deletedAt`.
- Platform admin = an allowlist of user IDs in env for now. No admin roles system.
- Rate limit reports to stop someone weaponising auto-hide.

---

## Later (explicitly not in v1)

- **Direct messages.** They need realtime or polling, inbox UI, abuse handling and storage of
  potentially sensitive chats. Revisit after v1. The existing referral contact flow covers
  "reach a colleague" for now.
- **Events** (peer supervision sessions, CPD talks) with RSVP and Google Calendar (the
  `googleCalendar.ts` integration exists).
- **Resharing posts**, **polls**, **link previews**, **post approval queues**, **secret groups**.
- **Marketplace, ads, stories, live video, games.** Not planned.

## Suggested build order

1. Feature 1 (access and profile) + the basic parts of feature 10 (report, block, guidelines).
2. Feature 2 (posts) + feature 4 (feed).
3. Feature 3 (comments and reactions).
4. Features 5–6 (groups).
5. Feature 7 (follow), then feature 8 (notifications).
6. Feature 9 (search), then the rest of feature 10.

Each step is one migration and one PR, with integration tests for the permission helpers (who can
see and do what), since that's where bugs would leak content.

## Open questions

- ~~When someone leaves the community, what happens to their posts and comments?~~ **Decided:**
  everything of theirs (posts, comments, likes, group memberships) is hidden while they're out,
  and comes back if they rejoin. Nothing is hard-deleted unless the whole account is. Leaving a
  single group is different: their content in that group stays visible.
- Should organizations get an automatic private group for their members?
- Who are the platform admins at launch?
