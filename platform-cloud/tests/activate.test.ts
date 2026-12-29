import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { subscriptions } from "../src/packages/billing/schema.js";
import { projects } from "../src/packages/projects/schema.js";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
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

describe("Project activation (ADR-023)", () => {
  it("should reject activation without active subscription", async () => {
    const { projectId, headers } = await setupProject();
    
    const res = await app.request(`/v1/projects/${projectId}/activate`, {
      method: "POST", headers,
    });

    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toBe("ConflictError");
  }, 120000);

  it("should activate project with active subscription and issue license", async () => {
    const { projectId, headers } = await setupProject();

    // Create an active subscription directly in DB
    await db.insert(subscriptions).values({
      id: randomUUID(),
      projectId,
      planId: "plan_1_plus_solo_cloud",
      state: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const res = await app.request(`/v1/projects/${projectId}/activate`, {
      method: "POST", headers,
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.activated).toBe(true);
    expect(data.license).toBeDefined();
    expect(data.license.license_id).toBeDefined();
    expect(data.license.project_id).toBe(projectId);
    expect(data.license.plan_id).toBe("plan_1_plus_solo_cloud");

    // Verify project state is now "active" in DB
    const [project] = await db.select().from(projects).where(eq(projects.projectId, projectId));
    expect(project.licenseState).toBe("active");
  }, 120000);

  it("should return 404 for non-owned project", async () => {
    const { headers } = await setupProject();
    
    const res = await app.request("/v1/projects/non-existent-id/activate", {
      method: "POST", headers,
    });

    expect(res.status).toBe(404);
  }, 120000);

  it("should require authentication", async () => {
    const res = await app.request("/v1/projects/some-id/activate", {
      method: "POST",
      headers: { "content-type": "application/json" },
    });

    expect(res.status).toBe(401);
  }, 120000);
});
