import { describe, it, expect } from "vitest";
import { BridgeRequestSchema, CommandOptsSchema } from "./bridgeSchemas";

describe("Bridge Schema Validation (ADR-011)", () => {
  it("rejects request without session token", () => {
    const invalidRequest = {
      v: 1,
      kind: "request",
      id: "018f1234-5678-7abc-8def-123456789abc",
      method: "query.list_samples",
    };
    const result = BridgeRequestSchema.safeParse(invalidRequest);
    expect(result.success).toBe(false);
  });

  it("rejects request with invalid UUID", () => {
    const invalidRequest = {
      v: 1,
      session: "valid_session_token",
      kind: "request",
      id: "not-a-uuid",
      method: "query.list_samples",
    };
    const result = BridgeRequestSchema.safeParse(invalidRequest);
    expect(result.success).toBe(false);
  });

  it("accepts valid request", () => {
    const validRequest = {
      v: 1,
      session: "valid_session_token",
      kind: "request",
      id: "018f1234-5678-7abc-8def-123456789abc", // <-- Valid UUIDv7 (variant is '8')
      method: "query.list_samples",
      payload: { filter: { status: "received" } },
    };
    const result = BridgeRequestSchema.safeParse(validRequest);
    if (!result.success) {
      console.error("Zod Error:", JSON.stringify(result.error.format(), null, 2));
    }
    expect(result.success).toBe(true);
  });

  it("rejects command without idempotencyKey (ADR-011 §1)", () => {
    const invalidOpts = {
      expectedVersion: 1,
    };
    const result = CommandOptsSchema.safeParse(invalidOpts);
    expect(result.success).toBe(false);
  });

  it("accepts command with idempotencyKey", () => {
    const validOpts = {
      idempotencyKey: "018f1234-5678-7abc-8def-123456789abc", // <-- Valid UUIDv7
      expectedVersion: 1,
    };
    const result = CommandOptsSchema.safeParse(validOpts);
    if (!result.success) {
      console.error("Zod Error:", JSON.stringify(result.error.format(), null, 2));
    }
    expect(result.success).toBe(true);
  });
});