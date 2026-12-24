import { pgSchema, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const authSchema = pgSchema("app_auth");

export const accounts = authSchema.table("accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  mfaEnrolled: boolean("mfa_enrolled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const accountContacts = authSchema.table("account_contacts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  kind: text("kind").notNull(),
  value: text("value").notNull(),
  isSignup: boolean("is_signup").notNull().default(false),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  pendingChangeAt: timestamp("pending_change_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = authSchema.table("sessions", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  deviceId: text("device_id").notNull(),
  token: text("token").notNull(),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const totpSecrets = authSchema.table("totp_secrets", {
  accountId: text("account_id").primaryKey(),
  secret: text("secret").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const devices = authSchema.table("devices", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  signingPubkey: text("signing_pubkey").notNull(),
  encryptionPubkey: text("encryption_pubkey").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deviceChallenges = authSchema.table("device_challenges", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull(),
  nonce: text("nonce").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

