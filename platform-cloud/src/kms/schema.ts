import { pgSchema, text, timestamp } from "drizzle-orm/pg-core";

export const kmsSchema = pgSchema("kms");

export const kmsKeys = kmsSchema.table("keys", {
  keyId: text("key_id").primaryKey(),
  algorithm: text("algorithm").notNull(),
  wrappedPrivateKey: text("wrapped_private_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
