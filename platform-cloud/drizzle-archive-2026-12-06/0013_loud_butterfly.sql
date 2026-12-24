CREATE TABLE "app_auth"."device_challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"device_id" text NOT NULL,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

