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
  const created = await app.request("/v1/accounts", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  }).then((r) => r.json());

  await app.request("/v1/accounts/mfa/enroll", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ account_id: created.account_id }),
  });

  // Generate valid TOTP code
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
