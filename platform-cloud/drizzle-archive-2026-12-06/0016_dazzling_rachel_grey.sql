CREATE TABLE "modules"."module_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"module_id" text NOT NULL,
	"version" text NOT NULL,
	"api_version" integer NOT NULL,
	"manifest" jsonb NOT NULL,
	"package_blob_id" text,
	"state" text DEFAULT 'active' NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modules"."modules" (
	"module_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "modules"."module_versions" ADD CONSTRAINT "module_versions_module_id_modules_module_id_fk" FOREIGN KEY ("module_id") REFERENCES "modules"."modules"("module_id") ON DELETE cascade ON UPDATE no action;
