/**
 * Payment provider interface (03-STACK §A.1)
 * Provider choice is open decision D-3 (Stripe / Tunisian PSP / prepaid + manual renewal)
 */
import { createHmac, timingSafeEqual } from "node:crypto";

class PaddleProvider implements PaymentProvider {
  constructor(
    private apiKey: string,
    private webhookSecret: string,
    private sandbox: boolean,
  ) {}
  private base = () => this.sandbox ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";

  async createCheckoutSession(_planId: string, _projectId: string): Promise<CheckoutResult> {
    // 6d-8: map plans → Paddle price IDs and create a transaction.
    throw new Error("PaddleCatalogNotConfigured: price mapping lands in 6d-8");
  }

  async handleWebhook(rawBody: unknown, signatureHeader: string): Promise<WebhookResult> {
    // Paddle-Signature: ts=...;h1=hex — HMAC over `${ts}:${rawBody}`
    const parts = Object.fromEntries(signatureHeader.split(";").map(p => p.split("=") as [string, string]));
    if (!parts.ts || !parts.h1) return { success: false, eventType: "invalid_signature" };
    const expected = createHmac("sha256", this.webhookSecret).update(`${parts.ts}:${rawBody}`).digest("hex");
    const a = Buffer.from(expected), b = Buffer.from(parts.h1);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return { success: false, eventType: "invalid_signature" };

    const evt = JSON.parse(String(rawBody));
    const statusMap: Record<string, string> = {
      "subscription.activated": "active", "subscription.updated": "active",
      "subscription.past_due": "past_due", "subscription.canceled": "canceled",
    };
    return {
      success: true,
      eventType: evt.event_type,
      subscriptionId: evt.data?.id,
      status: statusMap[evt.event_type],
    };
  }

  async getSubscriptionStatus(id: string): Promise<SubscriptionStatus | null> {
    const r = await fetch(`${this.base()}/subscriptions/${id}`, { headers: { Authorization: `Bearer ${this.apiKey}` } });
    if (!r.ok) return null;
    const d = (await r.json()).data;
    return { subscriptionId: d.id, state: d.status, currentPeriodEnd: d.current_billing_period?.ends_at ? new Date(d.current_billing_period.ends_at) : undefined };
  }

  async cancelSubscription(id: string): Promise<void> {
    await fetch(`${this.base()}/subscriptions/${id}/cancel`, { method: "POST", headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ effective_from: "next_billing_period" }) });
  }
}


export interface CheckoutResult {
  checkoutUrl: string;
  sessionId: string;
}

export interface WebhookResult {
  success: boolean;
  eventType: string;
  subscriptionId?: string;
  status?: string;
}

export interface SubscriptionStatus {
  subscriptionId: string;
  state: "trial" | "active" | "past_due" | "canceled";
  trialEndsAt?: Date;
  currentPeriodEnd?: Date;
}

export interface PaymentProvider {
  createCheckoutSession(planId: string, projectId: string): Promise<CheckoutResult>;
  handleWebhook(payload: unknown, signature: string): Promise<WebhookResult>;
  getSubscriptionStatus(subscriptionId: string): Promise<SubscriptionStatus | null>;
  cancelSubscription(subscriptionId: string): Promise<void>;
}

/**
 * Stub provider for v1 — returns mock data
 * Real implementation depends on D-3 decision
 */
export class StubPaymentProvider implements PaymentProvider {
  async createCheckoutSession(planId: string, projectId: string): Promise<CheckoutResult> {
    return {
      checkoutUrl: `https://stub-checkout.example.com/checkout?plan=${planId}&project=${projectId}`,
      sessionId: `stub_session_${Date.now()}`,
    };
  }

  async handleWebhook(payload: unknown, signature: string): Promise<WebhookResult> {
    // Stub: always succeed
    return {
      success: true,
      eventType: "checkout.session.completed",
      subscriptionId: `stub_sub_${Date.now()}`,
      status: "active",
    };
  }

  async getSubscriptionStatus(subscriptionId: string): Promise<SubscriptionStatus | null> {
    return {
      subscriptionId,
      state: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    };
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    // Stub: no-op
  }
}

function buildProvider(): PaymentProvider {
  const key = process.env.PADDLE_API_KEY, secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (key && secret) return new PaddleProvider(key, secret, process.env.PADDLE_ENV !== "live");
  if (process.env.NODE_ENV === "production") throw new Error("PADDLE_API_KEY + PADDLE_WEBHOOK_SECRET required in production");
  console.warn("[billing] Paddle keys absent — DEV stub active (never in production)");
  return new StubPaymentProvider();
}

export const paymentProvider: PaymentProvider = buildProvider();