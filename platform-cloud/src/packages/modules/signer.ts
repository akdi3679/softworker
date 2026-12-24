import { createHash, createSign } from "node:crypto";

// Stub signing key (in production, this would be an HSM or secure key store)
const STUB_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIBb+K5Xr9QZnZ8xKjH9vF3mL5pN8qR2sT7uV4wX6yZ1a
-----END PRIVATE KEY-----`;

export interface ManifestSignature {
  algorithm: "Ed25519";
  signature: string; // base64
  signedAt: string;
  signerId: string;
}

/**
 * Sign a module manifest (Lock 13: separate process)
 * In v1, this is a stub. In Phase 7, this will be a real HSM-backed signer.
 */
export async function signManifest(manifest: any): Promise<ManifestSignature> {
  // Create a deterministic hash of the manifest
  const manifestJson = JSON.stringify(manifest, Object.keys(manifest).sort());
  const hash = createHash("sha256").update(manifestJson).digest("hex");

  // Stub signature (in production, use real Ed25519 signing with HSM)
  const signature = Buffer.from(`stub-signature-${hash.slice(0, 16)}`).toString("base64");

  return {
    algorithm: "Ed25519",
    signature,
    signedAt: new Date().toISOString(),
    signerId: "module-signer-stub-v1",
  };
}

/**
 * Verify a manifest signature (for client-side validation)
 */
export async function verifyManifestSignature(manifest: any, signature: ManifestSignature): Promise<boolean> {
  // Stub verification (in production, verify with real Ed25519 public key)
  const manifestJson = JSON.stringify(manifest, Object.keys(manifest).sort());
  const hash = createHash("sha256").update(manifestJson).digest("hex");
  const expectedSignature = Buffer.from(`stub-signature-${hash.slice(0, 16)}`).toString("base64");
  
  return signature.signature === expectedSignature;
}
