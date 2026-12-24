# Future Features, Gaps & Improvements — Post-v1 Roadmap

## 🎯 User-Requested Features (Not in v1 by Design)

### Multi-User & Multi-Project
- **Multiple accounts per device** — Currently single-admin only (v1 limitation)
- **Multiple projects per account** — User wants to manage restaurant + lab in one account
- **Same account on multiple devices** — Real-time sync across devices
- **Roles and permissions** — Admin, Technician, Viewer roles (deferred to v1.1)
- **Member management** — Invite users, assign roles, manage access

### Why These Were Deferred
- v1 focuses on proving the event-sourcing architecture with single-user
- Multi-device sync requires per-user cursors, grant backfills, conflict resolution
- Roles require complex key-sharing and permission systems
- All planned for v1.1 after v1 is stable

---

## 🔒 Security Improvements

### OS-Level Protection (Fundamental Limitations)
- **Hardware token support (YubiKey)** — Require physical token for sensitive operations
- **Secure enclave usage** — Use TPM/Secure Enclave for key storage (not available on all devices)
- **Cloud authentication for every operation** — Breaks offline-first, but increases security
- **Detect and alert on suspicious activity** — Enhanced audit chain monitoring
- **Encrypt keyring with second factor** — Zero-knowledge mode (v1.1)

### Mitigations (Not Solutions)
- **Auto-lock on inactivity** — Lock app after X minutes of inactivity (v1.1)
- **Re-authentication for sensitive operations** — Require password for delete/sign/export (Phase 6b)
- **Biometric unlock** — Windows Hello / TouchID integration
- **Smart card / hardware token integration** — Phase 7

### Known Weaknesses (Documented in THREAT-MODEL A16)
- OS user has access to keychain → cannot protect
- Malware as same user → runs with user permissions → cannot protect
- Physical access (unlocked laptop) → can access keychain → cannot protect
- Memory dumps → DB key exists in RAM while app running → inherent to all encryption

**These are deliberate trade-offs, not bugs.** The architecture explicitly accepts this for local-first apps.

---

## 💾 Backup & Recovery

### Local Backup (Not in v1)
- **Stealth backup** — Hidden `.vault/sys_cache_8f3a.bin` file, obfuscated name
- **Auto-restore on DB corruption** — Detect missing DB, restore from backup
- **Periodic local backup** — Timestamped copies in hidden folder
- **Backup encryption** — Double-encrypt backup files
- **File locking** — Prevent deletion while app is running

### Cloud Backup (Phase 7)
- **Nightly encrypted backups** — Upload to Cloud, wrapped to HSM escrow
- **Manual local backup** — Passphrase-protected export
- **Backup versioning** — Keep last N backups
- **Selective sync** — Choose what to backup

### Recovery Ceremonies
- **48-hour recovery wait** — Prevents rushed recovery after tamper detection
- **Quorum approval** — Require multiple admins to approve recovery
- **Device transfer** — Move project to new device with full audit trail

---

## 🖥️ UI/UX Improvements

### Phase 5 — UI Port (10-14 days)
- **HostClient interface** — TypeScript contract for UI ↔ Rust communication
- **Tauri adapter** — Implement `invoke()` for all 25 commands
- **10 pages:**
  - Dashboard (done ✅)
  - Companies (CRUD)
  - Categories (CRUD)
  - Parameters (CRUD)
  - Standards (CRUD)
  - Samples (list + create)
  - SampleForm (edit + results)
  - SampleDetail (view + verdict)
  - Reports (list + generate)
  - Settings (lab config)

### PDF & Blob Handling
- **PDF generation** — Store as BLOB with `pdf_sha256` and `content_sha256`
- **10 MB cap** — Prevent oversized reports
- **`openBlob` command** — View PDF in OS default viewer
- **`uploadBlob` command** — Import PDF from file system
- **`included_results` tracking** — JSON array of result IDs in report

### End-to-End Flow
- **Intake → Test → Result → Verdict → Report → Sign** — Full workflow
- **Every write = data + event + audit in one transaction** — Proven ✅
- **PDF survives backup/restore** — BLOB stored in encrypted DB

---

## 🔧 Technical Debt & Fixes Applied

