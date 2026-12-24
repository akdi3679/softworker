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
  const created = await app.request("/v1/accounts", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  }).then((r) => r.json());

  await app.request("/v1/accounts/mfa/enroll", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ account_id: created.account_id }),
  });

  // Generate valid TOTP code for the test
  const [totpRow] = await db.select().from(totpSecrets).where(eq(totpSecrets.accountId, created.account_id));
  const totp = new otpauth.TOTP({ secret: totpRow.secret });
  const totp_code = totp.generate();

  const session = await app.request("/v1/accounts/sessions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW, totp_code }),
  }).then((r) => r.json());

  const headers = { "content-type": "application/json", "authorization": `Bearer ${session.access_token}` };
  
  const projRes = await app.request("/v1/projects", {
    method: "POST", headers,
    body: JSON.stringify({ name: "Lab One", business_type: "food_lab", admin_contact: email }),
  });
  const project = await projRes.json();
  return { projectId: project.project_id, headers };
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
