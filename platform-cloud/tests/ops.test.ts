import { describe, expect, it, afterAll, beforeAll } from "vitest";
import { createOpsApp } from "../src/ops-app.js";
import { createApp } from "../src/app.js";
import { pool, db } from "../src/db/index.js";
import { staffAccounts } from '../src/packages/ops/schema.js'; 
import { hashPassword } from '../src/packages/auth/password.js'; 

beforeAll(async () => {
  const passwordHash = await hashPassword("owner-dev-password");
  
  // ✅ mfaEnrolled MUST BE TRUE for the login route to accept it
  await db.insert(staffAccounts).values({
    id: "owner-bootstrap-test",
    email: "owner@platform.local",
    passwordHash: passwordHash,
    role: "owner",
    mfaEnrolled: true 
  }).onConflictDoUpdate({
    target: staffAccounts.email,
    set: {
      passwordHash: passwordHash,
      role: "owner",
      mfaEnrolled: true
    }
  });
});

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
    
    const text = await res.text();
    if (res.status !== 200) {
      console.error("❌ Login failed:", text);
    } else {
      const data = JSON.parse(text);
      expect(data.access_token).toBeDefined();
    }
    expect(res.status).toBe(200);
  }, 30000);

  it("GET /ops/signups lists customer signups", async () => {
    const customerEmail = `customer-${crypto.randomUUID()}@test.com`;
    
    const signupRes = await publicApp.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: customerEmail, password: "customer-password" }),
    });
    expect(signupRes.status).toBe(201);

    const loginRes = await opsApp.request("/ops/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@platform.local", password: "owner-dev-password" }),
    });
    
    const loginText = await loginRes.text();
    if (loginRes.status !== 200) {
      console.error("❌ Staff login failed in signup test:", loginText);
    }
    expect(loginRes.status).toBe(200);
    
    const { access_token } = JSON.parse(loginText);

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