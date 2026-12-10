CREATE TYPE "public"."community_post_media_kind" AS ENUM('image', 'video');--> statement-breakpoint
CREATE TABLE "community_post_media" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_post_media_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"post_id" bigint NOT NULL,
	"kind" "community_post_media_kind" NOT NULL,
	"s3_key" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"duration_seconds" integer,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_post_media_s3_key_unique" UNIQUE("s3_key"),
	CONSTRAINT "community_post_media_position_range" CHECK ("community_post_media"."position" between 0 and 3),
	CONSTRAINT "community_post_media_size_positive" CHECK ("community_post_media"."width" > 0 and "community_post_media"."height" > 0),
	CONSTRAINT "community_post_media_duration_kind" CHECK (("community_post_media"."kind" = 'video' and "community_post_media"."duration_seconds" > 0) or ("community_post_media"."kind" = 'image' and "community_post_media"."duration_seconds" is null))
);
--> statement-breakpoint
ALTER TABLE "community_post_image" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "community_post_image" CASCADE;--> statement-breakpoint
ALTER TABLE "community_post" DROP CONSTRAINT "community_post_body_length";--> statement-breakpoint
ALTER TABLE "community_post_media" ADD CONSTRAINT "community_post_media_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_post_media_position_uq" ON "community_post_media" USING btree ("post_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "community_post_media_one_video_uq" ON "community_post_media" USING btree ("post_id") WHERE "community_post_media"."kind" = 'video';--> statement-breakpoint
ALTER TABLE "community_post" ADD CONSTRAINT "community_post_body_length" CHECK (char_length("community_post"."body") <= 5000);