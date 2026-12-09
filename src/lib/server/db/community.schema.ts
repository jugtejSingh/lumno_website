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

// Community posts and everything attached to them. Design: docs/community_posts_schema.md.
// Busy tables use bigint identity ids; columns pointing at therapist/user stay text (their ids
// are UUIDs). "Deleted" (by the author) and "hidden" (by a moderator) both keep the row; every
// query that shows content must filter out rows with either set.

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
		// plain text as typed (emojis, URLs, line breaks). Never HTML: links are made clickable
		// when shown.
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
		check(
			'community_post_body_length',
			sql`char_length(btrim(${table.body})) >= 1 and char_length(${table.body}) <= 5000`
		)
	]
);

export const communityPostImage = pgTable(
	'community_post_image',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		postId: bigint('post_id', { mode: 'number' })
			.notNull()
			.references(() => communityPost.id, { onDelete: 'cascade' }),
		s3Key: text('s3_key').notNull().unique(),
		// stored so the feed can reserve the right space before the image loads
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		// display order; 0–3 caps a post at 4 images
		position: integer('position').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('community_post_image_position_uq').on(table.postId, table.position),
		check('community_post_image_position_range', sql`${table.position} between 0 and 3`),
		check('community_post_image_size_positive', sql`${table.width} > 0 and ${table.height} > 0`)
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
		// level only). The server enforces that: a reply to a reply attaches to its top comment.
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
		index('community_comment_post_idx').on(table.postId, table.createdAt),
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

// Table only for now: no reporting feature is built yet.
export const communityReport = pgTable(
	'community_report',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		reporterTherapistId: text('reporter_therapist_id')
			.notNull()
			.references(() => therapist.id, { onDelete: 'cascade' }),
		// exactly one of postId / commentId is set
		postId: bigint('post_id', { mode: 'number' }).references(() => communityPost.id, {
			onDelete: 'cascade'
		}),
		commentId: bigint('comment_id', { mode: 'number' }).references(() => communityComment.id, {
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
		check(
			'community_report_one_target',
			sql`(${table.postId} is null) <> (${table.commentId} is null)`
		),
		check(
			'community_report_details_length',
			sql`${table.details} is null or char_length(${table.details}) <= 1000`
		)
	]
);

export const communityPostRelations = relations(communityPost, ({ one, many }) => ({
	author: one(therapist, {
		fields: [communityPost.therapistId],
		references: [therapist.id]
	}),
	images: many(communityPostImage),
	comments: many(communityComment),
	likes: many(communityPostLike)
}));

export const communityPostImageRelations = relations(communityPostImage, ({ one }) => ({
	post: one(communityPost, {
		fields: [communityPostImage.postId],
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
