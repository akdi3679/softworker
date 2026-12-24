CREATE TABLE "ops"."staff_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"refresh_token" text NOT NULL,
	"token_family" text NOT NULL,
	"is_revoked" boolean DEFAULT false NOT NULL,
	"reused_at" timestamp with time zone,
	"ip_address" text,
	"device_fingerprint" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_sessions_refresh_token_unique" UNIQUE("refresh_token")
);
--> statement-breakpoint
DROP TABLE "ops"."refresh_tokens" CASCADE;--> statement-breakpoint
DROP TABLE "ops"."session_families" CASCADE;--> statement-breakpoint
ALTER TABLE "ops"."staff_sessions" ADD CONSTRAINT "staff_sessions_staff_id_staff_accounts_id_fk" FOREIGN KEY ("staff_id") REFERENCES "ops"."staff_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops"."staff_accounts" DROP COLUMN "disabled_at";
