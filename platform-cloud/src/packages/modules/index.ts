import { Hono } from "hono";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/index.js";
import { modules, moduleVersions } from "./schema.js";

export const modulesRouter = new Hono();

// GET /v1/modules - List available active modules
modulesRouter.get("/modules", async (c) => {
  const rows = await db.select().from(modules).where(eq(modules.state, "active"));
  return c.json(rows.map(m => ({ 
    module_id: m.moduleId, 
    name: m.name, 
    description: m.description 
  })));
});

// GET /v1/modules/:id/versions - List active versions for a module
modulesRouter.get("/modules/:id/versions", async (c) => {
  const moduleId = c.req.param("id");
  const rows = await db.select().from(moduleVersions)
    .where(and(eq(moduleVersions.moduleId, moduleId), eq(moduleVersions.state, "active")))
    .orderBy(desc(moduleVersions.version));
  
  return c.json(rows.map(v => ({ 
    version: v.version, 
    api_version: v.apiVersion, 
    published_at: v.publishedAt.toISOString() 
  })));
});

// GET /v1/modules/:id/versions/:version/manifest - Get the signed manifest
modulesRouter.get("/modules/:id/versions/:version/manifest", async (c) => {
  const moduleId = c.req.param("id");
  const version = c.req.param("version");
  
  const [v] = await db.select().from(moduleVersions)
    .where(and(
      eq(moduleVersions.moduleId, moduleId), 
      eq(moduleVersions.version, version), 
      eq(moduleVersions.state, "active")
    ))
    .limit(1);
    
  if (!v) return c.json({ error: "NotFoundError", detail: "module version not found" }, 404);
  
  return c.json(v.manifest);
});

// GET /v1/modules/:id/versions/:version/package - Download the encrypted bundle
// Note: The bundle is encrypted to the specific device's X25519 key (ADR-007), 
// so serving it publicly is safe; the device cannot decrypt it without its key.
modulesRouter.get("/modules/:id/versions/:version/package", async (c) => {
  const moduleId = c.req.param("id");
  const version = c.req.param("version");
  
  const [v] = await db.select().from(moduleVersions)
    .where(and(
      eq(moduleVersions.moduleId, moduleId), 
      eq(moduleVersions.version, version), 
      eq(moduleVersions.state, "active")
    ))
    .limit(1);
    
  if (!v) return c.json({ error: "NotFoundError", detail: "module version not found" }, 404);
  
  // Phase 7 will serve the actual MinIO blob. For v1, we return the metadata.
  return c.json({
    module_id: moduleId,
    version: v.version,
    package_blob_id: v.packageBlobId || "stub-blob-id-v1",
    message: "Package download endpoint (MinIO integration in Phase 7)"
  });
});

// POST /v1/modules/:id/versions/:version/sign — Sign a manifest (Lock 13)
import { signManifest } from "./signer.js";

modulesRouter.post("/modules/:id/versions/:version/sign", async (c) => {
  const moduleId = c.req.param("id");
  const version = c.req.param("version");
  
  const [v] = await db.select().from(moduleVersions)
    .where(and(
      eq(moduleVersions.moduleId, moduleId), 
      eq(moduleVersions.version, version), 
      eq(moduleVersions.state, "active")
    ))
    .limit(1);
    
  if (!v) return c.json({ error: "NotFoundError", detail: "module version not found" }, 404);
  
  // Sign the manifest
  const signature = await signManifest(v.manifest);
  
  // Update the manifest with signature metadata
  const signedManifest = {
    ...v.manifest,
    signature: {
      algorithm: signature.algorithm,
      signature: signature.signature,
      signed_at: signature.signedAt,
      signer_id: signature.signerId,
    },
  };
  
  await db.update(moduleVersions)
    .set({ manifest: signedManifest })
    .where(eq(moduleVersions.id, v.id));
  
  return c.json({
    module_id: moduleId,
    version: v.version,
    signature: signature,
    message: "Manifest signed successfully (stub signer)",
  });
});
