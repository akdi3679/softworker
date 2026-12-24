import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { totpSecrets, devices } from "../src/packages/auth/schema.js";
import * as otpauth from "otpauth";
import { eq } from "drizzle-orm"; 
import { db } from "../src/db/index.js";
const app = await createApp();
const PW = "correct-horse-battery";

async function setupDevice() {
  const email = `t-${crypto.randomUUID()}@lab.test`;
  const created = await app.request("/v1/accounts", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  }).then((r) => r.json());

  await app.request("/v1/accounts/mfa/enroll", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ account_id: created.account_id }),
  });

  // Generate TOTP
  const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
  const totp = new otpauth.TOTP({ secret: totpRow.secret });
  const totp_code = totp.generate();

  const session = await app.request("/v1/accounts/sessions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW, totp_code }),
  }).then((r) => r.json());

  const headers = { "content-type": "application/json", "authorization": `Bearer ${session.access_token}` };
  
  // Generate real Ed25519 keypair
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pubRaw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const signingPubkey = pubRaw.toString("hex");
  const encryptionPubkey = randomBytes(32).toString("hex");

  const res = await app.request("/v1/devices/register", {
    method: "POST", headers,
    body: JSON.stringify({ signing_pubkey: signingPubkey, encryption_pubkey: encryptionPubkey }),
  });
  const deviceData = await res.json();
  return { deviceId: deviceData.device_id, headers, privateKey, signingPubkey };
}

afterAll(async () => { await (await import("../src/db/index.js")).pool.end(); });

describe("Device Challenge & Verify (ADR-010)", () => {
  it("should verify a real Ed25519 signature", async () => {
    const email = `t-${crypto.randomUUID()}@lab.test`;
    const created = await app.request("/v1/accounts", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PW }),
    }).then((r) => r.json());

    await app.request("/v1/accounts/mfa/enroll", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ account_id: created.account_id }),
    });

    const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
    const totp = new otpauth.TOTP({ secret: totpRow.secret });
    const totp_code = totp.generate();

    const session = await app.request("/v1/accounts/sessions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PW, totp_code }),
    }).then((r) => r.json());

    const headers = { "content-type": "application/json", "authorization": `Bearer ${session.access_token}` };
    
        const { deviceId, privateKey, signingPubkey } = await setupDevice();
    
    const challengeRes = await app.request(`/v1/devices/${deviceId}/challenge`, { method: "POST" });
    const challengeData = await challengeRes.json();

    // Sign the nonce with the real private key
    const { sign } = await import("node:crypto");
    const nonceBytes = Buffer.from(challengeData.nonce, "hex");
    const sigBytes = sign(null, nonceBytes, privateKey);
    const signature = sigBytes.toString("hex");

    const verifyRes = await app.request(`/v1/devices/${deviceId}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        challenge_id: challengeData.challenge_id,
        nonce: challengeData.nonce,
        signature,
      }),
    });

    expect(verifyRes.status).toBe(200);
    expect((await verifyRes.json()).verified).toBe(true);
  }, 30000);

  it("should reject invalid pubkey format at registration", async () => {
    const email = `t-${crypto.randomUUID()}@lab.test`;
    const created = await app.request("/v1/accounts", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PW }),
    }).then((r) => r.json());

    await app.request("/v1/accounts/mfa/enroll", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ account_id: created.account_id }),
    });

    const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
    const totp = new otpauth.TOTP({ secret: totpRow.secret });
    const totp_code = totp.generate();

    const session = await app.request("/v1/accounts/sessions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PW, totp_code }),
    }).then((r) => r.json());

    const headers = { "content-type": "application/json", "authorization": `Bearer ${session.access_token}` };
    
    const res = await app.request("/v1/devices/register", {
      method: "POST", headers,
      body: JSON.stringify({ signing_pubkey: "invalid", encryption_pubkey: "also-invalid" }),
    });

    expect(res.status).toBe(400);
  }, 30000);
});

