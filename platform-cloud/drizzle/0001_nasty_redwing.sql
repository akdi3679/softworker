CREATE SCHEMA IF NOT EXISTS "app_auth";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "backups";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "billing";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "discovery";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "modules";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "projects";
--> statement-breakpoint
CREATE TABLE "app_auth"."accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"mfa_enrolled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_email_unique" UNIQUE("email")
);

