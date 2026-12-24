import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  projectId: text("project_id").primaryKey(),
  accountId: text("account_id").notNull(),
  name: text("name").notNull(),
  businessType: text("business_type").notNull(),
  adminContact: text("admin_contact").notNull(),
  escrowKeyId: text("escrow_key_id").notNull(),
  escrowAlgorithm: text("escrow_algorithm").notNull(),
  escrowPublicKey: text("escrow_public_key").notNull(),
  custodyMode: text("custody_mode").notNull().default("assisted"),
  licenseState: text("license_state").notNull().default("trial"),
  licenseExpiresAt: timestamp("license_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectDevices = pgTable(
  "project_devices",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.projectId, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("project_devices_project_device_unique").on(t.projectId, t.deviceId),
  }),
);
