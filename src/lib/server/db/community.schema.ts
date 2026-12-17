import { relations, sql } from 'drizzle-orm';
import {
	pgTable,
	pgEnum,
	bigint,
	integer,
	text,
	timestamp,
	index,
	uniqueIndex,
	primaryKey,
	check,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import { user } from './auth.schema';
import { therapist } from './users.schema';

// Community posts, groups and everything attached to them. Design: docs/community_posts_schema.md
// and docs/community_groups_schema.md.
// Busy tables use bigint identity ids; columns pointing at therapist/user stay text (their ids
// are UUIDs). "Deleted" (by the author) and "hidden" (by a moderator) both keep the row; every
// query that shows content must filter out rows with either set.

export const communityGroupRoleEnum = pgEnum('community_group_role', ['founder', 'admin', 'member']);

// active: in the group. left: left it themselves. away: left the COMMUNITY while active here;
// set back to active when they rejoin the community. removed: taken out by an admin, or unbanned.
// banned: can't rejoin until unbanned.
export const communityGroupMemberStatusEnum = pgEnum('community_group_member_status', [
	'active',
	'left',
	'away',
	'removed',
	'banned'
]);

// Public only for now: every community member can read every group.
export const communityGroup = pgTable(
	'community_group',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		// made from the name at creation; never changes on rename, so links keep working.
		// Names themselves don't have to be unique.
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		description: text('description').notNull(),
		rules: text('rules'),
		// free text typed by admins; the server trims them and drops case-insensitive duplicates
		tags: text('tags').array().notNull().default([]),
		coverS3Key: text('cover_s3_key'),
		// history only. The current founder is the 'founder' row in community_group_member.
		createdByTherapistId: text('created_by_therapist_id').references(() => therapist.id, {
			onDelete: 'set null'
		}),
		// set when the founder deletes it
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		// set when a Lumno moderator removes it
		hiddenAt: timestamp('hidden_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		index('community_group_directory_idx').on(table.createdAt, table.id),
		check(
			'community_group_name_length',
			sql`char_length(btrim(${table.name})) between 3 and 80`
		),
		check(
			'community_group_description_length',
			sql`char_length(btrim(${table.description})) >= 1 and char_length(${table.description}) <= 1000`
		),
		check(
			'community_group_rules_length',
			sql`${table.rules} is null or char_length(${table.rules}) <= 3000`
		),
		check('community_group_tags_count', sql`cardinality(${table.tags}) <= 5`)
	]
);

// One row per therapist per group, never deleted while the account exists: leaving, removal and
// bans are statuses, so history and bans always line up with the same therapist id.
export const communityGroupMember = pgTable(
	'community_group_member',
	{
		groupId: bigint('group_id', { mode: 'number' })
			.notNull()
			.references(() => communityGroup.id, { onDelete: 'cascade' }),
		therapistId: text('therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		role: communityGroupRoleEnum('role').notNull().default('member'),
		status: communityGroupMemberStatusEnum('status').notNull().default('active'),
		// when they last became active
		joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		primaryKey({ columns: [table.groupId, table.therapistId] }),
		// one founder per group
		uniqueIndex('community_group_member_founder_uq')
			.on(table.groupId)
			.where(sql`${table.role} = 'founder'`),
		index('community_group_member_therapist_idx').on(table.therapistId, table.status),
		index('community_group_member_group_idx').on(table.groupId, table.status, table.joinedAt)
	]
);

export const communityReportReasonEnum = pgEnum('community_report_reason', [
	'client_identifiable',
	'harassment',
	'spam',
	'misinformation',
	'other'
]);

export const communityReportStatusEnum = pgEnum('community_report_status', [
	'open',
	'actioned',
	'dismissed'
]);

export const communityPost = pgTable(
	'community_post',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		// the author
		therapistId: text('therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		// null = a main-feed post; set = posted in that group. A post never moves between them.
		groupId: bigint('group_id', { mode: 'number' }).references(() => communityGroup.id, {
			onDelete: 'cascade'
		}),
		// plain text as typed (emojis, URLs, line breaks). Never HTML: links are made clickable
		// when shown. Empty ('') for a media-only post; the server refuses a post with neither
		// text nor media, since a check here can't look at community_post_media.
		body: text('body').notNull(),
		editedAt: timestamp('edited_at', { withTimezone: true }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		hiddenAt: timestamp('hidden_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		index('community_post_feed_idx').on(table.createdAt, table.id),
		index('community_post_therapist_idx').on(table.therapistId, table.createdAt),
		index('community_post_group_idx').on(table.groupId, table.createdAt, table.id),
		check('community_post_body_length', sql`char_length(${table.body}) <= 5000`)
	]
);

export const communityPostMediaKindEnum = pgEnum('community_post_media_kind', ['image', 'video']);

// Photos and videos attached to a post: up to 4 items in any mix of photos and videos. The DB
// enforces the 4-item cap; the 30 MB total per post and the allowed file formats (photo and
// video types only) are enforced by the upload and create endpoints.
// No size, duration, name or extension is stored: media is shown in fixed-size boxes scaled to
// fit, the S3 key is a server-made UUID, and S3 keeps the verified content type on the object.
export const communityPostMedia = pgTable(
	'community_post_media',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		postId: bigint('post_id', { mode: 'number' })
			.notNull()
			.references(() => communityPost.id, { onDelete: 'cascade' }),
		kind: communityPostMediaKindEnum('kind').notNull(),
		s3Key: text('s3_key').notNull().unique(),
		// display order; 0–3 caps a post at 4 items
		position: integer('position').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('community_post_media_position_uq').on(table.postId, table.position),
		check('community_post_media_position_range', sql`${table.position} between 0 and 3`)
	]
);

export const communityComment = pgTable(
	'community_comment',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		postId: bigint('post_id', { mode: 'number' })
			.notNull()
			.references(() => communityPost.id, { onDelete: 'cascade' }),
		commenterId: text('commenter_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		// null = top-level comment. Set = a reply, always pointing at a TOP-LEVEL comment (one
		// level only). The server enforces that: it refuses a reply to a reply (400).
		parentCommentId: bigint('parent_comment_id', { mode: 'number' }).references(
			(): AnyPgColumn => communityComment.id,
			{ onDelete: 'cascade' }
		),
		body: text('body').notNull(),
		editedAt: timestamp('edited_at', { withTimezone: true }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		hiddenAt: timestamp('hidden_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		// Comment pages filter by post and sort by id.
		index('community_comment_post_idx').on(table.postId, table.id),
		// Loading a page's replies, and the cascade delete finding a comment's replies without a full table scan.
		index('community_comment_parent_idx').on(table.parentCommentId),
		check(
			'community_comment_body_length',
			sql`char_length(btrim(${table.body})) >= 1 and char_length(${table.body}) <= 2000`
		)
	]
);

export const communityPostLike = pgTable(
	'community_post_like',
	{
		postId: bigint('post_id', { mode: 'number' })
			.notNull()
			.references(() => communityPost.id, { onDelete: 'cascade' }),
		therapistId: text('therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		primaryKey({ columns: [table.postId, table.therapistId] }),
		index('community_post_like_therapist_idx').on(table.therapistId)
	]
);

export const communityCommentLike = pgTable(
	'community_comment_like',
	{
		commentId: bigint('comment_id', { mode: 'number' })
			.notNull()
			.references(() => communityComment.id, { onDelete: 'cascade' }),
		therapistId: text('therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		primaryKey({ columns: [table.commentId, table.therapistId] }),
		index('community_comment_like_therapist_idx').on(table.therapistId)
	]
);

// One-way follows: no approval, no status. Unfollow and "remove follower" delete the row.
// Design: docs/community_follows.md. Counts and lists are visible to their owner only, and
// queries must leave out therapists who have left the community.
export const communityFollow = pgTable(
	'community_follow',
	{
		followerId: text('follower_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		followeeId: text('followee_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		primaryKey({ columns: [table.followerId, table.followeeId] }),
		// "my followers", newest first, and the follower count
		index('community_follow_followee_idx').on(table.followeeId, table.createdAt),
		check('community_follow_not_self', sql`${table.followerId} <> ${table.followeeId}`)
	]
);

// Stored one-way (who blocked whom), but every rule applies in BOTH directions, so checks look
// up both sides. Blocking must delete follows both ways in the same transaction as this insert.
// The blocked person is never told.
export const communityBlock = pgTable(
	'community_block',
	{
		blockerId: text('blocker_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		blockedId: text('blocked_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		primaryKey({ columns: [table.blockerId, table.blockedId] }),
		// "who has blocked me", for the both-directions check
		index('community_block_blocked_idx').on(table.blockedId),
		check('community_block_not_self', sql`${table.blockerId} <> ${table.blockedId}`)
	]
);

// Table only for now: no reporting feature is built yet.
export const communityReport = pgTable(
	'community_report',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		reporterTherapistId: text('reporter_therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		// exactly one of postId / commentId / groupId is set
		postId: bigint('post_id', { mode: 'number' }).references(() => communityPost.id, {
			onDelete: 'cascade'
		}),
		commentId: bigint('comment_id', { mode: 'number' }).references(() => communityComment.id, {
			onDelete: 'cascade'
		}),
		groupId: bigint('group_id', { mode: 'number' }).references(() => communityGroup.id, {
			onDelete: 'cascade'
		}),
		reason: communityReportReasonEnum('reason').notNull(),
		details: text('details'),
		status: communityReportStatusEnum('status').notNull().default('open'),
		// the Lumno admin who handled it; kept as null if that user is removed
		resolvedByUserId: text('resolved_by_user_id').references(() => user.id, {
			onDelete: 'set null'
		}),
		resolvedAt: timestamp('resolved_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('community_report_queue_idx').on(table.status, table.createdAt),
		// one OPEN report per person per post / per comment
		uniqueIndex('community_report_open_post_uq')
			.on(table.reporterTherapistId, table.postId)
			.where(sql`${table.status} = 'open' and ${table.postId} is not null`),
		uniqueIndex('community_report_open_comment_uq')
			.on(table.reporterTherapistId, table.commentId)
			.where(sql`${table.status} = 'open' and ${table.commentId} is not null`),
		uniqueIndex('community_report_open_group_uq')
			.on(table.reporterTherapistId, table.groupId)
			.where(sql`${table.status} = 'open' and ${table.groupId} is not null`),
		check(
			'community_report_one_target',
			sql`num_nonnulls(${table.postId}, ${table.commentId}, ${table.groupId}) = 1`
		),
		check(
			'community_report_details_length',
			sql`${table.details} is null or char_length(${table.details}) <= 1000`
		)
	]
);

export const communityGroupRelations = relations(communityGroup, ({ one, many }) => ({
	createdBy: one(therapist, {
		fields: [communityGroup.createdByTherapistId],
		references: [therapist.id]
	}),
	members: many(communityGroupMember),
	posts: many(communityPost)
}));

export const communityGroupMemberRelations = relations(communityGroupMember, ({ one }) => ({
	group: one(communityGroup, {
		fields: [communityGroupMember.groupId],
		references: [communityGroup.id]
	}),
	therapist: one(therapist, {
		fields: [communityGroupMember.therapistId],
		references: [therapist.id]
	})
}));

export const communityPostRelations = relations(communityPost, ({ one, many }) => ({
	author: one(therapist, {
		fields: [communityPost.therapistId],
		references: [therapist.id]
	}),
	group: one(communityGroup, {
		fields: [communityPost.groupId],
		references: [communityGroup.id]
	}),
	media: many(communityPostMedia),
	comments: many(communityComment),
	likes: many(communityPostLike)
}));

export const communityPostMediaRelations = relations(communityPostMedia, ({ one }) => ({
	post: one(communityPost, {
		fields: [communityPostMedia.postId],
		references: [communityPost.id]
	})
}));

export const communityCommentRelations = relations(communityComment, ({ one, many }) => ({
	post: one(communityPost, {
		fields: [communityComment.postId],
		references: [communityPost.id]
	}),
	commenter: one(therapist, {
		fields: [communityComment.commenterId],
		references: [therapist.id]
	}),
	parent: one(communityComment, {
		fields: [communityComment.parentCommentId],
		references: [communityComment.id],
		relationName: 'community_comment_replies'
	}),
	replies: many(communityComment, { relationName: 'community_comment_replies' }),
	likes: many(communityCommentLike)
}));

export const communityPostLikeRelations = relations(communityPostLike, ({ one }) => ({
	post: one(communityPost, {
		fields: [communityPostLike.postId],
		references: [communityPost.id]
	}),
	therapist: one(therapist, {
		fields: [communityPostLike.therapistId],
		references: [therapist.id]
	})
}));

export const communityCommentLikeRelations = relations(communityCommentLike, ({ one }) => ({
	comment: one(communityComment, {
		fields: [communityCommentLike.commentId],
		references: [communityComment.id]
	}),
	therapist: one(therapist, {
		fields: [communityCommentLike.therapistId],
		references: [therapist.id]
	})
}));

export const communityFollowRelations = relations(communityFollow, ({ one }) => ({
	follower: one(therapist, {
		fields: [communityFollow.followerId],
		references: [therapist.id],
		relationName: 'community_follow_follower'
	}),
	followee: one(therapist, {
		fields: [communityFollow.followeeId],
		references: [therapist.id],
		relationName: 'community_follow_followee'
	})
}));

export const communityBlockRelations = relations(communityBlock, ({ one }) => ({
	blocker: one(therapist, {
		fields: [communityBlock.blockerId],
		references: [therapist.id],
		relationName: 'community_block_blocker'
	}),
	blocked: one(therapist, {
		fields: [communityBlock.blockedId],
		references: [therapist.id],
		relationName: 'community_block_blocked'
	})
}));
