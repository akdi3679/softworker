import { pgSchema, text, timestamp, integer } from "drizzle-orm/pg-core";

export const backupsSchema = pgSchema("backups");

export const backups = backupsSchema.table("backups", {
  backupId: text("backup_id").primaryKey(),
  projectId: text("project_id").notNull(),
  blobId: text("blob_id").notNull(), // References the BlobStore (local folder in v1, MinIO in Phase 7)
  sizeBytes: integer("size_bytes").notNull(),
  wrappedBackupKey: text("wrapped_backup_key").notNull(), // base64, wrapped to Escrow public key
  status: text("status").notNull().default("available"), // 'available' | 'expired'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
