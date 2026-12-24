CREATE TABLE "backups"."backups" (
	"backup_id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"blob_id" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"wrapped_backup_key" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

