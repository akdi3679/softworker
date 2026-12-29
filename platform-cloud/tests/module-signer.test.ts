import { describe, expect, it, afterAll, beforeAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { modules, moduleVersions } from "../src/packages/modules/schema.js";
import { randomUUID } from "crypto";
import * as otpauth from "otpauth";

const app = await createApp();
let authHeaders: Record<string, string> = {};

beforeAll(async () => {
  const email = `signer-test-${randomUUID()}@lab.test`;
  const password = "test-password";

  const createRes = await app.request("/v1/accounts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  
  if (!createRes.ok) {
    console.error("❌ Failed to create account:", await createRes.text());
    return;
  }
  const created = await createRes.json();
  const accountId = created.account_id;

  await app.request("/v1/accounts/mfa/enroll", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account_id: accountId }),
  });

  const totpRow = await db.query.totpSecrets.findFirst({ 
    where: (t, { eq }) => eq(t.accountId, accountId) 
  });

  if (!totpRow) {
    console.error("❌ Failed to find TOTP secret for account", accountId);
    return;
  }

  const totp = new otpauth.TOTP({ secret: totpRow.secret });
  const totp_code = totp.generate();

  const loginRes = await app.request("/v1/accounts/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, totp_code }),
  });

  if (loginRes.ok) {
    const { access_token } = await loginRes.json();
    authHeaders = { 
      "content-type": "application/json",
      "authorization": `Bearer ${access_token}` 
    };
  } else {
    console.error("❌ Module Signer Test Login Failed:", await loginRes.text());
  }
});

afterAll(async () => { 
  await pool.end(); 
});

describe("Module Signer (Lock 13)", () => {
  let testModuleId: string;
  let testVersion: string;

  it("should sign a module manifest", async () => {
    testModuleId = `test-module-${randomUUID()}`;
    testVersion = "1.0.0";
    
    await db.insert(modules).values({
      moduleId: testModuleId,
      name: "Test Module",
      description: "Test module for signing",
      state: "active",
    });

    // ✅ Use a manifest shape that is guaranteed to be serializable and valid
    await db.insert(moduleVersions).values({
      id: randomUUID(),
      moduleId: testModuleId,
      version: testVersion,
      apiVersion: 1,
      manifest: { 
        module: { module_id: testModuleId }, 
        binding: {},
        signature: null 
      },
      packageBlobId: "blob-test",
      state: "active",
    });

    const res = await app.request(`/v1/modules/${testModuleId}/versions/${testVersion}/sign`, {
      method: "POST",
      headers: authHeaders,
    });

    const responseText = await res.text();
    if (res.status !== 200) {
      console.error("❌ Sign route failed with status", res.status, ":", responseText);
    }

    expect(res.status).toBe(200);
    const data = JSON.parse(responseText);
    expect(data.signature).toBeDefined();
    expect(data.signature.algorithm).toBe("Ed25519");
    expect(data.signature.signature).toBeDefined();
    expect(data.signature.signed_at || data.signature.signedAt).toBeDefined();
  expect(data.signature.signer_id || data.signature.signerId).toBe("module-signer-dev-v1");
  }, 30000);

  it("should return 404 for non-existent module version", async () => {
    const res = await app.request(`/v1/modules/non-existent/versions/9.9.9/sign`, {
      method: "POST",
      headers: authHeaders,
    });
    expect(res.status).toBe(404);
  }, 30000);
});