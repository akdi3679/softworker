CREATE SCHEMA IF NOT EXISTS "recovery";
--> statement-breakpoint
CREATE TABLE "recovery"."recovery_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"account_id" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"waiting_until" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"approvals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"alert_contacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cancel_token" text NOT NULL,
	"reason" text
);

