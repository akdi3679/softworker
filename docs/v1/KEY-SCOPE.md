# v1 Key Scope — Which Keys Are Active

**Status:** Locked
**Supersedes:** the former `v1/ADR-022-key-custody.md` (deleted; content merged into big-doc ADR-022 and this file)
**Authoritative hierarchy:** `docs/architecture/02-DECISIONS/ADR-022-key-custody-and-recovery.md`

This file records **which keys from the big-doc hierarchy are active in v1** and which are deferred. It is a scope document, not a second key hierarchy. If it disagrees with big-doc ADR-022, the big doc wins.

---

## Active in v1

| Key | Generation | Custody | v1 use |
|---|---|---|---|
| **Device Signing Key** (Ed25519) | Signup / first sign-in (per account; names include account id) | OS keychain | Identity, bundle `device_bind` verification, audit signatures |
| **Device Encryption Key** (X25519) | Signup / first sign-in (per account; names include account id) | OS keychain | Unwraps module Content Keys; receives transfer bundles |
| **Project Master Key** | Project creation | OS keychain | Wraps `keys/keyring.enc` |
| **Project DB Key** | Project creation | Inside keyring | SQLCipher key for `project.db`. **Random 32 bytes. Never derived from a signing key.** |
| **Backup Key** | Per backup | Random 32 B, wrapped to Cloud Escrow public key | AES-256-GCM archive encryption |
| **Backup Passphrase Wrapping Key** | At backup time, from a customer passphrase (Argon2id → HKDF) | Never stored, never escrowed | Wraps the Backup Key of a **local-only backup** ("take local backup", Phase 7) |
| **Device Session Key** (P-256) | Signup / first sign-in on this PC | TPM non-exportable if present, else OS keychain | DPoP proofs, token binding (`cnf.jkt`). Protection recorded in `devices.key_protection`. |

---

## Deferred (slot reserved, not used in v1)

| Key | Arrives in | Why deferred |
|---|---|---|
| Project Keyring Key | v1.1 (Users) | Wraps per-resource content keys; no Users in v1 |
| Project Blind Index Key | v1.1 (Users) | HMAC search tokens; no encrypted-field search in v1 |
| Projection Cache Key | v1.1 (Users) | Encrypts per-member snapshot caches; no Users in v1 |
| Recovery Code Wrapping Key | Post-v1 (zero-knowledge mode) | v1 is assisted-mode only |
| Manual (Plan 4) backups | Plan 4 | Same key type as above; the plan is not offered |

The keyring file format reserves `null` slots for the deferred keys from day one (big-doc ADR-022 §3.1). Adding them in v1.1 is a **code change, not a format change**.

---

## The password boundary (amended by ADR-025)
- **Account password:** Cloud authentication only (≥15 chars). Never stored on
  the device. Derives nothing.
- **Local unlock code:** a separate device secret chosen at signup. Argon2id
  hash in `admin_state.db` → `local_accounts`. Gates the app UI; derives no key;
  never sent to the Cloud. Windows Hello / Touch ID optional.
- OS keychain → Project Master Key → keyring → Project DB Key (unchanged).
- No password-wrapped keyring copy exists. A16 residual unchanged: a process
  running as the same OS user can read the keychain.
---

## Escrow model (corrected)

The Backup Key is random **per backup**. Nothing is escrowed "at creation."

1. Project registration returns the project's **Escrow public key** (algorithm pinned at Phase 0, ADR-022 §2).
2. Every backup wraps its own Backup Key to that public key and uploads ciphertext + wrapped key.
3. Recovery: HSM unwraps, re-wraps to the **new device's X25519 key**, after 2FA + 48 h wait + alerts + quorum approval (big-doc ADR-022 §2).
4. There is no `POST /v1/projects/{id}/escrow` endpoint. The escrow public key comes from `POST /v1/projects` (registration response) or `GET /v1/projects/{id}/escrow-public-key`.

---

## Device replacement (planned, old device available)

Transfer bundle: Project Master Key + keyring contents, wrapped to the **new** device's X25519 public key. Transferred via LAN or USB. No escrow release and no 48-hour wait; the Cloud is still contacted to register the replacement (`POST /v1/devices/{id}/replace`), and the new device is read-only until that contact (ADR-014 §3). No password-derived key.

---

## Enforcement (v1-specific)

- No code path may call Argon2 on the **account password** and use the output as key material. Argon2id on a **backup passphrase** is required and permitted. Separate functions, distinct input types; CI asserts the account-password type never reaches a key-derivation function.
- No code path may call HKDF with an Ed25519 key as input. Lint rule.
- The Project DB Key is never written to disk, logged, or sent.
- `restore_from_backup` must succeed on a device whose keypairs differ from the one that created the backup.
- SQLCipher key passed in `x'hex'` form (ADR-005).