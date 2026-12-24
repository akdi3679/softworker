import { pgSchema, text, timestamp, integer, jsonb } from "drizzle-orm/pg-core";

export const recoverySchema = pgSchema("recovery");

export const recoveryCases = recoverySchema.table("recovery_cases", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  accountId: text("account_id").notNull(),
  state: text("state").notNull().default("pending"), // pending | waiting | approved | completed | canceled
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  waitingUntil: timestamp("waiting_until", { withTimezone: true }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  approvals: jsonb("approvals").notNull().$type<Array<{ approverId: string; approvedAt: string }>>().default([]),
  alertContacts: jsonb("alert_contacts").notNull().$type<string[]>().default([]),
  cancelToken: text("cancel_token").notNull(),
  reason: text("reason"),
  cooldownUntil: timestamp("cooldown_until", { withTimezone: true }),
});

