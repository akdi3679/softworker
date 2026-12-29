import { Hono } from "hono";
import { cors } from "hono/cors";
import { pool } from "./db/index.js";
import { authRouter } from "./packages/auth/index.js";
import { projectsRouter } from "./packages/projects/index.js";
import { billingRouter, seedPlansIfEmpty } from "./packages/billing/index.js";
import { backupsRouter } from "./packages/backups/index.js";
import { modulesRouter } from "./packages/modules/index.js";
import { recoveryRouter } from "./packages/recovery/index.js";
import { startBackgroundWorker } from "./packages/jobs/worker.js";

export async function createApp() {
 

  try {
    await seedPlansIfEmpty();
  } catch (e) {
    console.warn("⚠️  Plan seeding skipped (tables may not exist yet):", e);
  }

  const app = new Hono();


  app.onError((err, c) => {
    console.error("[HTTP ERROR]", c.req.method, c.req.path, err);
    return c.json({ error: "InternalServerError" }, 500);
  });

  const allowedOrigins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    process.env.FRONTEND_URL || "https://platform-frontend.onrender.com",
  ];

  const corsOrigin = (origin: string) =>
    allowedOrigins.includes(origin) || origin.endsWith(".onrender.com")
      ? origin
      : allowedOrigins[0];

  app.use("/v1/*", cors({
    origin: corsOrigin,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    exposeHeaders: ["Content-Length", "Set-Cookie"],
    maxAge: 600,
    credentials: true,
  }));

  app.get("/health", (c) => c.json({ ok: true, service: "platform-cloud" }));
  app.get("/health/deep", async (c) => {
    try {
      const r = await pool.query("SELECT 1 AS up");
      return c.json({ ok: r.rows[0]?.up === 1, db: "up" });
    } catch (e) {
      console.error("[health/deep]", e);
      return c.json({ ok: false, db: "down" }, 503);
    }
  });

  app.route("/v1", authRouter);
  app.route("/v1", projectsRouter);
  app.route("/v1", billingRouter);
  app.route("/v1", backupsRouter);
  app.route("/v1", modulesRouter);
  app.route("/v1", recoveryRouter);

  app.all("/ops/*", (c) => c.json({ error: "NotFoundError" }, 404));

  if (!process.env.VITEST && process.env.NODE_ENV !== "test") {
    startBackgroundWorker();
  }

  return app;
}