CREATE TYPE "public"."community_report_reason" AS ENUM('client_identifiable', 'harassment', 'spam', 'misinformation', 'other');--> statement-breakpoint
CREATE TYPE "public"."community_report_status" AS ENUM('open', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TABLE "community_comment" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_comment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"post_id" bigint NOT NULL,
	"commenter_id" text NOT NULL,
	"parent_comment_id" bigint,
	"body" text NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_comment_body_length" CHECK (char_length(btrim("community_comment"."body")) >= 1 and char_length("community_comment"."body") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "community_comment_like" (
	"comment_id" bigint NOT NULL,
	"therapist_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_comment_like_comment_id_therapist_id_pk" PRIMARY KEY("comment_id","therapist_id")
);
--> statement-breakpoint
CREATE TABLE "community_post" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_post_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"therapist_id" text NOT NULL,
	"body" text NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_post_body_length" CHECK (char_length(btrim("community_post"."body")) >= 1 and char_length("community_post"."body") <= 5000)
);
--> statement-breakpoint
CREATE TABLE "community_post_image" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_post_image_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"post_id" bigint NOT NULL,
	"s3_key" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_post_image_s3_key_unique" UNIQUE("s3_key"),
	CONSTRAINT "community_post_image_position_range" CHECK ("community_post_image"."position" between 0 and 3),
	CONSTRAINT "community_post_image_size_positive" CHECK ("community_post_image"."width" > 0 and "community_post_image"."height" > 0)
);
--> statement-breakpoint
CREATE TABLE "community_post_like" (
	"post_id" bigint NOT NULL,
	"therapist_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_post_like_post_id_therapist_id_pk" PRIMARY KEY("post_id","therapist_id")
);
--> statement-breakpoint
CREATE TABLE "community_report" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_report_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"reporter_therapist_id" text NOT NULL,
	"post_id" bigint,
	"comment_id" bigint,
	"reason" "community_report_reason" NOT NULL,
	"details" text,
	"status" "community_report_status" DEFAULT 'open' NOT NULL,
	"resolved_by_user_id" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_report_one_target" CHECK (("community_report"."post_id" is null) <> ("community_report"."comment_id" is null)),
	CONSTRAINT "community_report_details_length" CHECK ("community_report"."details" is null or char_length("community_report"."details") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "community_comment" ADD CONSTRAINT "community_comment_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_comment" ADD CONSTRAINT "community_comment_commenter_id_therapist_id_fk" FOREIGN KEY ("commenter_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_comment" ADD CONSTRAINT "community_comment_parent_comment_id_community_comment_id_fk" FOREIGN KEY ("parent_comment_id") REFERENCES "public"."community_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_comment_like" ADD CONSTRAINT "community_comment_like_comment_id_community_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."community_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_comment_like" ADD CONSTRAINT "community_comment_like_therapist_id_therapist_id_fk" FOREIGN KEY ("therapist_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_post" ADD CONSTRAINT "community_post_therapist_id_therapist_id_fk" FOREIGN KEY ("therapist_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_post_image" ADD CONSTRAINT "community_post_image_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_post_like" ADD CONSTRAINT "community_post_like_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_post_like" ADD CONSTRAINT "community_post_like_therapist_id_therapist_id_fk" FOREIGN KEY ("therapist_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_reporter_therapist_id_therapist_id_fk" FOREIGN KEY ("reporter_therapist_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_comment_id_community_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."community_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_resolved_by_user_id_user_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_comment_post_idx" ON "community_comment" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "community_comment_like_therapist_idx" ON "community_comment_like" USING btree ("therapist_id");--> statement-breakpoint
CREATE INDEX "community_post_feed_idx" ON "community_post" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "community_post_therapist_idx" ON "community_post" USING btree ("therapist_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "community_post_image_position_uq" ON "community_post_image" USING btree ("post_id","position");--> statement-breakpoint
CREATE INDEX "community_post_like_therapist_idx" ON "community_post_like" USING btree ("therapist_id");--> statement-breakpoint
CREATE INDEX "community_report_queue_idx" ON "community_report" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "community_report_open_post_uq" ON "community_report" USING btree ("reporter_therapist_id","post_id") WHERE "community_report"."status" = 'open' and "community_report"."post_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "community_report_open_comment_uq" ON "community_report" USING btree ("reporter_therapist_id","comment_id") WHERE "community_report"."status" = 'open' and "community_report"."comment_id" is not null;