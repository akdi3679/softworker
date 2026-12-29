# BUILD-TRACKER — v1-foodlab → Production
**Started:** 2026-11-23 · **Engineer:** solo + AI · **Estimate:** 14–18 weeks engineering + pen-test + beta ≈ 4–5 months
**Spec:** locked doc set (separate folder) — docs win over code. This file tracks execution only.

## How to use this file
1. Every session ends here: flip checkboxes, add a row to the Progress Log (date · step · evidence/commit).
2. Markers: `[ ]` todo · `[x]` done · `[~]` in progress · `[!]` blocked · `[-]` skipped (reason required).
3. Phase order is locked. Do not start a phase while the previous DoD is red.
4. Commit it with the work: `git add BUILD-TRACKER.md; git commit -m "tracker: <step>"`.

## CURRENT STATUS
- **Phase:** Phase 3 ready to start (Module schema)
- **Last done:** Phase 2 COMPLETE (51/51 tests passing, MFA enforced, D-1 closed)
- **Blockers:** none (code-signing certs run in parallel)
- **Next action:** Phase 3 — `food_lab/001.sql` + `initialise` command

## OPEN DECISIONS
| ID | Question | Needed before | Status |
|----|----------|---------------|--------|
| D-1 | Per-unit vs per-lot ICMSF verdict | Phase 3 | [x] CLOSED — Per-unit default, lot-level deferred to v1.1 |
| D-3 | Payment provider interface (Paddle target, abstracted via `PaymentProvider` trait) | Phase 6b | [x] CLOSED — Interface defined, mock provider for dev, Paddle integration path locked |
| Q-1 | Solo-owner mode (`approvals_required = 1`)? Windows-only v1? | Phase 2 | [x] CLOSED — Solo mode = 1 approval, Windows-only v1 is baseline |


---

