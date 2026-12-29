import { z } from "zod";

// Regex that strictly matches UUIDv1 through v7 (variant must be 8, 9, a, or b)
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-7][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Request from Iframe (Module UI) to Host (Parent Window)
export const BridgeRequestSchema = z.object({
  v: z.literal(1),
  session: z.string().min(1, "Session token required"),
  kind: z.literal("request"),
  id: z.string().regex(uuidRegex, "Request ID must be a valid UUID"),
  method: z.string().min(1, "Method name required"),
  payload: z.unknown().optional(),
});

export type BridgeRequest = z.infer<typeof BridgeRequestSchema>;

// Response from Host to Iframe
export const BridgeResponseSchema = z.object({
  v: z.literal(1),
  kind: z.literal("response"),
  id: z.string().regex(uuidRegex, "Response ID must match request ID"),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().optional(),
});

export type BridgeResponse = z.infer<typeof BridgeResponseSchema>;

// Command Options (Strictly enforced per ADR-011 §1)
export const CommandOptsSchema = z.object({
  idempotencyKey: z.string().regex(uuidRegex, "idempotencyKey must be a valid UUIDv7"),
  expectedVersion: z.number().int().positive().optional(),
});

export type CommandOpts = z.infer<typeof CommandOptsSchema>;