### Fixed in This Session
- ✅ **UNIQUE constraint on `initialise`** — Now checks if already initialised
- ✅ **Food-lab migration wiring** — Auto-runs on project create/open
- ✅ **Tauri snake_case/camelCase** — Rust uses snake_case, JS uses camelCase (auto-converted)
- ✅ **BOM character in config files** — Removed UTF-8 BOM from JSON files
- ✅ **Fake version numbers** — Pinned to real stable versions (React 18.3.1, Vite 5.4.2)
- ✅ **Phase 4 DoD tests** — Added idempotency conflict, crash mid-tx, tamper detection, concurrency, CI lint

### Remaining Technical Debt
- **Performance optimization** — 80-minute compile times (SQLCipher + OpenSSL vendored)
- **Error messages** — Improve user-facing error messages (currently technical)
- **Logging** — Add structured logging for debugging
- **Testing coverage** — Increase integration test coverage
- **Documentation** — Add inline code comments for complex logic

---

## 🌐 Network & Integration Features

### Local Network (v1.1)
- **LAN discovery** — Find other lab computers on same Wi-Fi (mDNS)
- **Local sync** — Share data between devices without internet
- **Network printer support** — Print reports to local printers

### External Integrations (Phase 7+)
- **Webhooks** — Send finished reports to client email servers
- **APIs** — Integrate with external ERP systems
- **Cloud sync** — Encrypted backup to Cloud (Phase 7)
- **Owner Console** — Web dashboard for managing licenses and devices (Phase 6b)

---

## 🖨️ Hardware & Sensors Integration

### Lab Equipment (Phase 6+)
- **Serial port (RS-232)** — Connect to digital scales, pH meters, spectrometers
- **USB devices** — Thermometers, barcode scanners
- **Webcam** — Take photos of samples
- **Microphone** — Voice notes for samples
- **RFID/NFC readers** — Track sample tubes
- **Biometric readers** — Fingerprint authentication

### Security Model for Hardware
- Module declares capability in `manifest.json`: `"capabilities": { "hardware": ["serial_port"] }`
- UI asks user for permission via `HostClient` bridge
- Rust Host opens port, reads data, validates, emits event
- Malicious module cannot hijack hardware without permission

---

## 📊 Phase 5-7 Planned Features

### Phase 5 — UI Port (Current)
- [ ] HostClient interface (TypeScript)
- [ ] Tauri adapter (Rust)
- [ ] 10 pages (Dashboard done ✅, 9 remaining)
- [ ] All 25 manifest commands wired
- [ ] PDF → BLOB + pdf_sha256 + included_results + content_sha256
- [ ] 10 MB cap on PDFs
- [ ] End-to-end flow: intake → test → result → verdict → report → sign

### Phase 6a — Module Runtime (Future)
- [ ] WASM module execution
- [ ] Module manifest parsing
- [ ] Triple signature verification (cloud_root + project_license + device_bind)
- [ ] Module sandboxing (iframe with CSP)
- [ ] Module capability system (hardware, network, file access)

### Phase 6b — Licensing & Distribution (Future)
- [ ] Owner Console (web dashboard)
- [ ] License signing and distribution
- [ ] Encrypted WASM modules
- [ ] Device binding (Content Key)
- [ ] Subscription management
- [ ] Read-only mode on license expiry

### Phase 7 — Cloud & Sync (Future)
- [ ] Cloud control plane
- [ ] Encrypted nightly backups
- [ ] HSM escrow for backup keys
- [ ] Recovery ceremony (48-hour wait, quorum approval)
- [ ] Device transfer protocol
- [ ] Raw SQL operations (typed, not raw)
- [ ] TLS for all network communication

---

## 🐛 Known Bugs & Issues

### Fixed
- ✅ UNIQUE constraint on `initialise` command
- ✅ Food-lab migration not running on project open
- ✅ Tauri argument name mismatch (snake_case vs camelCase)
- ✅ BOM character breaking Vite config parsing
- ✅ Fake version numbers in package.json
- ✅ Missing Phase 4 DoD tests

### Known Issues (Not Yet Fixed)
- ⚠️ **Compile time** — 80 minutes for full rebuild (SQLCipher + OpenSSL)
- ⚠️ **Error messages** — Technical errors shown to users (need user-friendly messages)
- ⚠️ **No local backup** — If user deletes `project.db`, data is lost (until stealth backup is added)
- ⚠️ **No cloud backup** — Planned for Phase 7
- ⚠️ **Single-user only** — Cannot have multiple accounts per device (v1 limitation)
- ⚠️ **Single-project only** — Cannot have multiple projects per account (v1 limitation)
- ⚠️ **No multi-device sync** — Each device is isolated (v1 limitation)

---

## 📝 Documentation Gaps

