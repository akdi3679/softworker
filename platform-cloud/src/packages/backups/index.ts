import { Hono } from "hono";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/index.js";
import { backups } from "./schema.js";
import { findOwnedProject } from "../projects/index.js";
import { requireAccount } from "../auth/index.js";

export const backupsRouter = new Hono();

backupsRouter.get("/projects/:projectId/backups", requireAccount, async (c) => {
  const accountId = c.get("accountId") as string;
  const projectId = c.req.param("projectId");

  const project = await findOwnedProject(accountId, projectId);
  if (!project) {
    return c.json({ error: "NotFoundError", detail: "project not found" }, 404);
  }

  const rows = await db.select().from(backups).where(eq(backups.projectId, projectId)).orderBy(desc(backups.createdAt));
  
  return c.json(rows.map(b => ({
    backup_id: b.backupId,
    size_bytes: b.sizeBytes,
    status: b.status,
    created_at: b.createdAt.toISOString(),
  })));
});

backupsRouter.get("/projects/:projectId/backups/latest", requireAccount, async (c) => {
  const accountId = c.get("accountId") as string;
  const projectId = c.req.param("projectId");

  const project = await findOwnedProject(accountId, projectId);
  if (!project) {
    return c.json({ error: "NotFoundError", detail: "project not found" }, 404);
  }

  const [latest] = await db.select().from(backups).where(eq(backups.projectId, projectId)).orderBy(desc(backups.createdAt)).limit(1);
  if (!latest) {
    return c.json({ error: "NotFoundError", detail: "no backups found" }, 404);
  }

  return c.json({
    backup_id: latest.backupId,
    size_bytes: latest.sizeBytes,
    status: latest.status,
    created_at: latest.createdAt.toISOString(),
  });
});

backupsRouter.get("/projects/:projectId/backups/:backupId", requireAccount, async (c) => {
  const accountId = c.get("accountId") as string;
  const projectId = c.req.param("projectId");
  const backupId = c.req.param("backupId");

  const project = await findOwnedProject(accountId, projectId);
  if (!project) {
    return c.json({ error: "NotFoundError", detail: "project not found" }, 404);
  }

  const [backup] = await db.select().from(backups).where(and(eq(backups.backupId, backupId), eq(backups.projectId, projectId))).limit(1);
  if (!backup) {
    return c.json({ error: "NotFoundError", detail: "backup not found" }, 404);
  }

  return c.json({
    backup_id: backup.backupId,
    size_bytes: backup.sizeBytes,
    wrapped_backup_key: backup.wrappedBackupKey,
    status: backup.status,
    created_at: backup.createdAt.toISOString(),
  });
});
