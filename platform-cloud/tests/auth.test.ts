import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "../src/db/index.js";
import { totpSecrets } from "../src/packages/auth/schema.js";
import { eq } from "drizzle-orm";
import * as otpauth from "otpauth";
const uniq = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const testPassword = "CorrectHorseBatteryStaple123!";

describe("Auth Package (P2.2) - Integration Tests", () => {
  it("should create account and return mfa_enrolled false", async () => {
    const app = await createApp();
    const email = uniq();
    const res = await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.email).toBe(email);
    expect(data.mfa_enrolled).toBe(false);
  }, 120000);

  it("should refuse login when mfa_enrolled is false", async () => {
    const app = await createApp();
    const email = uniq();
    await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });
    
    const res = await app.request("/v1/accounts/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });
    expect(res.status).toBe(401);
    expect((await res.json()).detail).toContain("MFA not enrolled");
  }, 120000);

  it("should reject incorrect password", async () => {
    const app = await createApp();
    const email = uniq();
    await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });
    
    const res = await app.request("/v1/accounts/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "wrongpassword" }),
    });
    expect(res.status).toBe(401);
  }, 120000);

  it("should enforce unique email constraint", async () => {
    const app = await createApp();
    const email = uniq();
    await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });

    const res = await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("ConflictError");
  }, 120000);

  it("should register a device with both public keys", async () => {
    const app = await createApp();
    const email = uniq();
    const created = await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword }),
    }).then(r => r.json());
    
    await app.request("/v1/accounts/mfa/enroll", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account_id: created.account_id }),
    });
    
    // Generate TOTP
    const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
    const totp = new otpauth.TOTP({ secret: totpRow.secret });
    const totp_code = totp.generate();

    const session = await app.request("/v1/accounts/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: testPassword, totp_code }),
    }).then(r => r.json());

    const headers = { 
      "content-type": "application/json", 
      "authorization": `Bearer ${session.access_token}` 
    };

    const res = await app.request("/v1/devices/register", {
      method: "POST",
      headers,
      body: JSON.stringify({ 
        signing_pubkey: "0000000000000000000000000000000000000000000000000000000000000000", 
        encryption_pubkey: "1111111111111111111111111111111111111111111111111111111111111111" 
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.device_id).toBeDefined();
  }, 120000);
});


