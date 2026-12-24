CREATE TABLE "project_devices" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"device_id" text NOT NULL,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"project_id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"name" text NOT NULL,
	"business_type" text NOT NULL,
	"admin_contact" text NOT NULL,
	"escrow_key_id" text NOT NULL,
	"escrow_algorithm" text NOT NULL,
	"escrow_public_key" text NOT NULL,
	"custody_mode" text DEFAULT 'assisted' NOT NULL,
	"license_state" text DEFAULT 'trial' NOT NULL,
	"license_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "projects"."project_devices" CASCADE;--> statement-breakpoint
DROP TABLE "projects"."projects" CASCADE;--> statement-breakpoint
ALTER TABLE "project_devices" ADD CONSTRAINT "project_devices_project_id_projects_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_devices_project_device_unique" ON "project_devices" USING btree ("project_id","device_id");--> statement-breakpoint
DROP SCHEMA "projects";

