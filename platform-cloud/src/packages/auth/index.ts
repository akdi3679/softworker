import { Hono } from "hono";
import { randomUUID, randomBytes } from "node:crypto";
import { createPublicKey, verify as cryptoVerify } from "node:crypto";
import { z } from "zod";
import { eq, and, gt } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import * as otpauth from "otpauth";

import { db } from "../../db/index.js";
import { appendAudit, nowZ } from "../../audit/chain.js";

// 1. EXPORT these so other modules can import them
export { accounts } from "./schema.js";
export { hashPassword, verifyPassword, MIN_PASSWORD_LENGTH } from "./password.js";
export { enrollMfa, getMfaSecret } from "./mfa.js";
export { signSessionJWT, verifySessionJWT } from "./jwt.js";

// 2. LOCAL imports (clean, no duplicates)
import { 
  accounts, 
  accountContacts, 
  sessions, 
  totpSecrets, 
  devices, 
  deviceChallenges 
} from "./schema.js";
import { hashPassword, verifyPassword, MIN_PASSWORD_LENGTH } from "./password.js";
import { enrollMfa, getMfaSecret } from "./mfa.js";
import { signSessionJWT, verifySessionJWT } from "./jwt.js";

const CreateAccount = z.object({
  email: z.string().email().max(254),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(256),
});

// 3. Add totp_code as optional so Zod accepts it
const Login = z.object({
  email: z.string().email(),
  password: z.string(),
  totp_code: z.string().optional(),
});

function verifyTotp(secret: string, code: string): boolean {
  const totp = new otpauth.TOTP({ secret });
  return totp.validate({ token: code }) !== null;
}


// Middleware: requireAccount (MUST BE DEFINED BEFORE USE)
export const requireAccount: MiddlewareHandler = async (c, next) => {
  const header = c.req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return c.json({ error: "AuthorizationError" }, 401);

  const payload = await verifySessionJWT(token);
  if (!payload) return c.json({ error: "AuthorizationError", detail: "invalid or expired token" }, 401);

  const session = await db.select().from(sessions).where(eq(sessions.id, payload.sessionId)).then(r => r[0]);
  if (!session || session.expiresAt < new Date()) {
    return c.json({ error: "AuthorizationError", detail: "session revoked or expired" }, 401);
  }

  c.set("accountId", payload.accountId);
  c.set("sessionId", payload.sessionId);
  await next();
};

export const authRouter = new Hono();

// POST /v1/accounts
authRouter.post("/accounts", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = CreateAccount.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }
  const { email, password } = parsed.data;
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  const now = nowZ();

  try {
    await db.transaction(async (tx) => {
      await tx.insert(accounts).values({ id, email, passwordHash, mfaEnrolled: false });
      console.log(`[NOTIFICATION] New customer signup: ${email} (account_id: ${id})`);

      await tx.insert(accountContacts).values({
        id: randomUUID(),
        accountId: id,
        kind: "email",
        value: email,
        isSignup: true,
      });
      await appendAudit(tx, {
        event_sequence: null,
        entity_type: "account",
        entity_id: id,
        action: "create",
        actor_id: `account:${id}`,
        payload: { email },
        created_at: now,
      });
    });
  } catch (e: any) {
    console.error("❌ Signup failed with error:", e);
    const pgCode = e?.cause?.code ?? e?.code;
    if (String(pgCode) === "23505") {
      return c.json({ error: "ConflictError", detail: "email already registered" }, 409);
    }
    // Return the actual error message so we know what's broken
    return c.json({ error: "InternalServerError", detail: e.message || String(e) }, 500);
  }

  return c.json({ account_id: id, email, mfa_enrolled: false }, 201);
});

// POST /v1/accounts/mfa/enroll
authRouter.post("/accounts/mfa/enroll", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ account_id: z.string().min(1) }).safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }
  const accountId = parsed.data.account_id;

  const account = await db.select().from(accounts).where(eq(accounts.id, accountId)).then(r => r[0]);
  if (!account) return c.json({ error: "NotFoundError", detail: "no such account" }, 404);

  const secret = await enrollMfa(accountId);
  return c.json({
    secret,
    qrUri: `otpauth://totp/FoodLab:${account.email}?secret=${secret}&issuer=FoodLab`,
    mfa_enrolled: true,
  }, 201);
});

// POST /v1/accounts/sessions
authRouter.post("/accounts/sessions", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = Login.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }
  const { email, password, totp_code } = parsed.data as any;

  const account = await db.select().from(accounts).where(eq(accounts.email, email)).then(r => r[0]);
  if (!account) return c.json({ error: "AuthorizationError" }, 401);

  const valid = await verifyPassword(account.passwordHash, password);
  if (!valid) return c.json({ error: "AuthorizationError" }, 401);

   // NEW: Enforce MFA if the env var is not explicitly 'false'
  const mfaRequired = process.env.MFA_REQUIRED !== 'false';
  
  if (mfaRequired) {
    if (!account.mfaEnrolled) {
      return c.json({ error: "AuthorizationError", detail: "MFA not enrolled" }, 401);
    }
    if (!totp_code) {
      return c.json({ error: "ValidationError", detail: "totp_code required" }, 400);
    }
    const secret = await getMfaSecret(account.id);
    if (!secret || !verifyTotp(secret, totp_code)) {
      return c.json({ error: "AuthorizationError", detail: "invalid TOTP code" }, 401);
    }
  }

  const sessionId = randomUUID();
  const refreshToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  const jwt = await signSessionJWT({
    accountId: account.id,
    sessionId,
    role: "user", 
  });

  await db.insert(sessions).values({
    id: sessionId,
    accountId: account.id,
    deviceId: "pending",
    token: jwt,
    refreshToken,
    expiresAt,
  });

  return c.json({ 
    access_token: jwt, 
    refresh_token: refreshToken, 
    expires_in: 900,
    token_type: "Bearer" 
  }, 201);
});

