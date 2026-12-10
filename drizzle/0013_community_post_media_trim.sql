ALTER TABLE "community_post_media" DROP CONSTRAINT "community_post_media_size_positive";--> statement-breakpoint
ALTER TABLE "community_post_media" DROP CONSTRAINT "community_post_media_duration_kind";--> statement-breakpoint
ALTER TABLE "community_post_media" DROP COLUMN "width";--> statement-breakpoint
ALTER TABLE "community_post_media" DROP COLUMN "height";--> statement-breakpoint
ALTER TABLE "community_post_media" DROP COLUMN "duration_seconds";