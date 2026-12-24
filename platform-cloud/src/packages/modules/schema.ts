import { pgSchema, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";

export const modulesSchema = pgSchema("modules");

export const modules = modulesSchema.table("modules", {
  moduleId: text("module_id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  state: text("state").notNull().default("active"), // active | retired
});

export const moduleVersions = modulesSchema.table("module_versions", {
  id: text("id").primaryKey(),
  moduleId: text("module_id").notNull().references(() => modules.moduleId, { onDelete: "cascade" }),
  version: text("version").notNull(),
  apiVersion: integer("api_version").notNull(),
  manifest: jsonb("manifest").notNull(),
  packageBlobId: text("package_blob_id"), // MinIO blob ID (Phase 7)
  state: text("state").notNull().default("active"),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
});
