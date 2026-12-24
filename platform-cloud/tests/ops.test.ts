import { describe, expect, it, afterAll } from "vitest";
import { createOpsApp } from "../src/ops-app.js";
import { createApp } from "../src/app.js";
import { pool } from "../src/db/index.js";

const opsApp = await createOpsApp();
const publicApp = await createApp();

afterAll(async () => { await pool.end(); });

describe("Owner Console /ops (ADR-013)", () => {
  it("POST /ops/auth/login returns staff token", async () => {
    const res = await opsApp.request("/ops/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@platform.local", password: "owner-dev-password" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.access_token).toBeDefined();
  }, 30000);

  it("GET /ops/signups lists customer signups", async () => {
    // Use a unique email to avoid conflicts with parallel tests
    const customerEmail = `customer-${crypto.randomUUID()}@test.com`;
    
    const signupRes = await publicApp.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: customerEmail, password: "customer-password" }),
    });
    expect(signupRes.status).toBe(201);

    // Login as staff
    const loginRes = await opsApp.request("/ops/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@platform.local", password: "owner-dev-password" }),
    });
    const { access_token } = await loginRes.json();

    // Fetch signups
    const res = await opsApp.request("/ops/signups", {
      headers: { authorization: `Bearer ${access_token}` },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBeGreaterThan(0);
    
    const customer = data.find((u: any) => u.email === customerEmail);
    expect(customer).toBeDefined();
  }, 30000);

  it("public listener returns 404 for /ops/* (ADR-013)", async () => {
    const res = await publicApp.request("/ops/signups");
    expect(res.status).toBe(404);
  }, 30000);

  it("staff auth required for /ops/signups", async () => {
    const res = await opsApp.request("/ops/signups");
    expect(res.status).toBe(401);
  }, 30000);
});