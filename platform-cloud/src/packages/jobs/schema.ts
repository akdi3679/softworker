import { pgSchema, text, timestamp, jsonb, integer } from "drizzle-orm/pg-core";

export const jobsSchema = pgSchema("jobs");

export const backgroundJobs = jobsSchema.table("background_jobs", {
  id: text("id").primaryKey(),
  type: text("type").notNull(), // e.g., 'app_registration'
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("pending"), // pending, processing, completed, failed
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