### Missing Documentation
- **SECURITY.md** — Explain what we protect and what we don't
- **ARCHITECTURE.md** — High-level system architecture diagram
- **DEVELOPER.md** — How to set up dev environment, run tests, build releases
- **USER-GUIDE.md** — End-user documentation for the app
- **API.md** — HostClient interface documentation
- **EVENT-TYPES.md** — List of all event types and their payloads
- **COMMANDS.md** — List of all commands and their parameters

### Existing Documentation (Needs Updates)
- **BUILD-TRACKER.md** — Update with Phase 5 progress
- **DEVIATIONS.md** — Document any deviations from locked spec
- **ADR-*.md** — Add new ADRs for decisions made in Phase 5

---

## 🎯 Priority Order for v1.1

### Immediate (After v1 Release)
1. **Stealth backup** — Prevent accidental data loss
2. **Multi-project per account** — User's top request
3. **Multi-account per device** — User's second request
4. **Auto-lock on inactivity** — Basic security improvement
5. **User-friendly error messages** — Improve UX

### Short-term (1-2 months after v1)
6. **Roles and permissions** — Admin, Technician, Viewer
7. **Multi-device sync** — Real-time sync across devices
8. **Cloud backup** — Encrypted nightly backups
9. **Owner Console** — Web dashboard for license management
10. **Hardware integration** — Serial port, USB devices

### Long-term (3-6 months after v1)
11. **WASM module runtime** — Phase 6a
12. **Encrypted modules** — Phase 6b
13. **Advanced sync** — Conflict resolution, per-user cursors
14. **Zero-knowledge mode** — Encrypt keyring with second factor
15. **Hardware tokens** — YubiKey integration

---

## 🔍 Security Audit Checklist

### What We Protect
- ✅ Data encrypted at rest (SQLCipher)
- ✅ Audit chain tamper-evident (hash-chained)
- ✅ Module code integrity (triple signatures)
- ✅ Device binding (Ed25519/X25519 keys)
- ✅ Idempotency (prevent duplicate writes)
- ✅ Optimistic concurrency (prevent conflicts)
- ✅ Command logging (full audit trail)

### What We Cannot Protect (By Design)
- ❌ OS user access to keychain
- ❌ Malware running as same user
- ❌ Physical access to unlocked device
- ❌ Memory dumps (DB key in RAM)

### What We Should Add (Mitigations)
- ⚠️ Stealth backup (prevent accidental deletion)
- ⚠️ Auto-lock on inactivity
- ⚠️ Re-auth for sensitive operations
- ⚠️ Biometric unlock
- ⚠️ Hardware token support

---

## 📊 Testing Gaps

### What We Have
- ✅ 103 unit tests passing
- ✅ Event-sourcing tests (atomic quintuple, idempotency, crash safety)
- ✅ Audit chain tests (tamper detection, hash verification)
- ✅ Schema tests (19 tables, CHECK constraints, migrations)
- ✅ Command tests (create_sample, create_company, initialise)

### What We Need
- ⚠️ Integration tests (full UI → Rust → DB flow)
- ⚠️ Performance tests (large datasets, concurrent operations)
- ⚠️ Security tests (penetration testing, fuzzing)
- ⚠️ Backup/restore tests (stealth backup, cloud backup)
- ⚠️ Multi-device sync tests (conflict resolution, cursor tracking)

---

## 🚀 Next Steps After v1

1. **Complete Phase 5** — Build remaining 9 UI pages
2. **Add stealth backup** — Prevent accidental data loss
3. **Release v1** — Ship to first customers
4. **Gather feedback** — Learn what users actually need
5. **Start v1.1** — Multi-user, multi-project, multi-device
6. **Continuous improvement** — Address bugs, add features, improve security

---

## 📌 Key Takeaways

1. **v1 is intentionally limited** — Single-user, single-project, single-device
2. **Security is strong but not perfect** — OS-level attacks are a known limitation
3. **Local-first means user owns data** — Cannot protect against determined admin
4. **Backup is critical** — Stealth backup prevents accidental loss
5. **Multi-user is coming** — v1.1 will add roles, permissions, multi-device
6. **Architecture is proven** — Event-sourcing, audit chains, cryptographic signing all work

**This document serves as the roadmap for v1.1 and beyond. Review after v1 release to prioritize based on user feedback.**



////////////////////////////////
also we can do bar of quick tools , and map to find other clients or suppliers and connect with them and ordre commands from them  and contact them , and add ai tab , and add settings of the app /////////////////////////////