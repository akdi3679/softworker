import { pgSchema, text, timestamp, jsonb, integer } from "drizzle-orm/pg-core";

export const billingSchema = pgSchema("billing");

export const plans = billingSchema.table("plans", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  version: integer("version").notNull().default(1),
  state: text("state").notNull().default("active"),
  offeredInMilestone: jsonb("offered_in_milestone").notNull().$type<string[]>().default([]),
  limits: jsonb("limits").notNull(),
  moduleEntitlements: jsonb("module_entitlements").notNull().$type<string[]>().default([]),
  price: jsonb("price").notNull(),
  licenceShape: text("licence_shape").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptions = billingSchema.table("subscriptions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  planId: text("plan_id").notNull(),
  state: text("state").notNull().default("trial"), // trial | active | past_due | canceled
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  providerSubscriptionId: text("provider_subscription_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
