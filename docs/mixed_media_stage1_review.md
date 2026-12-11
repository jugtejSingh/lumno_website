# Mixed media posts: Stage 1 (database) review

Scope: uncommitted changes to `src/lib/server/db/community.schema.ts`,
`drizzle/0014_community_post_media_multiple_videos.sql`, `drizzle/meta/0014_snapshot.json`,
`drizzle/meta/_journal.json` and `docs/community_posts_schema.md`.

## Summary

The stage is correct and minimal. The migration is a single `DROP INDEX` of the index created in
`0012`. The 0014 snapshot differs from 0013 only by that index and the id/prevId chain, and the
journal entry is consistent. No blocking problems. The findings below are mostly app code that
still enforces or describes "one video on its own". Stages 2 and 3 must change it. Until then
the app behaves as before (the server still rejects mixes with `bad_mix`), so applying the
migration on its own is safe.

## Findings

1. **medium**: `src/lib/server/communityMedia.ts:113-125` (`isAllowedMediaMix`), `:34-35`
   (`bad_mix` error type), `:160-161`. The server still rejects any post where a video is
   mixed with anything else. The new behaviour can't happen until Stage 2 removes or replaces
   this check. Stage 2 must handle it.
2. **medium**: `src/lib/communityMedia.ts:11` `MAX_VIDEO_BYTES = 100 * 1024 * 1024` (and the
   per-kind limit at `:28-29`). A single video can be 100 MB, which conflicts with the new 30 MB
   per-post total. The DB does not enforce the total, so Stage 2 must add the total check and
   lower or reconcile the per-file limits. The doc already claims the 30 MB rule (see 6).
3. **low**: `src/routes/(app)/community/posts/+server.ts:19`. The `bad_mix` message "A video
   has to be posted on its own, without photos" will be wrong once mixing is allowed. Remove or
   reword it in Stage 2.
4. **low**: stale comments and messages claiming one video max. Stages 2 and 3 must update:
   - `src/lib/communityMedia.ts:13`: "up to this many photos, or exactly one video on its own"
   - `src/lib/types/community.ts:12` and `:39`: "up to 4 photos, or 1 video"
   - `src/lib/server/communityMedia.ts:31`, `:34`, `:113`
   - `src/lib/components/Community/PostCard.svelte:19-21`: renders only the first video
     (`post.media.find(... 'video')`). With mixed posts it would show one video and drop the
     other items. This is a functional issue, not only a comment.
   - `src/lib/components/Community/PostComposer.svelte:50-51`, `:82-90`: `canAttachMore` is
     false once a video is attached, the "A video has to be posted on its own" errors, and
     "You can attach up to N photos".
5. **low**: `drizzle/0014_community_post_media_multiple_videos.sql:1`. This is a plain
   `DROP INDEX` (no `IF EXISTS`, no `CONCURRENTLY`). It is fine here: the index certainly
   exists via `0012_sudden_quasimodo.sql:23`, drizzle runs migrations in a transaction (so
   `CONCURRENTLY` isn't allowed), and the ACCESS EXCLUSIVE lock on `community_post_media` lasts
   only as long as the catalog change. Flagged for awareness only: if prod has a long-running
   transaction touching that table, the DROP waits behind it and queues other queries behind
   itself.
6. **low**: `docs/community_posts_schema.md:91`. "All the files on a post add up to at most
   30 MB, checked against the sizes S3 stored" is written as current fact, but nothing enforces
   it yet (current limits are 10 MB/photo and 100 MB/video). It becomes accurate only after
   Stage 2. Either mark it as coming or make sure Stage 2 implements it exactly as described
   (using S3's stored sizes, e.g. HeadObject ContentLength).
7. **info**: rollback is not trivially reversible. Once any post has two or more videos,
   recreating `community_post_media_one_video_uq` (down-migration or revert) will fail until
   that data is cleaned up. Worth knowing before deploying Stage 2/3.
8. **info**: `docs/community_posts_schema.md:85`. "**Unique:** `(post_id, position)`" leaves out
   that `s3_key` is also unique (schema `:176`, and the column table says so). This gap already
   existed before this change.
9. **info**: `src/routes/(app)/community/posts/+server.ts:71-73`. The unique-violation catch
   assumes the cause is a reused S3 key. Before this change the one-video index could in theory
   have triggered it too (blocked earlier by `bad_mix`). After the change only `s3_key` and
   `(post_id, position)` can, so the message is now more accurate. Nothing to do.

## Checked, no issues

- **Snapshot drift:** `diff 0013_snapshot.json 0014_snapshot.json` shows only the new
  `id`/`prevId` and the removal of the `community_post_media_one_video_uq` entry. No other drift.
- **Snapshot chain:** 0014 `prevId` = 0013 `id` (`9e904b2d-...`).
- **Journal:** entry `idx: 14`, `version: "7"`, tag matches the SQL filename, `when` is
  later than 0013, `breakpoints: true`. Same format as earlier entries.
- **Migration SQL:** does only the one `DROP INDEX`, with the correct quoted name matching
  `0012`. Nothing else, no data changes.
- **Schema file imports:** `sql` and `uniqueIndex` are still used elsewhere (e.g. `:106-108`,
  `:182-183`, `:327-335`). No unused imports were left behind.
- **4-item cap:** still enforced in the DB by the `position between 0 and 3` check together with
  unique `(post_id, position)`. The schema comment and doc describe this correctly.
- **Tests:** nothing in `tests/` references the one-video index, `bad_mix` or video mixing.
  (`tests/unit/log.test.ts` uses code `23505` generically.) Stage 2 has no existing tests to
  update, but should add some for the new mix and the 30 MB total rules.
