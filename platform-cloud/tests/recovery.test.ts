import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { recoveryCases } from "../src/packages/recovery/schema.js";
import { eq } from "drizzle-orm";
import { totpSecrets } from "../src/packages/auth/schema.js";
import * as otpauth from "otpauth";
const app = await createApp();
const PW = "correct-horse-battery";

async function setupProject() {
  const email = `t-${crypto.randomUUID()}@lab.test`;
  const PW = "correct-horse-battery";

  // 1. Create Account
  const createRes = await app.request("/v1/accounts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  
  if (!createRes.ok) {
    throw new Error(`❌ Account creation failed: ${await createRes.text()}`);
  }
  const created = await createRes.json();

  // 2. Enroll MFA
  const mfaRes = await app.request("/v1/accounts/mfa/enroll", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account_id: created.account_id }),
  });

  if (!mfaRes.ok) {
    throw new Error(`❌ MFA enrollment failed: ${await mfaRes.text()}`);
  }

  // 3. Fetch TOTP secret from DB
  const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
  if (!totpRow) {
    throw new Error(`❌ TOTP secret not found in DB for account ${created.account_id}`);
  }

  // 4. Generate valid TOTP code
  const otpauth = await import("otpauth");
  const totp = new otpauth.TOTP({ secret: totpRow.secret });
  const totp_code = totp.generate();

  // 5. Create Session (Login)
  const sessionRes = await app.request("/v1/accounts/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW, totp_code }),
  });

  if (!sessionRes.ok) {
    throw new Error(`❌ Session creation failed: ${await sessionRes.text()}`);
  }
  const session = await sessionRes.json();

  const headers = { 
    "content-type": "application/json", 
    "authorization": `Bearer ${session.access_token}` 
  };
  
  // 6. Create Project
  const projRes = await app.request("/v1/projects", {
    method: "POST", 
    headers,
    body: JSON.stringify({ name: "Lab One", business_type: "food_lab", admin_contact: email }),
  });

  if (!projRes.ok) {
    throw new Error(`❌ Project creation failed: ${await projRes.text()}`);
  }
  const project = await projRes.json();
  
  return { projectId: project.project_id, headers, email, PW };
}

afterAll(async () => { await pool.end(); });

describe("Recovery state machine (ADR-022)", () => {
  it("should create recovery case with 48h wait", async () => {
    const { projectId, headers } = await setupProject();
    
    const res = await app.request("/v1/recovery/initiate", {
      method: "POST", headers,
      body: JSON.stringify({ projectId, reason: "Lost device" }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.recovery_id).toBeDefined();
    expect(data.state).toBe("pending");
    expect(data.waiting_until).toBeDefined();
    expect(data.cancel_token).toBeDefined();

    // Verify 48h wait
    const waitingUntil = new Date(data.waiting_until);
    const now = new Date();
    const hoursDiff = (waitingUntil.getTime() - now.getTime()) / (1000 * 60 * 60);
    expect(hoursDiff).toBeGreaterThanOrEqual(47);
    expect(hoursDiff).toBeLessThanOrEqual(49);
  }, 120000);

  it("should reject duplicate recovery case", async () => {
    const { projectId, headers } = await setupProject();
    
    await app.request("/v1/recovery/initiate", {
      method: "POST", headers,
      body: JSON.stringify({ projectId }),
    });

    const res = await app.request("/v1/recovery/initiate", {
      method: "POST", headers,
      body: JSON.stringify({ projectId }),
    });

    expect(res.status).toBe(409);
  }, 120000);

  it("should cancel recovery case with valid token", async () => {
    const { projectId, headers } = await setupProject();
    
    const initRes = await app.request("/v1/recovery/initiate", {
      method: "POST", headers,
      body: JSON.stringify({ projectId }),
    });
    const initData = await initRes.json();

    const cancelRes = await app.request("/v1/recovery/cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ 
        recoveryId: initData.recovery_id, 
        cancelToken: initData.cancel_token 
      }),
    });

    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).success).toBe(true);
  }, 120000);

  it("should reject cancel with invalid token", async () => {
    const { projectId, headers } = await setupProject();
    
    const initRes = await app.request("/v1/recovery/initiate", {
      method: "POST", headers,
      body: JSON.stringify({ projectId }),
    });
    const initData = await initRes.json();

    const cancelRes = await app.request("/v1/recovery/cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ 
        recoveryId: initData.recovery_id, 
        cancelToken: "invalid-token" 
      }),
    });

    expect(cancelRes.status).toBe(401);
  }, 120000);

  it("should require authentication for initiate", async () => {
    const res = await app.request("/v1/recovery/initiate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId: "some-project" }),
    });

    expect(res.status).toBe(401);
  }, 120000);
});
