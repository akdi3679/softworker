CREATE SCHEMA IF NOT EXISTS "audit";
--> statement-breakpoint
CREATE TABLE "audit"."audit_entries" (
	"audit_seq" bigserial PRIMARY KEY NOT NULL,
	"event_sequence" integer,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"actor_id" text NOT NULL,
	"payload" text NOT NULL,
	"prev_hash" text NOT NULL,
	"hash" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_auth"."account_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"is_signup" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"pending_change_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

