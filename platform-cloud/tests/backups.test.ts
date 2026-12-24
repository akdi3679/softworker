import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { backups } from "../src/packages/backups/schema.js";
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

describe("Backups GET (P2.6)", () => {
  afterAll(async () => { await pool.end(); });

  it("should list backups for a project", async () => {
    const { projectId, headers } = await setupProject();
    const backupId = randomUUID();
    await db.insert(backups).values({
      backupId,
      projectId,
      blobId: "mock-blob-1",
      sizeBytes: 1024,
      wrappedBackupKey: "mock-wrapped-key",
    });

    const res = await app.request(`/v1/projects/${projectId}/backups`, { headers });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveLength(1);
    expect(data[0].backup_id).toBe(backupId);
  }, 120000);

  it("should get the latest backup", async () => {
    const { projectId, headers } = await setupProject();
    await db.insert(backups).values({
      backupId: randomUUID(),
      projectId,
      blobId: "mock-blob-1",
      sizeBytes: 1024,
      wrappedBackupKey: "mock-wrapped-key",
    });
    const latestId = randomUUID();
    await db.insert(backups).values({
      backupId: latestId,
      projectId,
      blobId: "mock-blob-2",
      sizeBytes: 2048,
      wrappedBackupKey: "mock-wrapped-key-2",
    });

    const res = await app.request(`/v1/projects/${projectId}/backups/latest`, { headers });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.backup_id).toBe(latestId);
    expect(data.size_bytes).toBe(2048);
  }, 120000);

  it("should get specific backup metadata", async () => {
    const { projectId, headers } = await setupProject();
    const backupId = randomUUID();
    await db.insert(backups).values({
      backupId,
      projectId,
      blobId: "mock-blob-3",
      sizeBytes: 4096,
      wrappedBackupKey: "mock-wrapped-key-3",
    });

    const res = await app.request(`/v1/projects/${projectId}/backups/${backupId}`, { headers });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.backup_id).toBe(backupId);
    expect(data.wrapped_backup_key).toBe("mock-wrapped-key-3");
  }, 120000);

  it("should return 404 for non-existent project", async () => {
    const { headers } = await setupProject();
    const res = await app.request(`/v1/projects/non-existent/backups`, { headers });
    expect(res.status).toBe(404);
  }, 120000);

  it("should require authentication", async () => {
    const res = await app.request(`/v1/projects/some-id/backups`);
    expect(res.status).toBe(401);
  }, 120000);
});


