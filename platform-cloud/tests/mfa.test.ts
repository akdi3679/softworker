import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const uniq = () => `t-${crypto.randomUUID()}@lab.test`;

describe("MFA enrollment (ADR-010)", () => {
  it("refuses login when mfa_enrolled is false", async () => {
    const app = await createApp();
    const email = uniq();
    await app.request("/v1/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "correct-horse-battery" }),
    });
    
    const res = await app.request("/v1/accounts/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "correct-horse-battery" }),
    });
    expect(res.status).toBe(401);
    expect((await res.json()).detail).toContain("MFA not enrolled");
  }, 120000);
});
