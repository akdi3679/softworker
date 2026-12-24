import { bigserial, integer, pgSchema, text } from "drizzle-orm/pg-core";

export const auditSchema = pgSchema("audit");

/**
 * Principle 11 / ADR-010 / ADR-013. Same hash rule as the device:
 * SHA-256("platform.audit.v1" || prev_hash_hex || JCS(entry minus audit_seq, hash))
 *
 * created_at is TEXT (ISO-8601 Z), not timestamptz, so the canonical bytes are
 * byte-identical to the Rust chain. A timestamp type would reformat and break
 * cross-language hash equality.
 */
export const auditEntries = auditSchema.table("audit_entries", {
  auditSeq: bigserial("audit_seq", { mode: "number" }).primaryKey(),
  eventSequence: integer("event_sequence"),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  action: text("action").notNull(),
  actorId: text("actor_id").notNull(),
  payload: text("payload").notNull(),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull(),
  createdAt: text("created_at").notNull(),
});
