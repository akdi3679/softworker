import { eq, and, lt } from "drizzle-orm";
import { db } from "../../db/index.js";
import { backgroundJobs } from "./schema.js";
import { cleanupRevokedTokens, cleanupExpiredTokens } from "../ops/index.js";
import { randomUUID } from "node:crypto";

let isRunning = false;

async function processAppRegistration(payload: any) {
  await new Promise(resolve => setTimeout(resolve, 500));
  if (Math.random() < 0.1) {
    throw new Error("Simulated transient network failure");
  }
  console.log(`[JOB] Successfully processed app registration for project: ${payload.projectId}`);
}

async function processJob(job: any) {
  try {
    if (job.type === "app_registration") {
      await processAppRegistration(job.payload);
    } else {
      console.warn(`[JOB] Unknown job type: ${job.type}`);
    }

    await db.update(backgroundJobs)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(backgroundJobs.id, job.id));
      
  } catch (error: any) {
    const attempts = job.attempts + 1;
    const maxAttempts = job.maxAttempts || 3;

    if (attempts >= maxAttempts) {
      await db.update(backgroundJobs)
        .set({ status: "failed", attempts, error: error.message, updatedAt: new Date() })
        .where(eq(backgroundJobs.id, job.id));
      console.error(`[JOB] Job ${job.id} failed permanently after ${attempts} attempts:`, error.message);
    } else {
      await db.update(backgroundJobs)
        .set({ status: "pending", attempts, error: error.message, updatedAt: new Date() })
        .where(eq(backgroundJobs.id, job.id));
      console.warn(`[JOB] Job ${job.id} failed (attempt ${attempts}/${maxAttempts}), scheduled for retry.`);
    }
  }
}

export async function startBackgroundWorker() {
  if (isRunning) return;
  isRunning = true;
  console.log("[WORKER] Background job worker started.");

  let cleanupCounter = 0;

  const poll = async () => {
    if (!isRunning) return;

    try {
      const jobs = await db.select().from(backgroundJobs)
        .where(and(
          eq(backgroundJobs.status, "pending"),
          lt(backgroundJobs.attempts, backgroundJobs.maxAttempts)
        ))
        .limit(5);

      for (const job of jobs) {
        await db.update(backgroundJobs)
          .set({ status: "processing", updatedAt: new Date() })
          .where(eq(backgroundJobs.id, job.id));
        
        processJob(job).catch(err => console.error("[WORKER] Unhandled job error:", err));
      }

      // ✅ Cleanup toutes les heures (30 polls * 2s = 60s, donc toutes les 60 minutes)
      cleanupCounter++;
      if (cleanupCounter >= 1800) { // 1800 * 2s = 3600s = 1h
        cleanupCounter = 0;
        try {
          await cleanupRevokedTokens();
          await cleanupExpiredTokens();
        } catch (err) {
          console.error("[WORKER] Cleanup error:", err);
        }
      }
    } catch (err) {
      console.error("[WORKER] Polling error:", err);
    }

    setTimeout(poll, 2000);
  };

  poll();
}

export function stopBackgroundWorker() {
  isRunning = false;
  console.log("[WORKER] Background job worker stopped.");
}

export async function enqueueJob(type: string, payload: any, maxAttempts = 3) {
  const jobId = randomUUID();
  await db.insert(backgroundJobs).values({
    id: jobId,
    type,
    payload,
    status: "pending",
    attempts: 0,
    maxAttempts,
  });
  return jobId;
}
