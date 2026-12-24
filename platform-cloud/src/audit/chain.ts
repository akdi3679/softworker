import { createHash } from "node:crypto";
import canonicalize from "canonicalize";
import { desc } from "drizzle-orm";
import { auditEntries } from "./schema.js";

export const AUDIT_TAG = "platform.audit.v1";
export const GENESIS_PREV_HASH = "0".repeat(64);

/** The hashed pre-image: exactly eight fields, no audit_seq, no hash. */
export type AuditEntry = {
  event_sequence: number | null;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_id: string;
  payload: string;
  prev_hash: string;
  created_at: string;
};

export type AuditDraft = Omit<AuditEntry, "prev_hash" | "payload"> & {
  payload: unknown;
};

export function nowZ(): string {
  return new Date().toISOString();
}

export function computeHash(entry: AuditEntry): string {
  if (!/^[0-9a-f]{64}$/.test(entry.prev_hash)) {
    throw new Error("prev_hash must be lowercase 64-character hex");
  }
  const jcs = canonicalize(entry);
  if (jcs === undefined) throw new Error("canonicalize failed");
  return createHash("sha256")
    .update(AUDIT_TAG)
    .update(entry.prev_hash)
    .update(jcs)
    .digest("hex");
}

/** Append inside the caller's transaction. Returns the new hash. */
export async function appendAudit(tx: any, draft: AuditDraft): Promise<string> {
  const rows = await tx
    .select({ hash: auditEntries.hash })
    .from(auditEntries)
    .orderBy(desc(auditEntries.auditSeq))
    .limit(1);
  const prevHash: string = rows[0]?.hash ?? GENESIS_PREV_HASH;

  const payload = canonicalize(draft.payload);
  if (payload === undefined) throw new Error("canonicalize failed");

  const entry: AuditEntry = {
    event_sequence: draft.event_sequence,
    entity_type: draft.entity_type,
    entity_id: draft.entity_id,
    action: draft.action,
    actor_id: draft.actor_id,
    payload,
    prev_hash: prevHash,
    created_at: draft.created_at,
  };
  const hash = computeHash(entry);

  await tx.insert(auditEntries).values({
    eventSequence: entry.event_sequence,
    entityType: entry.entity_type,
    entityId: entry.entity_id,
    action: entry.action,
    actorId: entry.actor_id,
    payload: entry.payload,
    prevHash: entry.prev_hash,
    hash,
    createdAt: entry.created_at,
  });
  return hash;
}
