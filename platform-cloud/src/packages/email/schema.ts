import { pgSchema, text, timestamp, integer } from "drizzle-orm/pg-core";

export const emailSchema = pgSchema("email");

export const emailCodes = emailSchema.table("email_codes", {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    purpose: text("purpose").notNull(),  // signup | password_reset | recovery
    codeMac: text("code_mac").notNull(), // HMAC-SHA256 of the code
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});