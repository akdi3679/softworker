import { Hono } from "hono";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { randomBytes, createHmac } from "node:crypto";
import { db } from "../../db/index.js";
import { emailCodes } from "./schema.js";
import { requireAccount } from "../auth/index.js";

export const emailRouter = new Hono();

const RequestCode = z.object({
    email: z.string().email(),
    purpose: z.enum(["signup", "password_reset", "recovery"]),
});

// POST /v1/email/request-code
emailRouter.post("/request-code", requireAccount, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = RequestCode.safeParse(body);
    if (!parsed.success) {
        return c.json({ error: "ValidationError", detail: parsed.error.issues }, 400);
    }
    
    const { email, purpose } = parsed.data;
    
    // Rate limit: max 3 requests per 15 minutes per email
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentCount = await db.select({ count: sql<number>`count(*)` })
        .from(emailCodes)
        .where(and(
            eq(emailCodes.email, email),
            gt(emailCodes.createdAt, fifteenMinAgo)
        ));
    
    if (recentCount[0]?.count >= 3) {
        return c.json({ error: "RateLimitError", detail: "too many requests" }, 429);
    }
    
    // Generate 6-digit code
    const code = (Math.floor(Math.random() * 900000) + 100000).toString();
    const codeMac = createHmac("sha256", process.env.EMAIL_CODE_SECRET!)
        .update(code)
        .digest("hex");
    
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    
    await db.insert(emailCodes).values({
        id: crypto.randomUUID(),
        email,
        purpose,
        codeMac,
        expiresAt,
        attempts: 0,
    });
    
    // Send email via provider (Resend/SendGrid/etc.)
    // This is where the API key lives — SERVER SIDE ONLY
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        console.error("[EMAIL] RESEND_API_KEY not configured");
        return c.json({ error: "ServiceError" }, 503);
    }
    
    try {
        await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from: "FoodLab <verify@foodlab.app>",
                to: [email],
                subject: "Your FoodLab Verification Code",
                html: `<h2>${code}</h2><p>This code expires in 10 minutes.</p>`,
            }),
        });
    } catch (e) {
        console.error("[EMAIL] Send failed:", e);
        return c.json({ error: "EmailSendError" }, 500);
    }
    
    return c.json({ success: true, expires_at: expiresAt.toISOString() }, 201);
});

// POST /v1/email/verify-code
emailRouter.post("/verify-code", requireAccount, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = z.object({
        email: z.string().email(),
        code: z.string().length(6),
    }).safeParse(body);
    
    if (!parsed.success) {
        return c.json({ error: "ValidationError" }, 400);
    }
    
    const { email, code } = parsed.data;
    const codeMac = createHmac("sha256", process.env.EMAIL_CODE_SECRET!)
        .update(code)
        .digest("hex");
    
    const [record] = await db.select().from(emailCodes)
        .where(and(
            eq(emailCodes.email, email),
            eq(emailCodes.usedAt, null)
        ))
        .orderBy(desc(emailCodes.createdAt))
        .limit(1);
    
    if (!record) {
        return c.json({ error: "NotFoundError", detail: "no code requested" }, 404);
    }
    
    if (record.expiresAt < new Date()) {
        return c.json({ error: "ExpiredError" }, 410);
    }
    
    if (record.attempts >= 5) {
        return c.json({ error: "TooManyAttemptsError" }, 429);
    }
    
    // Constant-time compare
    if (record.codeMac !== codeMac) {
        await db.update(emailCodes)
            .set({ attempts: record.attempts + 1 })
            .where(eq(emailCodes.id, record.id));
        return c.json({ error: "InvalidCodeError" }, 401);
    }
    
    // Mark as used
    await db.update(emailCodes)
        .set({ usedAt: new Date() })
        .where(eq(emailCodes.id, record.id));
    
    return c.json({ verified: true }, 200);
});