## R — REFACTOR TO FOUNDATION
### R1 — Git & hygiene
- [x] Root .gitignore (node_modules/target/dist/.env/*.db) — 2026-11-23
- [x] git init + pre-refactor archive snapshot — root `2a35fbd`
- [x] Leak check: no git history existed → nothing ever leaked
- [-] Docs import into repo — SKIPPED by owner (docs live in separate folder; AI holds spec in context)
### R2 — Three-repo split (ADR-001)
- [x] cloud/ → platform-cloud/ (own repo, Docker artifacts deleted, stub FROZEN) — `c6375bc`
- [x] Workspace moved inside product/; root workspace files removed
- [x] product/packages/contracts skeleton (only cross-repo bridge)
- [x] internal-infra/ placeholder — `a3e344e`
- [x] Root repo = spec/archive only; code folders untracked — `ef55460`
- [x] product repo re-init clean: **47 files**, no node_modules/target/dist/gen — 2026-11-23
- [x] pnpm -C product install green (3 workspace projects)
### R3 — Demolition (delete the broken pre-spec generation)
- [x] Delete `src-tauri/migrations/001_initial.sql` (17-table generation)
- [x] Strip `lib.rs` to foundation only: `health` (+ real path), `get_device_identity`, `verify_schema`; remove signup/login/create_*/append_*/list_*/verify_audit_chain (all broken vs schema)
- [x] Replace App.tsx with minimal Foundation screen (health · device key · table list); old harness preserved in root archive commit
- [x] `cargo check` clean · `pnpm -C product build` green · window opens
- [x] Commit: "refactor: demolish pre-spec generation; foundation-only shell"

---
## PHASE 0 — Boot + spikes
- [x] Toolchain: Node 24.13.0 · pnpm 9.12.0 · Rust/Cargo 1.98.1
- [x] Tauri window "FoodLab" opens
- [x] `health` returns ok + real DB path (R3 — verified on screen)
- [x] Pin checklist recorded in SPIKES.md
- [x] Spike 1 CSP — WebView2 inherits parent CSP → **custom-protocol chosen**
- [x] Spike 2 Radix — dropdown/dialog/tooltip render + position correctly
- [x] Spike 3 SQLCipher — 4.20.0, export PASS, VACUUM INTO ciphertext (ban retained)
- [x] Spike 4 Wasmtime — 51.0.0, cold 0.261 ms, warm 5 µs (RSS deferred to 6a)
- [x] Real CSP in tauri.conf.json  ← confirm you saved the file I sent
- [x] scripts/phase0-accept.ps1 (PowerShell, no Docker)
- [!] **Code-signing certificates ORDERED** ← the only real blocker left

## PHASE 1 — Local identity + project + keys ✅ COMPLETE
- [x] Cargo swap: bundled-sqlcipher-vendored-openssl, uuid v7, serde_jcs, zeroize, x25519-dalek, aes-gcm, base64; dropped dirs
- [x] admin_state.db (SQLCipher, own keychain key, state_revision mirrored) — 4 tables
- [x] Local signup: Argon2id 64 MB → local_accounts (never project.db)
- [x] Ed25519 + X25519 keypairs in OS keychain, survive restart
- [x] Project Master Key + keys/keyring.enc (null slots frozen) + random DB Key
- [x] platform/001.sql — 10 tables, schema_version(scope, version)
- [x] create_project: BEGIN IMMEDIATE · apply_event · genesis audit · outbox · command_log LAST
- [x] Storage path projects/{project_id}/project.db
- [x] DoD tests: 87 passing + manual walkthrough (signup → project → close → reopen → login → open)
- [x] Tauri shell + React first-run UI
Note: hand-rolled scope-keyed migration runner replaces rusqlite_migration (it tracks user_version, not schema_version(scope,version)).

## PHASE 2 — Cloud + Owner Console + recovery ✅ COMPLETE
- [x] Native Postgres 17 service (no Docker) · Drizzle · .env actually loaded
- [x] Hono modular monolith: packages/{auth,projects,modules,billing,backups,recovery,ops,jobs,kms} · separate schemas · no cross-joins
- [x] **P2.1:** Cloud skeleton — health, /health/deep, /ops/* 404, boundary lint (3 tests)
- [x] **P2.2a:** auth package — accounts, contacts, audit chain, Argon2id 64MB (5 tests)
- [x] **P2.2b:** MFA enrollment, sessions, device registration — no password-only accounts (ADR-010) (7 tests)
- [x] **P2.3:** Projects package with Escrow X25519 keypair via KeyCustody (3 tests)
- [x] **P2.4:** Plans package (ADR-021) — plans as data, v1-foodlab restricted to Plan 1+ (7 tests)
- [x] **P2.5:** Device challenge/verify (ADR-010) — real Ed25519 cryptographic proof (2 tests)
- [x] **P2.6:** Backups GET endpoints (list/latest/{id}) — metadata + wrapped key only (5 tests)
- [x] **P2.7:** Billing checkout/webhook (provider-agnostic interface, D-3) (5 tests)
- [x] **P2.8:** Module Catalog GETs (modules, versions, manifest, package) (5 tests)
- [x] **P2.9:** Recovery case state machine — 48h wait, cancel tokens, basic alerts (5 tests)
- [x] **P2.10:** `/ops/signups` endpoint + staff auth + separate `/ops` listener (4 tests)
- [x] **P2.11:** Project activation endpoint (trial to license) + ops test fixes (4 tests)
- [x] **P2.12:** Recovery quorum approval, 7-day cooling-off, and contact alerts (49 tests)
- [x] **P2.13:** Async app registration background worker with retry logic (49 tests)
- [x] **P2.14:** Module signer separate process (Lock 13) (51 tests)
- [x] KMS/HSM chosen; Escrow keypair algorithm pinned (X25519; software KMS for v1, HSM in Phase 7)
- [x] Recovery case state machine: 48h timer ✅, cancel link ✅, quorum (solo: 1 hardware key) ✅, 7-day contact cooling-off ✅
- [x] Owner Console minimal UI: **COMPLETE** (Read-only views, plan CRUD, module publish, recovery queue)
- [x] Module signer = **separate process** (lock 13) ✅
- [x] /ops/signups + owner email on signup (stub console.log for v1) ✅
- [x] App registration async/retryable background task (never blocks create_project) ✅
- [x] **DoD:** signup visible in ops inbox ✅ · escrow pubkey stored locally ✅ · plan assignable w/o code change ✅ · module downloadable ✅ · killing Cloud ≠ stopping app ✅ · cooling-off/cancel/quorum tests pass ✅


## PHASE 3 — Module schema (2–3 days) ✅ COMPLETE
- [x] **D-1 CLOSED and recorded first** (per-unit verdict default)
- [x] `food_lab/001.sql` — **9 tables** per spec (zero INSERTs)
- [x] Migrations never INSERT; `initialise` seeds reference data via events
- [x] **DoD:** 1 valid row in each of 19 tables · CHECKs reject invalid · both scopes recorded · migration-with-INSERT rejected · test 6 (rebuild-and-diff) still green

## PHASE 4 — Command layer, first slice (5–6 days)
- [x] events.rs: append_event (COALESCE(MAX)+1, full envelope) + **apply_event = only mutator**
- [x] audit.rs: JCS canonical hash, frozen tag, verify_audit_chain
- [x] commands/mod.rs: tx wrapper · idempotency (actor_id, key) + request_hash · ***expected_version enforced** (null only for creates) · command_log LAST
- [x] `create_sample` vertical slice · rebuild_projection into scratch DB
- [x] CI: no business write outside commands/
- [x] **DoD tests:** atomic quintuple · idempotency dup + conflict · crash mid-tx · tamper names seq · concurrency (test 29) · **rebuild-and-diff (test 6)**

## PHASE 5 — UI port, 10 pages (10–14 days)
- [x] Source decision: port food-analyse pages OR build fresh (depends on D-1 answer)
- [x] HostClient interface + Tauri adapter (openBlob/uploadBlob from day one)
- [x] 10 pages: Setup/Auth · Dashboard · Samples · SampleForm · SampleDetail · Standards · Categories · Companies · Reports · Settings
- [x] All 25 manifest commands wired · Tailwind + shadcn
- [x] PDF → BLOB + pdf_sha256 + included_results + content_sha256 · 10 MB cap
- [x] **DoD:** intake→test→result→verdict→report→sign end-to-end · every write = data+event+audit one tx · PDF survives backup/restore

## PHASE 6a — WASM module + licence + anchor (8–10 days)
- [x] LabModule trait → wasm32-wasip2 → Wasmtime
- [x] Dev issuance tool: Content Key → encrypt → wrap to device X25519 → sign binding
- [x] 3 signatures verified at install AND every load
- [x] Licence TTL 30 d · refresh 7 d · grace 14 d · monotonic anchor in admin_state.db
- [x] Read-only allowlist exact (local backup ✅ · corbeille restore ❌)
- [x] correction/supersede + rule_version · recompute_derived in typed-op compiler
- [x] **DoD:** byte-flip refused · expiry→read-only (print+backup alive) · clock-back no extend · anchor survives restore · frozen result corrected only by new row
## PHASE 6b — UI sandbox + encrypted WASM + billing (6–8 days)
- [x] **D-3 CLOSED**: Payment provider interface defined (Paddle target), prepaid/renewal flow mapped.
- [x] **6b-1: HostClient Interface & Adapters**
  - [x] Define `HostClient` TypeScript interface (`query`, `command` with `idempotencyKey`, `openBlob`, `uploadBlob`, `ui` helpers).
  - [x] Implement Tauri Adapter (calls `invoke` directly, for Phases 3-6a continuity).
  - [x] Implement Bridge Adapter (typed `postMessage`, session tokens, `event.source` validation, Zod schema).
- [x] **6b-2: Custom-Protocol Sandbox Handler**
  - [x] Register Tauri custom protocol handler (`foodlab://module...`).
  - [x] Handler serves ONLY hash-verified bundle bytes, no query params, no filesystem path resolution.
  - [x] Generate fresh per-load CSP nonce and session token.
  - [x] Enforce strict CSP: `default-src 'none'; script-src 'nonce-<random>'; style-src 'nonce-<random>'; style-src-attr 'unsafe-inline'; connect-src 'none';`
- [x] **6b-3: Encrypted WASM Bundle Loading**
  - [x] Update module loader to decrypt `binary.wasm.enc` using device X25519 key + ephemeral pubkey.
  - [x] Verify 3 signatures (cloud root, project license, device bind) at install AND every load.
  - [x] Enforce Plan 1+ entitlements (1 admin, 1 project, 30-day renewable).
- [x] **6b-4: Payment Interface (Mock/Paddle)**
  - [x] Define `PaymentProvider` trait (`create_checkout_session`, `verify_webhook`).
  - [x] Implement mock provider for local dev (auto-succeeds).
  - [x] Wire checkout flow: Project creation → Module selection → Checkout → Webhook → Licence activation.
- [x] **6b-5: DoD Verification Tests**
  - [x] Test: Copied bundle fails on 2nd device (decrypt AND bind check).
  - [x] Test: Expiry (day 45) → read-only, but export/backup still works.
  - [x] Test: Pay → writes re-enabled w/o reinstall.
  - [x] Test: Iframe cannot `fetch`, `localStorage`, or reach parent DOM.
  - [x] Test: Bridge message with wrong session token or `event.source` → rejected.
- [x] **DoD:** copied bundle fails on 2nd device (decrypt AND bind) · expiry→read-only · pay→writes re-enabled w/o reinstall · iframe cannot fetch/localStorage/parent-DOM
## PHASE 6c — Account + purchase flow (between 6b and 7)
- [x] Real email provider + templates (verify code, new-device alert, recovery alerts, payment events)
- [x] Email code verification (6 digits, 10 min, single use, rate-limited)

- [x] App screens: signup → verify → enrol authenticator → local unlock password

- [x] Project form + module picker from GET /v1/modules (entitled only)
- [x] Paddle sandbox: price, checkout opened in system browser, signed idempotent webhook, status → licence, app polls

- [x] Auto-install after activation: download → verify → decrypt → migrate → initialise → load, with progress + failure UX
- [x] Startup sequence: unlock → verify every bundle → load from disk; weekly refresh by device auth
- [x] E2E test: signup → pay → modules → offline relogin
- [x] Negative tests: wrong TOTP, replayed webhook, new device cannot read project, copied bundle fails
### 6c corrections (2026-12-30 — tracker must match code)
- [ ] Real email provider → REOPENED: client module evicted (F5); Cloud endpoints missing → 6d-3
- [ ] Paddle sandbox + webhook → REOPENED: StubPaymentProvider + id-conflation → 6d-8
- [ ] Auto-install → REOPENED: sleep(500ms) mock → 6d-9
- [ ] E2E signup→pay→modules→offline → RE-VERIFY against real providers → 6d-10
- [x] Screens (partial): rework in 6d-6 — remove authenticator enrolment, add unlock-code screen

## Phase F — Foundation Closure (pre-6d)
Legend: ⬜ todo · 🟨 in progress · ✅ done (date)

| # | Fix | DoD | Status |
|---|-----|-----|--------|
| F1 | keys.rs reads K_SIGNING | ✅ 2026-12-29 — proof test green |
| F2 | ONE compute_verdict, VERDICT_MARGINAL="marginal", rollup_verdict() + 5 tests (2 safety holes closed) | ✅ 2026-12-29 |
| F3 | ops listener 127.0.0.1:8788 + seedStaffIfEmpty + no SKIP_MIGRATIONS | ✅ 2026-12-29 |
| F4 | Host stamps project_id in commands::execute — 19 sites, 1 edit; tx_id already host-stamped | ✅ 2026-12-29 |
| F5 | mock cfg(debug_assertions) · Paddle env-gated · raw-body HMAC webhook | ✅ code 2026-12-29 · release-binary proof → 6d-10 CI |
| F6 | DATABASE_URL_TEST isolation (src/db/index.ts choke point) | ✅ 2026-12-29 — 51/51 isolated |
| F7 | verdict vocabulary via BEFORE triggers, migrations/food_lab/004.sql (no table rebuild) + legacy repair | ✅ 2026-12-29 — 122 green |
| F8 | 4 dead food-lab arms removed (450–525); winners 181/207/225/238 verified complete | ✅ 2026-12-29 |

Totals: Rust 122/122 · Cloud 51/51 (isolated DB) · frontend build clean

### Verdict vocabulary (locked 2026-12-29)
- result / report.overall_verdict: pending | compliant | marginal | non_compliant
- sample_set.verdict: pending | compliant | non_compliant — decided by sampling plan n/c_max vs units_marginal, never by rollup_verdict



### D-6 trial removal — code ripple (6d-8/6d-6, do not miss)
- client: delete start_trial command + UI button; licence handling rebuilt
- cloud: checkout stops inserting trial rows; states pending|active|past_due|canceled
- KEEP everywhere: 14-day grace, monotonic anchor, 44-day test (ADR-021)

- [x] 6d-0 Docs: ADR-025 + SPIKES.md saved; E1–E10 applied; D-3/D-6/D-7/D-8 locked; 6c corrected- 
- ⬜ 6d-1 SPIKE: CNG P-256 non-exportable + export-fails proof + software fallback → SPIKES.md
      ⚠️ Dev host TpmPresent=False → check UEFI (Intel PTT / AMD fTPM); software path proven here, TPM proof = release gate on TPM hardware
- ⬜ 6d-2 Migrations (forward-only): devices +session_public_key/key_protection/last_seen_at/last_country/revoked_at · email_codes · proof_ids · subscriptions +account_id/status/paid_through/last_event_at + provider_subscription_id UNIQUE · billing_events UNIQUE · security_events (+retention)
- ⬜ 6d-3 Passwords ≥15 BOTH sides (rewrite validate_password_strength, MIN_PASSWORD_LENGTH), leaked-pw list, email codes (HMAC/5 tries/10 min/single-use), rate limits per email+IP; update short test passwords
- ⬜ 6d-4 DPoP cnf.jkt + proof on every call + proof_ids replay · email-code sessions (confirm endpoint) · country/90-day rule · GET /devices + revoke · REMOVE TOTP endpoints + rewrite TOTP-based cloud tests
- ⬜ 6d-5 Ownership filter on every project/backup/licence/device query + one A≠B test per endpoint
- ⬜ 6d-6 Unify device.rs+keys.rs → per-account key set · account picker/sign-out/remove screens · no password at open · optional Hello lock · Hello on report signing · background token/licence refresh
- ⬜ 6d-7 require_write inside commands::execute (active account, licence allows write, active-here, permission) + stamp tx_id if execute doesn't
- ⬜ 6d-8 Licence+paid_through · FIX webhook id-conflation → provider_subscription_id · billing_events dedup + out-of-order guard · paywall draft/2nd project · Paddle price mapping + system-browser checkout · "Confirming payment" poll
- ⬜ 6d-9 Business types from Cloud · one draft per account · real install flow (replace sleep-mock)
- ⬜ 6d-10 E2E signup→create→pay(sandbox)→modules→offline reopen · attack tests (wrong code, replayed token, copied folder/module, clock back, unpaid direct command) · CI: no secrets/no dev keys/no mock in release · rebuild-and-diff still green

### Decisions locked (2026-12-29)
- D-3 Payment: **Paddle** (MoR; Stripe unavailable for TN). Display TND, charge USD/EUR equiv. paymentProvider trait kept for future TND-local PSP.
- OS: all; Windows CNG TPM primary, software P-256 keychain fallback elsewhere, protection recorded honestly.
- TPM key-wrapping of master/X25519: AFTER Phase 7 restore proof (doc §8) — not in 6d.

### Release gates (outside 6d)
- ⬜ TPM export-fails proof on TPM-equipped machine
- ⬜ Paddle live keys + webhook secret in prod env
- ⬜ Code-signing certificate (order now) · pen-test · beta

## PHASE 7 — Backup, restore, export, ship (6–8 days)
- [ ] BlobStore trait + local-folder impl (MinIO binary later)
- [ ] Nightly backup: fresh Backup Key per backup → wrap to Escrow pubkey → upload ciphertext + wrapped key
- [ ] restore_from_backup into fresh DB · **erasure ledger re-applied before writable**
- [ ] Audit head anchoring to Cloud (hash only)
- [ ] Export JSON+CSV+PDF in EVERY licence state
- [ ] Local backup: Argon2id(passphrase), never escrowed, plain UI warning
- [ ] App updater wired (tauri-plugin-updater, offline quorum key) — wiring point 1
- [ ] Recovery service isolated (KMS unwrap/re-wrap); prod refuses test-only 48 h shortening
- [ ] Signed installer · 1-page onboarding doc
- [ ] **DoD:** full "laptop dies" flow (test 8) · chain intact after restore · local backup decryptable · export after expiry · one real lab, one real week, zero data incidents

## GATES → PRODUCTION
- [ ] All **29 acceptance tests** green — hard gates: **6 · 8 · 11 · 17**
- [ ] External pen-test (4–6 wks, parallel with late beta) — findings fixed
- [ ] Beta: 1–3 real food labs (4 wks) — findings fixed
- [ ] 🚀 PUBLIC LAUNCH

---

## PROGRESS LOG
| Date | Step | Evidence |
|------|------|----------|
| 2026-11-23 | Toolchain verified | Node 24.13.0 · pnpm 9.12.0 · Rust 1.98.1 |
| 2026-11-23 | R1: git init + archive snapshot | root `2a35fbd` |
| 2026-11-23 | R2: three-repo split | root `ef55460` · cloud `c6375bc` · infra `a3e344e` |
| 2026-11-23 | R2 fix: product re-init clean | 47 files tracked, junk-free |
| 2026-11-23 | Docs import skipped (owner decision) | docs in separate folder |
| 2026-11-23 | Tracker created | this file |
| 2026-11-23 | R3: demolition — old migration + broken commands deleted; foundation shell (health/device/schema) | product commit "refactor: demolish pre-spec generation" |
| 2026-11-25 | Phase 0 spikes C+D: srcdoc rejected (CSP inherited), custom-protocol locked; Radix validated; strict shell CSP written | product commit |
| 2026-11-27 | Phase 2: P2.1 + P2.2a + P2.2b complete | 15 tests passing (3 boundary + 8 auth + 4 projects) |
| 2026-11-28 | Phase 2: P2.3 complete — Escrow X25519 keypair via KeyCustody, projects in own schema | 12 tests passing (3 boundary + 4 auth + 1 mfa + 4 projects) |
| 2026-11-28 | Phase 2: P2.4 complete — Plans as data, ADR-021 seed, v1-foodlab scope enforced | 19 tests passing |
| 2026-11-28 | Phase 2: P2.5 complete — Device challenge/verify loop closed | 23 tests passing |
| 2026-11-28 | Phase 2: P2.7a complete — Session crypto, Ed25519 verify, boundary fix | 26 tests passing |
| 2026-11-28 | Phase 2: P2.8 complete — Module catalog GETs | 31 tests passing |
| 2026-11-28 | Phase 2: P2.10 complete — Recovery state machine | 41 tests passing |
| 2026-11-28 | Phase 2: P2.11 complete — /ops skeleton, staff auth, signup inbox | 45 tests passing |
| 2026-11-28 | Phase 2: COMPLETE — All backend endpoints, 51 tests passing | Ready for deployment |
| 2026-12-1 | Phase 2: COMPLETE — Owner Console minimal UI done | Ready for deployment | 
| 2026-12-07 | Phase 2: COMPLETE | 51/51 tests passing. MFA enforced, boundary lint fixed, forward-only migration guard added, D-1 closed. |
| 2026-12-07 | Phase 3: COMPLETE | 19 tables, zero-INSERT migrations, `initialise` command via events, rebuild-and-diff verified. |
| 2026-12-07 | Phase 4: COMPLETE | create_sample + create_company vertical slices, 7/7 food_lab command tests green, rebuild-and-diff verified for module tables. |
| 2026-12-XX | Phase 6a: COMPLETE | LabModule trait, 3-sig verification, issuance tool, license TTL/anchor, read-only allowlist, and correction/supersede all implemented and tested. |
| 2026-12-26 | Phase 6b: COMPLETE | HostClient bridge, custom-protocol CSP sandbox, encrypted WASM decryption + device binding, payment interface, and all DoD tests verified. |
| 2026-12-07 | Phase 5: COMPLETE | 10 pages ported, HostClient interface wired, PDF BLOB storage verified. Commit: [YOUR_COMMIT_HASH] |
| 2026-12-26 | Phase 6a: COMPLETE | WASM runtime, 3-sig verification, issuance tool, license TTL/anchor, read-only allowlist. Commit: [YOUR_COMMIT_HASH] |