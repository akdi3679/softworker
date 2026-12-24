import { Hono } from "hono";
import { opsRouter } from "./packages/ops/index.js";
import { seedStaffIfEmpty } from "./packages/ops/index.js";

export async function createOpsApp() {
  await seedStaffIfEmpty();
  const app = new Hono();
  app.route("/ops", opsRouter);
  return app;
}