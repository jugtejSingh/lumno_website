DROP INDEX "community_comment_post_idx";--> statement-breakpoint
CREATE INDEX "community_comment_parent_idx" ON "community_comment" USING btree ("parent_comment_id");--> statement-breakpoint
CREATE INDEX "community_comment_post_idx" ON "community_comment" USING btree ("post_id","id");