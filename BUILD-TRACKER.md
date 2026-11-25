# BUILD-TRACKER — v1-foodlab → Production
**Started:** 2026-11-23 · **Engineer:** solo + AI · **Estimate:** 14–18 weeks engineering + pen-test + beta ≈ 4–5 months
**Spec:** locked doc set (separate folder) — docs win over code. This file tracks execution only.

## How to use this file
1. Every session ends here: flip checkboxes, add a row to the Progress Log (date · step · evidence/commit).
2. Markers: `[ ]` todo · `[x]` done · `[~]` in progress · `[!]` blocked · `[-]` skipped (reason required).
3. Phase order is locked. Do not start a phase while the previous DoD is red.
4. Commit it with the work: `git add BUILD-TRACKER.md; git commit -m "tracker: <step>"`.

## CURRENT STATUS
- **Phase:** Phase 0 (spikes + pins + certs)
- **Last done:** R3 demolition — foundation-only shell, cargo check + build green
- **Next action:** Phase 0 spike kit + phase0-accept.ps1

## OPEN DECISIONS
| ID | Question | Needed before | Status |
|----|----------|---------------|--------|
| D-1 | Per-unit vs per-lot ICMSF verdict (food-analyse `calculate_compliance` trigger, or decide fresh) | Phase 3 | [!] OPEN — food-analyse not located |
| D-3 | Payment provider (Stripe ≠ TND; Konnect/Paymee/Flouci recurring?) else prepaid + manual renewal | Phase 6b | [ ] OPEN |
| Q-1 | Solo-owner mode (`approvals_required = 1`)? Windows-only v1? | Phase 2 | [ ] OPEN |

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

## PHASE 0 — Boot + spikes (4–5 days)
- [x] Toolchain verified: Node 24.13.0 · pnpm 9.12.0 · Rust/Cargo 1.98.1 — 2026-11-23
- [x] Tauri window "FoodLab" opens (scaffold)
- [ ] `health` returns ok + **real DB path** (Tauri path API)
- [ ] Pin checklist per 03-STACK §I recorded in lockfiles (verify Vite 8.x / TS 6.x build green)
- [ ] Spike 1: CSP — srcdoc iframe inheritance on WebView2 → srcdoc vs custom-protocol decision recorded
- [ ] Spike 2: Radix dropdown/dialog/tooltip under `style-src-attr 'unsafe-inline'`
- [ ] Spike 3: SQLCipher — `VACUUM INTO` behaviour, `x'hex'` key form, ciphertext-assertion test
- [ ] Spike 4: Wasmtime cold start + memory numbers recorded
- [ ] Real CSP in tauri.conf.json (replace `null`)
- [ ] Code-signing certificates ORDERED (Apple notarization, Windows Authenticode EV, Linux GPG) — weeks of lead time
- [ ] Accept script rewritten: `scripts/phase0-accept.ps1` (PowerShell, **no Docker**)
- [ ] **DoD:** window + health + 4 spikes documented + pins + certs ordered + cargo check clean

## PHASE 1 — Local identity + project + keys (5–6 days)
- [ ] Cargo swap: `bundled-sqlcipher`, `uuid` v7, `serde_jcs`, `zeroize`/`secrecy`, `x25519-dalek`, `rusqlite_migration`, `thiserror`; drop `dirs`
- [ ] `admin_state.db` (SQLCipher, own keychain key, state_revision mirrored in keychain): local_accounts · device_keys · license_state · project_registry
- [ ] Local signup: Argon2id **64 MB** → local_accounts (NEVER project.db)
- [ ] Ed25519 + X25519 keypairs in OS keychain, survive restart
- [ ] Project Master Key (keychain) + `keys/keyring.enc` (null slots frozen) + random DB Key
- [ ] `platform/001.sql` — **10 tables** exactly per spec, schema_version(scope, version)
- [ ] `create_project`: BEGIN IMMEDIATE · events via apply_event (project.created, profile.created) · genesis audit (`platform.audit.v1` + JCS) · outbox · command_log LAST
- [ ] Storage path `projects/{project_id}/project.db` (no hardcoded "dev")
- [ ] **DoD tests:** encrypted at rest (wrong key fails) · password required on reopen · keys stable · no password-derived key anywhere · admin_state tamper → read-only

## PHASE 2 — Cloud + Owner Console + recovery (10–14 days)
- [ ] Native Postgres 17 service (no Docker) · Drizzle · .env actually loaded
- [ ] Hono modular monolith: packages/{auth,projects,modules,billing,backups,discovery} · separate schemas · no cross-joins · discovery = empty skeleton (0 routes)
- [ ] Contract endpoints: accounts · mfa/enroll (mandatory 2FA) · devices register/challenge/verify · projects (returns **Escrow public key**) · escrow-public-key GET · backups GET list/latest/{id} · plans · billing checkout/webhook · activate · recovery initiate/cancel · module catalog GETs (versions/manifest/package)
- [ ] KMS/HSM chosen; Escrow keypair algorithm pinned
- [ ] Recovery case state machine: 48 h timer · alerts to EVERY contact + signup email · cancel link · quorum (solo: 1 hardware key + 24 h) · 7-day contact cooling-off
- [ ] Owner Console minimal: metadata views · plan CRUD · module publish (upload→sign→ACTIVE) · recovery queue · audit viewer · /ops/* separate auth, public listener 404s /ops
- [ ] Module signer = **separate process** (lock 13)
- [ ] /ops/signups + owner email on signup
- [ ] App registration async/retryable background task (never blocks create_project)
- [ ] **DoD:** signup visible in ops inbox · escrow pubkey stored locally · plan assignable w/o code change · module downloadable · killing Cloud ≠ stopping app · cooling-off/cancel/quorum tests pass

## PHASE 3 — Module schema (2–3 days)
- [ ] **D-1 CLOSED and recorded first**
- [ ] `food_lab/001.sql` — **9 tables** per spec (BLOBs + sha256s, is_in_signed_report, standard_version split, signed-report CHECK) → **19 total**
- [ ] Migrations never INSERT; `initialise` seeds reference data via events
- [ ] **DoD:** 1 valid row in each of 19 tables · CHECKs reject invalid · both scopes recorded · perpetual-without-bind refused · migration-with-INSERT rejected · test 6 still green

## PHASE 4 — Command layer, first slice (5–6 days)
- [ ] events.rs: append_event (COALESCE(MAX)+1, full envelope) + **apply_event = only mutator**
- [ ] audit.rs: JCS canonical hash, frozen tag, verify_audit_chain
- [ ] commands/mod.rs: tx wrapper · idempotency (actor_id, key) + request_hash · **expected_version enforced** (null only for creates) · command_log LAST
- [ ] `create_sample` vertical slice · rebuild_projection into scratch DB
- [ ] CI: no business write outside commands/
- [ ] **DoD tests:** atomic quintuple · idempotency dup + conflict · crash mid-tx · tamper names seq · concurrency (test 29) · **rebuild-and-diff (test 6)**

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