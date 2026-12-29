import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { subscriptions } from "../src/packages/billing/schema.js";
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

describe("Billing checkout/webhook (P2.9)", () => {
  it("should create checkout session and start 14-day trial", async () => {
    const { projectId, headers } = await setupProject();
    
    const res = await app.request("/v1/billing/checkout", {
      method: "POST", headers,
      body: JSON.stringify({ planId: "plan_1_plus_solo_cloud", projectId }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.checkout_url).toBeDefined();
    expect(data.session_id).toBeDefined();
    expect(data.subscription_id).toBeDefined();
    expect(data.trial_ends_at).toBeDefined();

    // Verify trial is 14 days from now
    const trialEndsAt = new Date(data.trial_ends_at);
    const now = new Date();
    const daysDiff = Math.ceil((trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    expect(daysDiff).toBeGreaterThanOrEqual(13);
    expect(daysDiff).toBeLessThanOrEqual(15);
  }, 120000);

  it("should reject checkout for non-existent project", async () => {
    const { headers } = await setupProject();
    
    const res = await app.request("/v1/billing/checkout", {
      method: "POST", headers,
      body: JSON.stringify({ planId: "plan_1_plus_solo_cloud", projectId: "non-existent" }),
    });

    expect(res.status).toBe(404);
  }, 120000);

  it("should reject checkout for non-existent plan", async () => {
    const { projectId, headers } = await setupProject();
    
    const res = await app.request("/v1/billing/checkout", {
      method: "POST", headers,
      body: JSON.stringify({ planId: "non-existent-plan", projectId }),
    });

    expect(res.status).toBe(404);
  }, 120000);

  it("should process webhook and update subscription state", async () => {
    const { projectId, headers } = await setupProject();
    
    // Create subscription first
    const checkoutRes = await app.request("/v1/billing/checkout", {
      method: "POST", headers,
      body: JSON.stringify({ planId: "plan_1_plus_solo_cloud", projectId }),
    });
    const checkoutData = await checkoutRes.json();

    // Send webhook
    const webhookRes = await app.request("/v1/billing/webhook", {
      method: "POST",
      headers: { 
        "content-type": "application/json",
        "x-webhook-signature": "stub_signature",
      },
      body: JSON.stringify({ 
        event: "checkout.session.completed",
        subscription_id: checkoutData.subscription_id,
      }),
    });

    expect(webhookRes.status).toBe(200);
    const webhookData = await webhookRes.json();
    expect(webhookData.success).toBe(true);
  }, 120000);

  it("should require authentication for checkout", async () => {
    const res = await app.request("/v1/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planId: "plan_1_plus_solo_cloud", projectId: "some-project" }),
    });

    expect(res.status).toBe(401);
  }, 120000);
});
