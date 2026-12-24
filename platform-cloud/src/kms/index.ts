import { createCipheriv, randomBytes, randomUUID, generateKeyPairSync } from "node:crypto";
import { db } from "../db/index.js";
import { kmsKeys } from "./schema.js";
import { env } from "../env.js";

export interface EscrowKeypair {
  keyId: string;
  algorithm: "x25519";
  publicKeyHex: string;
}

function masterKey(): Buffer {
  return Buffer.from(env.CLOUD_MASTER_KEY, "hex");
}

function seal(plain: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  const tag = c.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export async function generateEscrowKeypair(): Promise<EscrowKeypair> {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const pubRaw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const privRaw = privateKey.export({ format: "der", type: "pkcs8" }).subarray(-32);

  const keyId = randomUUID();
  await db.insert(kmsKeys).values({
    keyId,
    algorithm: "x25519",
    wrappedPrivateKey: seal(privRaw),
  });
  
  return { keyId, algorithm: "x25519", publicKeyHex: pubRaw.toString("hex") };
}