// POST /v1/accounts/sessions/refresh
authRouter.post("/accounts/sessions/refresh", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ refresh_token: z.string() }).safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }

  const session = await db.select().from(sessions).where(eq(sessions.refreshToken, parsed.data.refresh_token)).then(r => r[0]);
  if (!session || session.expiresAt < new Date()) {
    return c.json({ error: "AuthorizationError", detail: "invalid or expired refresh token" }, 401);
  }

  const jwt = await signSessionJWT({
    accountId: session.accountId,
    deviceId: session.deviceId,
    sessionId: session.id,
  });

  await db.update(sessions).set({ token: jwt }).where(eq(sessions.id, session.id));

  return c.json({ 
    access_token: jwt, 
    expires_in: 900,
    token_type: "Bearer" 
  });
});

// POST /v1/accounts/sessions/revoke
authRouter.post("/accounts/sessions/revoke", requireAccount, async (c) => {
  const sessionId = c.get("sessionId") as string;
  await db.delete(sessions).where(eq(sessions.id, sessionId));
  return c.json({ success: true });
});

// POST /v1/devices/register
authRouter.post("/devices/register", requireAccount, async (c) => {
  const accountId = c.get("accountId") as string;
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({
    signing_pubkey: z.string().regex(/^[0-9a-f]{64}$/, "signing_pubkey must be 32 bytes (64 hex chars)"),
    encryption_pubkey: z.string().regex(/^[0-9a-f]{64}$/, "encryption_pubkey must be 32 bytes (64 hex chars)"),
  }).safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }

  const deviceId = randomUUID();
  await db.insert(devices).values({
    id: deviceId,
    accountId,
    signingPubkey: parsed.data.signing_pubkey,
    encryptionPubkey: parsed.data.encryption_pubkey,
  });

  return c.json({ device_id: deviceId }, 201);
});

// POST /v1/devices/:id/challenge
authRouter.post("/devices/:id/challenge", async (c) => {
  const deviceId = c.req.param("id");
  
  const device = await db.select().from(devices).where(eq(devices.id, deviceId)).then(r => r[0]);
  if (!device) {
    return c.json({ error: "NotFoundError", detail: "device not found" }, 404);
  }

  const nonceBytes = randomBytes(32);
  const nonce = nonceBytes.toString("base64url");
  const challengeId = randomUUID();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await db.insert(deviceChallenges).values({
    id: challengeId,
    deviceId,
    nonce,
    expiresAt,
  });

  return c.json({ challenge_id: challengeId, nonce }, 200);
});

// POST /v1/devices/:id/verify
authRouter.post("/devices/:id/verify", async (c) => {
  const deviceId = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({
    challenge_id: z.string(),
    nonce: z.string(),
    signature: z.string().regex(/^[0-9a-f]{128}$/, "signature must be 64 bytes (128 hex chars)"),
  }).safeParse(body);

  if (!parsed.success) {
    return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
  }

  const device = await db.select().from(devices).where(eq(devices.id, deviceId)).then(r => r[0]);
  if (!device) return c.json({ error: "NotFoundError" }, 404);

  const challenge = await db.select().from(deviceChallenges).where(eq(deviceChallenges.id, parsed.data.challenge_id)).then(r => r[0]);
  if (!challenge || challenge.deviceId !== deviceId) {
    return c.json({ error: "AuthorizationError", detail: "invalid challenge" }, 401);
  }
  if (challenge.expiresAt < new Date()) {
    await db.delete(deviceChallenges).where(eq(deviceChallenges.id, challenge.id));
    return c.json({ error: "AuthorizationError", detail: "challenge expired" }, 401);
  }
  if (challenge.nonce !== parsed.data.nonce) {
    return c.json({ error: "AuthorizationError", detail: "nonce mismatch" }, 401);
  }

  try {
    const pubKeyBytes = Buffer.from(device.signingPubkey, "hex");
    const sigBytes = Buffer.from(parsed.data.signature, "hex");
    const nonceBytes = Buffer.from(parsed.data.nonce, "hex");

    const pubKeyObj = createPublicKey({
      key: Buffer.concat([
        Buffer.from("302a300506032b6570032100", "hex"),
        pubKeyBytes,
      ]),
      format: "der",
      type: "spki",
    });

    const isValid = cryptoVerify(null, nonceBytes, pubKeyObj, sigBytes);

    if (!isValid) {
      return c.json({ error: "AuthorizationError", detail: "invalid signature" }, 401);
    }

    await db.delete(deviceChallenges).where(eq(deviceChallenges.id, challenge.id));
    return c.json({ verified: true });
  } catch (err) {
    return c.json({ error: "AuthorizationError", detail: "verification failed" }, 401);
  }
});
