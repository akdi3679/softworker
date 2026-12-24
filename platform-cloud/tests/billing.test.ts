import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("Plans (ADR-021)", () => {
  it("GET /v1/plans returns all 5 seed plans", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    expect(res.status).toBe(200);
    const plans = await res.json();
    expect(plans).toHaveLength(5);
  }, 120000);

  it("only Plan 1+ is offered in v1-foodlab", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    const plans = await res.json();
    const offered = plans.filter((p: any) => p.offeredInMilestone.includes("v1-foodlab"));
    expect(offered).toHaveLength(1);
    expect(offered[0].id).toBe("plan_1_plus_solo_cloud");
    expect(offered[0].name).toBe("Plan 1+ (Solo Cloud)");
  }, 120000);

  it("Plan 1 is NOT offered in v1-foodlab (DEVIATIONS §5)", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    const plans = await res.json();
    const plan1 = plans.find((p: any) => p.id === "plan_1_local");
    expect(plan1).toBeDefined();
    expect(plan1.offeredInMilestone).not.toContain("v1-foodlab");
  }, 120000);

  it("Plan 1+ has daily cloud backup and 10 GB quota", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    const plans = await res.json();
    const plan1Plus = plans.find((p: any) => p.id === "plan_1_plus_solo_cloud");
    expect(plan1Plus.limits.cloud_backup).toBe("daily");
    expect(plan1Plus.limits.backup_quota_bytes).toBe(10 * 1024 * 1024 * 1024);
    expect(plan1Plus.limits.backup_retention_days).toBe(30);
  }, 120000);

  it("Plan 1 has perpetual licence shape", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    const plans = await res.json();
    const plan1 = plans.find((p: any) => p.id === "plan_1_local");
    expect(plan1.licenceShape).toBe("perpetual");
  }, 120000);

  it("Plan 4 has manual backup limits", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    const plans = await res.json();
    const plan4 = plans.find((p: any) => p.id === "plan_4_enterprise");
    expect(plan4.limits.cloud_backup).toBe("daily_plus_manual");
    expect(plan4.limits.manual_backup_count_per_month).toBe(10);
    expect(plan4.limits.manual_backup_max_bytes).toBe(10 * 1024 * 1024 * 1024);
    expect(plan4.limits.manual_backup_total_bytes).toBe(100 * 1024 * 1024 * 1024);
  }, 120000);

  it("plans endpoint requires no authentication (public)", async () => {
    const app = await createApp();
    const res = await app.request("/v1/plans");
    expect(res.status).toBe(200);
  }, 120000);
});
