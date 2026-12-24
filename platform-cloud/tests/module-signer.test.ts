import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { modules, moduleVersions } from "../src/packages/modules/schema.js";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const app = await createApp();

afterAll(async () => { await pool.end(); });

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

    await db.insert(moduleVersions).values({
      id: randomUUID(),
      moduleId: testModuleId,
      version: testVersion,
      apiVersion: 1,
      manifest: { module: { module_id: testModuleId }, binding: {} },
      packageBlobId: "blob-test",
      state: "active",
    });

    const res = await app.request(`/v1/modules/${testModuleId}/versions/${testVersion}/sign`, {
      method: "POST",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.signature).toBeDefined();
    expect(data.signature.algorithm).toBe("Ed25519");
    expect(data.signature.signature).toBeDefined();
    expect(data.signature.signedAt).toBeDefined();
    expect(data.signature.signerId).toBe("module-signer-stub-v1");
  }, 30000);

  it("should return 404 for non-existent module version", async () => {
    const res = await app.request(`/v1/modules/non-existent/versions/9.9.9/sign`, {
      method: "POST",
    });
    expect(res.status).toBe(404);
  }, 30000);
});
