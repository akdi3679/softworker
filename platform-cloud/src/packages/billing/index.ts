import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../../db/index.js";
import { plans, subscriptions } from "./schema.js";
import { paymentProvider } from "./provider.js";
import { requireAccount } from "../auth/index.js";
import { findOwnedProject } from "../projects/index.js";

export const billingRouter = new Hono();

// GET /v1/plans
billingRouter.get("/plans", async (c) => {
  const rows = await db.select().from(plans).where(eq(plans.state, "active"));
  return c.json(rows);
});

// POST /v1/billing/checkout
billingRouter.post("/billing/checkout", requireAccount, async (c) => {
  const accountId = c.get("accountId") as string;
  const body = await c.req.json().catch(() => null);
  const { planId, projectId } = body || {};

  if (!planId || !projectId) {
    return c.json({ error: "ValidationError", detail: "planId and projectId required" }, 400);
  }

  const project = await findOwnedProject(accountId, projectId);
  if (!project) {
    return c.json({ error: "NotFoundError", detail: "project not found" }, 404);
  }

  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
  if (!plan) {
    return c.json({ error: "NotFoundError", detail: "plan not found" }, 404);
  }

  const checkout = await paymentProvider.createCheckoutSession(planId, projectId);

  // Create subscription record in trial state (14-day trial, ADR-014 §2.1)
  const subscriptionId = randomUUID();
  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days

  await db.insert(subscriptions).values({
    id: subscriptionId,
    projectId,
    planId,
    state: "trial",
    trialEndsAt,
  });

  return c.json({
    checkout_url: checkout.checkoutUrl,
    session_id: checkout.sessionId,
    subscription_id: subscriptionId,
    trial_ends_at: trialEndsAt.toISOString(),
  }, 201);
});

// POST /v1/billing/webhook
billingRouter.post("/billing/webhook", async (c) => {
  const raw = await c.req.text(); // read ONCE — signature is over the raw bytes
  const signature =
    c.req.header("paddle-signature") || c.req.header("x-webhook-signature") || "";

  if (!raw || !signature) {
    return c.json({ error: "ValidationError", detail: "payload and signature required" }, 400);
  }

  const result = await paymentProvider.handleWebhook(raw, signature);
  if (!result.success) {
    return c.json({ error: "WebhookError", detail: "webhook processing failed" }, 400);
  }

  // NOTE: id-conflation (.where on internal id vs provider id) is rebuilt in 6d-8
  // against provider_subscription_id + billing_events dedup. Inert with the stub.
  if (result.subscriptionId && result.status) {
    await db.update(subscriptions)
      .set({
        state: result.status,
        providerSubscriptionId: result.subscriptionId,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, result.subscriptionId));
  }

  return c.json({ success: true });
});

// Seed function
export async function seedPlansIfEmpty(): Promise<void> {
  const GB = 1024 ** 3;
  const PLAN_SEED = [
    {
      id: "plan_1_local",
      name: "Plan 1 (Local)",
      version: 1,
      state: "active",
      offeredInMilestone: [],
      limits: {
        admin_devices: 1, projects: 1, users_licensed: 0, users_tested_ceiling: 0,
        cloud_backup: "none", backup_window_local: null, backup_quota_bytes: 0,
        manual_backup_count_per_month: 0, manual_backup_max_bytes: 0, manual_backup_total_bytes: 0,
        corbeille_quota_bytes: 0, audit_snapshot_retention_days: 0, backup_retention_days: 0
      },
      moduleEntitlements: ["standard-set"],
      price: { currency: "TND", amount: 0, interval: "once" },
      licenceShape: "perpetual",
    },
    {
      id: "plan_1_plus_solo_cloud",
      name: "Plan 1+ (Solo Cloud)",
      version: 1,
      state: "active",
      offeredInMilestone: ["v1-foodlab"],
      limits: {
        admin_devices: 1, projects: 1, users_licensed: 0, users_tested_ceiling: 0,
        cloud_backup: "daily", backup_window_local: "00:00-06:00", backup_quota_bytes: 10 * GB,
        manual_backup_count_per_month: 0, manual_backup_max_bytes: 0, manual_backup_total_bytes: 0,
        corbeille_quota_bytes: 5 * GB, audit_snapshot_retention_days: 365, backup_retention_days: 30
      },
      moduleEntitlements: ["standard-set"],
      price: { currency: "TND", amount: 149, interval: "month" },
      licenceShape: "renewable_30d",
    },
    {
      id: "plan_2_starter",
      name: "Plan 2 (Starter)",
      version: 1,
      state: "active",
      offeredInMilestone: [],
      limits: {
        admin_devices: 1, projects: 1, users_licensed: 3, users_tested_ceiling: 3,
        cloud_backup: "daily", backup_window_local: "00:00-06:00", backup_quota_bytes: 50 * GB,
        manual_backup_count_per_month: 0, manual_backup_max_bytes: 0, manual_backup_total_bytes: 0,
        corbeille_quota_bytes: 5 * GB, audit_snapshot_retention_days: 365, backup_retention_days: 30
      },
      moduleEntitlements: ["standard-set"],
      price: { currency: "TND", amount: 0, interval: "month" },
      licenceShape: "renewable_30d",
    },
    {
      id: "plan_3_team",
      name: "Plan 3 (Team)",
      version: 1,
      state: "active",
      offeredInMilestone: [],
      limits: {
        admin_devices: 1, projects: 1, users_licensed: 10, users_tested_ceiling: 10,
        cloud_backup: "daily", backup_window_local: "00:00-06:00", backup_quota_bytes: 500 * GB,
        manual_backup_count_per_month: 0, manual_backup_max_bytes: 0, manual_backup_total_bytes: 0,
        corbeille_quota_bytes: 50 * GB, audit_snapshot_retention_days: 1825, backup_retention_days: 30
      },
      moduleEntitlements: ["standard-set"],
      price: { currency: "TND", amount: 0, interval: "month" },
      licenceShape: "renewable_30d",
    },
    {
      id: "plan_4_enterprise",
      name: "Plan 4 (Enterprise)",
      version: 1,
      state: "active",
      offeredInMilestone: [],
      limits: {
        admin_devices: 1, projects: null, users_licensed: null, users_tested_ceiling: 200,
        cloud_backup: "daily_plus_manual", backup_window_local: "00:00-06:00", backup_quota_bytes: 5 * 1024 * GB,
        manual_backup_count_per_month: 10, manual_backup_max_bytes: 10 * GB, manual_backup_total_bytes: 100 * GB,
        corbeille_quota_bytes: 500 * GB, audit_snapshot_retention_days: null, backup_retention_days: 30
      },
      moduleEntitlements: ["standard-set", "custom"],
      price: { currency: "TND", amount: 0, interval: "month" },
      licenceShape: "renewable_30d",
    },
  ];
  for (const plan of PLAN_SEED) {
    await db.insert(plans).values(plan).onConflictDoUpdate({
      target: plans.id,
      set: {
        name: plan.name, version: plan.version, state: plan.state,
        offeredInMilestone: plan.offeredInMilestone, limits: plan.limits,
        moduleEntitlements: plan.moduleEntitlements, price: plan.price,
        licenceShape: plan.licenceShape,
      },
    });
  }
}
