import { pgSchema, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const opsSchema = pgSchema("ops");

export const staffAccounts = opsSchema.table("staff_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("support-read"),
  mfaEnrolled: boolean("mfa_enrolled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const staffSessions = opsSchema.table("staff_sessions", {
  id: text("id").primaryKey(),
  staffId: text("staff_id").notNull().references(() => staffAccounts.id, { onDelete: "cascade" }),
  refreshToken: text("refresh_token").notNull().unique(),
  tokenFamily: text("token_family").notNull(),
  isRevoked: boolean("is_revoked").notNull().default(false),
  reusedAt: timestamp("reused_at", { withTimezone: true }),
  ipAddress: text("ip_address"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

