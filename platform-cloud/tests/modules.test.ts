
import { describe, expect, it, afterAll } from "vitest";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/db/index.js";
import { modules, moduleVersions } from "../src/packages/modules/schema.js";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const app = await createApp();

afterAll(async () => { await pool.end(); });

describe("Module Catalog GETs (P2.8)", () => {
  let testModuleId: string;
  let testVersion: string;

  it("should list active modules", async () => {
    testModuleId = `food-lab-${randomUUID()}`;
    testVersion = "1.0.0";
    
    await db.insert(modules).values({
      moduleId: testModuleId,
      name: "Food Lab",
      description: "Sample management and reporting",
      state: "active",
    });

    await db.insert(moduleVersions).values({
      id: randomUUID(),
      moduleId: testModuleId,
      version: testVersion,
      apiVersion: 1,
      manifest: { module: { module_id: testModuleId }, binding: {} },
      packageBlobId: "blob-123",
      state: "active",
    });

    const res = await app.request("/v1/modules");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBeGreaterThanOrEqual(1);
    const created = data.find((m: any) => m.module_id === testModuleId);
    expect(created).toBeDefined();
    expect(created.name).toBe("Food Lab");
  }, 30000);

  it("should list versions for a specific module", async () => {
    const res = await app.request(`/v1/modules/${testModuleId}/versions`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveLength(1);
    expect(data[0].version).toBe("1.0.0");
    expect(data[0].api_version).toBe(1);
  }, 30000);

  it("should get the manifest for a specific version", async () => {
    const res = await app.request(`/v1/modules/${testModuleId}/versions/${testVersion}/manifest`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.module.module_id).toBe(testModuleId);
  }, 30000);

  it("should get package metadata for a specific version", async () => {
    const res = await app.request(`/v1/modules/${testModuleId}/versions/${testVersion}/package`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.module_id).toBe(testModuleId);
    expect(data.version).toBe("1.0.0");
    expect(data.package_blob_id).toBe("blob-123");
  }, 30000);

  it("should return 404 for non-existent module version", async () => {
    const res = await app.request(`/v1/modules/non-existent/versions/9.9.9/manifest`);
    expect(res.status).toBe(404);
  }, 30000);
});
