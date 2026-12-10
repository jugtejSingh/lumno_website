CREATE TABLE "community_block" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_block_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "community_block_not_self" CHECK ("community_block"."blocker_id" <> "community_block"."blocked_id")
);
--> statement-breakpoint
CREATE TABLE "community_follow" (
	"follower_id" text NOT NULL,
	"followee_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "community_follow_follower_id_followee_id_pk" PRIMARY KEY("follower_id","followee_id"),
	CONSTRAINT "community_follow_not_self" CHECK ("community_follow"."follower_id" <> "community_follow"."followee_id")
);
--> statement-breakpoint
ALTER TABLE "community_block" ADD CONSTRAINT "community_block_blocker_id_therapist_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_block" ADD CONSTRAINT "community_block_blocked_id_therapist_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_follow" ADD CONSTRAINT "community_follow_follower_id_therapist_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_follow" ADD CONSTRAINT "community_follow_followee_id_therapist_id_fk" FOREIGN KEY ("followee_id") REFERENCES "public"."therapist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_block_blocked_idx" ON "community_block" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "community_follow_followee_idx" ON "community_follow" USING btree ("followee_id","created_at");