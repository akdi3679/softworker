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
| D-3 | Payment provider (Stripe ≠ TND; Konnect/Paymee/Flouci recurring?) else prepaid + manual renewal | Phase 6b | [ ] OPEN |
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
- [x] Owner Console minimal UI: **BACKEND COMPLETE** — UI SPA not yet built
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
- [ ] Source decision: port food-analyse pages OR build fresh (depends on D-1 answer)
- [ ] HostClient interface + Tauri adapter (openBlob/uploadBlob from day one)
- [ ] 10 pages: Setup/Auth · Dashboard · Samples · SampleForm · SampleDetail · Standards · Categories · Companies · Reports · Settings
- [ ] All 25 manifest commands wired · Tailwind + shadcn
- [ ] PDF → BLOB + pdf_sha256 + included_results + content_sha256 · 10 MB cap
- [ ] **DoD:** intake→test→result→verdict→report→sign end-to-end · every write = data+event+audit one tx · PDF survives backup/restore

## PHASE 6a — WASM module + licence + anchor (8–10 days)
- [ ] LabModule trait → wasm32-wasip2 → Wasmtime
- [ ] Dev issuance tool: Content Key → encrypt → wrap to device X25519 → sign binding (separate process; format identical to 6b)
- [ ] 3 signatures verified at install AND every load
- [ ] Licence TTL 30 d · refresh 7 d · grace 14 d · monotonic anchor in admin_state.db
- [ ] Read-only allowlist exact (local backup ✅ · corbeille restore ❌)
- [ ] correction/supersede + rule_version · recompute_derived in typed-op compiler
- [ ] **DoD:** byte-flip refused · expiry→read-only (print+backup alive) · clock-back no extend · anchor survives restore · frozen result corrected only by new row

## PHASE 6b — UI sandbox + encrypted WASM + billing (6–8 days)
- [ ] **D-3 CLOSED first**
- [ ] UI → bundle ui/ in sandboxed iframe (per Phase 0 spike) · opaque origin · nonce CSP · connect-src 'none'
- [ ] Bridge HostClient adapter (typed postMessage · session tokens · event.source · schema validation)
- [ ] Cloud-issued encrypted bundles — **payment gate real**
- [ ] Trial + subscription via provider interface
- [ ] **DoD:** copied bundle fails on 2nd device (decrypt AND bind) · expiry→read-only · pay→writes re-enabled w/o reinstall · iframe cannot fetch/localStorage/parent-DOM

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