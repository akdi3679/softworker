/**
 * Payment provider interface (03-STACK §A.1)
 * Provider choice is open decision D-3 (Stripe / Tunisian PSP / prepaid + manual renewal)
 */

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

export const paymentProvider: PaymentProvider = new StubPaymentProvider();
