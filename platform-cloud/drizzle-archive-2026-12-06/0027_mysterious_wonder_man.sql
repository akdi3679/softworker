CREATE SCHEMA "kms";
--> statement-breakpoint
CREATE SCHEMA "app_auth";
--> statement-breakpoint
CREATE TABLE "kms"."keys" (
	"key_id" text PRIMARY KEY NOT NULL,
	"algorithm" text NOT NULL,
	"wrapped_private_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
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
--> statement-breakpoint
CREATE TABLE "app_auth"."device_challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"device_id" text NOT NULL,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_auth"."devices" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"signing_pubkey" text NOT NULL,
	"encryption_pubkey" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_auth"."sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"device_id" text NOT NULL,
	"token" text NOT NULL,
	"refresh_token" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_auth"."totp_secrets" (
	"account_id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "auth"."account_contacts" CASCADE;--> statement-breakpoint
DROP TABLE "auth"."accounts" CASCADE;--> statement-breakpoint
DROP TABLE "auth"."device_challenges" CASCADE;--> statement-breakpoint
DROP TABLE "auth"."devices" CASCADE;--> statement-breakpoint
DROP TABLE "auth"."sessions" CASCADE;--> statement-breakpoint
DROP TABLE "auth"."totp_secrets" CASCADE;--> statement-breakpoint
ALTER TABLE "ops"."staff_sessions" DROP COLUMN "device_fingerprint";--> statement-breakpoint
DROP SCHEMA "auth";
