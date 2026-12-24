CREATE SCHEMA IF NOT EXISTS "kms";
--> statement-breakpoint
CREATE TABLE "kms"."keys" (
	"key_id" text PRIMARY KEY NOT NULL,
	"algorithm" text NOT NULL,
	"wrapped_private_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

