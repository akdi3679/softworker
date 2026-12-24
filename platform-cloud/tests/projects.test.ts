import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "../src/db/index.js";
import { projects } from "../src/packages/projects/schema.js";
import { kmsKeys } from "../src/kms/schema.js";
import { eq } from "drizzle-orm";
import { totpSecrets } from "../src/packages/auth/schema.js";
import * as otpauth from "otpauth";
const PW = "correct-horse-battery";

async function authedAccount() {
  const app = await createApp();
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

  const s = await app.request("/v1/accounts/sessions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW, totp_code }),
  }).then((r) => r.json());
  
  return { app, accountId: created.account_id, headers: { "content-type": "application/json", authorization: `Bearer ${s.access_token}` } };
}

const body = { name: "Lab One", business_type: "food_lab", admin_contact: "admin@lab.test" };

describe("projects + escrow (ADR-022 §2)", () => {
  it("returns a 32-byte X25519 escrow PUBLIC key at registration", async () => {
    const { app, headers } = await authedAccount();
    const res = await app.request("/v1/projects", { method: "POST", headers, body: JSON.stringify(body) });
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.escrow_algorithm).toBe("x25519");
    expect(j.escrow_public_key).toMatch(/^[0-9a-f]{64}$/);
    expect(j.custody_mode).toBe("assisted");
    expect(JSON.stringify(j)).not.toContain("private");
  }, 120000);

  it("never stores escrow private material in the projects table", async () => {
    const { app, headers } = await authedAccount();
    const j = await app.request("/v1/projects", { method: "POST", headers, body: JSON.stringify(body) }).then(r => r.json());
    const [p] = await db.select().from(projects).where(eq(projects.projectId, j.project_id));
    expect(Object.keys(p)).not.toContain("escrowPrivateKey");
    const [k] = await db.select().from(kmsKeys).where(eq(kmsKeys.keyId, p.escrowKeyId));
    expect(k.wrappedPrivateKey).not.toContain(p.escrowPublicKey);
  }, 120000);

  it("escrow-public-key GET returns the same key", async () => {
    const { app, headers } = await authedAccount();
    const j = await app.request("/v1/projects", { method: "POST", headers, body: JSON.stringify(body) }).then(r => r.json());
    const k = await app.request(`/v1/projects/${j.project_id}/escrow-public-key`, { headers }).then(r => r.json());
    expect(k.escrow_public_key).toBe(j.escrow_public_key);
  }, 120000);
});

