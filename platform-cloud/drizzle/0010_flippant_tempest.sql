CREATE TABLE "app_auth"."devices" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"signing_pubkey" text NOT NULL,
	"encryption_pubkey" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

