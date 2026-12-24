ALTER TABLE "ops"."staff_sessions" ADD COLUMN "token_family" text NOT NULL;--> statement-breakpoint
ALTER TABLE "ops"."staff_sessions" ADD COLUMN "is_revoked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ops"."staff_sessions" ADD COLUMN "reused_at" timestamp with time zone;
