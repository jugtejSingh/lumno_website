CREATE TYPE "public"."community_group_member_status" AS ENUM('active', 'left', 'away', 'removed', 'banned');--> statement-breakpoint
CREATE TYPE "public"."community_group_role" AS ENUM('founder', 'admin', 'member');--> statement-breakpoint
CREATE TABLE "community_group" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "community_group_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"rules" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"cover_s3_key" text,
	"created_by_therapist_id" text,
	"deleted_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_group_slug_unique" UNIQUE("slug"),
	CONSTRAINT "community_group_name_length" CHECK (char_length(btrim("community_group"."name")) between 3 and 80),
	CONSTRAINT "community_group_description_length" CHECK (char_length(btrim("community_group"."description")) >= 1 and char_length("community_group"."description") <= 1000),
	CONSTRAINT "community_group_rules_length" CHECK ("community_group"."rules" is null or char_length("community_group"."rules") <= 3000),
	CONSTRAINT "community_group_tags_count" CHECK (cardinality("community_group"."tags") <= 5)
);
--> statement-breakpoint
CREATE TABLE "community_group_member" (
	"group_id" bigint NOT NULL,
	"therapist_id" text NOT NULL,
	"role" "community_group_role" DEFAULT 'member' NOT NULL,
	"status" "community_group_member_status" DEFAULT 'active' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_group_member_group_id_therapist_id_pk" PRIMARY KEY("group_id","therapist_id")
);
--> statement-breakpoint
ALTER TABLE "community_report" DROP CONSTRAINT "community_report_one_target";--> statement-breakpoint
ALTER TABLE "community_post" ADD COLUMN "group_id" bigint;--> statement-breakpoint
ALTER TABLE "community_report" ADD COLUMN "group_id" bigint;--> statement-breakpoint
ALTER TABLE "community_group" ADD CONSTRAINT "community_group_created_by_therapist_id_therapist_id_fk" FOREIGN KEY ("created_by_therapist_id") REFERENCES "public"."therapist"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_member" ADD CONSTRAINT "community_group_member_group_id_community_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_member" ADD CONSTRAINT "community_group_member_therapist_id_therapist_id_fk" FOREIGN KEY ("therapist_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_group_directory_idx" ON "community_group" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_member_founder_uq" ON "community_group_member" USING btree ("group_id") WHERE "community_group_member"."role" = 'founder';--> statement-breakpoint
CREATE INDEX "community_group_member_therapist_idx" ON "community_group_member" USING btree ("therapist_id","status");--> statement-breakpoint
CREATE INDEX "community_group_member_group_idx" ON "community_group_member" USING btree ("group_id","status","joined_at");--> statement-breakpoint
ALTER TABLE "community_post" ADD CONSTRAINT "community_post_group_id_community_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_group_id_community_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_post_group_idx" ON "community_post" USING btree ("group_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "community_report_open_group_uq" ON "community_report" USING btree ("reporter_therapist_id","group_id") WHERE "community_report"."status" = 'open' and "community_report"."group_id" is not null;--> statement-breakpoint
ALTER TABLE "community_report" ADD CONSTRAINT "community_report_one_target" CHECK (num_nonnulls("community_report"."post_id", "community_report"."comment_id", "community_report"."group_id") = 1);