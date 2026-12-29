import { z } from "zod";
import { describe, it, expect } from "vitest";
import { BridgeRequestSchema, CommandOptsSchema } from "./bridgeSchemas.ts"; // <-- Add .ts extension
// Request from Iframe (Module UI) to Host (Parent Window)
export const BridgeRequestSchema = z.object({
  v: z.literal(1),
  session: z.string().min(1, "Session token required"),
  kind: z.literal("request"),
  id: z.string().uuid("Request ID must be a valid UUID"),
  method: z.string().min(1, "Method name required"),
  payload: z.unknown().optional(),
});

export type BridgeRequest = z.infer<typeof BridgeRequestSchema>;

// Response from Host to Iframe
export const BridgeResponseSchema = z.object({
  v: z.literal(1),
  kind: z.literal("response"),
  id: z.string().uuid("Response ID must match request ID"),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().optional(),
});

export type BridgeResponse = z.infer<typeof BridgeResponseSchema>;

// Command Options (Strictly enforced)
export const CommandOptsSchema = z.object({
  idempotencyKey: z.string().uuid("idempotencyKey must be a valid UUIDv7"),
  expectedVersion: z.number().int().positive().optional(),
});

export type CommandOpts = z.infer<typeof CommandOptsSchema>;