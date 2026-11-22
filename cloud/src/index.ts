import { Hono } from "hono";
import { serve } from "@hono/node-server";
import Database from "better-sqlite3";

const app = new Hono();
const db = new Database("cloud.db");

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    project_name TEXT,
    business_name TEXT,
    device_key TEXT,
    created_at TEXT
  );
`);

app.get("/health", (c) => c.json({ ok: true, service: "cloud" }));

// This is the endpoint the Tauri app will call
app.post("/v1/register", async (c) => {
  const body = await c.req.json();
  const { email, project_name, business_name, device_key } = body;
  const id = crypto.randomUUID();

  try {
    db.prepare(
      "INSERT INTO accounts (id, email, project_name, business_name, device_key, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, email, project_name, business_name, device_key, new Date().toISOString());
    
    console.log(`\n========================================`);
    console.log(`[CLOUD] 🟢 NEW LAB REGISTERED!`);
    console.log(`   Email:    ${email}`);
    console.log(`   Project:  ${project_name} (${business_name})`);
    console.log(`   Device:   ${device_key}`);
    console.log(`========================================\n`);
    
    return c.json({ account_id: id, message: "Registered" });
  } catch (e: any) {
    // If they already exist (UNIQUE constraint), just log it
    console.log(`[CLOUD] 🔵 Existing Lab reconnected: ${email} / ${project_name}`);
    return c.json({ account_id: "existing", message: "Already registered" });
  }
});

const port = 8787;
serve({ fetch: app.fetch, port });
console.log(`Cloud API running on http://localhost:${port}`);