import argon2 from "argon2";

/** ADR-010: Argon2id, >= 64 MB memory cost. */
const HASH_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65_536,   // 64 MB in KiB
  timeCost: 3,
  parallelism: 1,
};

export const MIN_PASSWORD_LENGTH = 12;

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, HASH_OPTIONS);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
