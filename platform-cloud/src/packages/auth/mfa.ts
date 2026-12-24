import { randomBytes } from "node:crypto";
import { encode as base32Encode } from "hi-base32";
import { db } from "../../db/index.js";
import { eq } from "drizzle-orm";
import { accounts, totpSecrets } from "./schema.js";

export async function enrollMfa(accountId: string): Promise<string> {
  const secretBytes = randomBytes(20);
  const secret = base32Encode(secretBytes).replace(/=/g, "");

  await db.insert(totpSecrets).values({ accountId, secret });
  await db.update(accounts).set({ mfaEnrolled: true }).where(eq(accounts.id, accountId));

  return secret;
}

// CHANGED: Use standard db.select() instead of db.query to avoid Drizzle mapping bug
export async function getMfaSecret(accountId: string): Promise<string | null> {
  const row = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, accountId)).then(r => r[0]);
  return row?.secret ?? null;
}