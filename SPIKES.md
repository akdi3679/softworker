# SPIKES

## S-001 — Non-exportable device session key (Phase 6d-1)
Status: ⬜ PENDING — must complete before any other 6d code.
Owner: —   Date: —

### Host finding (2026-12-29)
`Get-Tpm` → TpmPresent=False, TpmReady=False. Likely fTPM disabled in firmware.
Action: check UEFI → Security → Intel PTT / AMD fTPM, re-run `Get-Tpm`.
Either outcome is acceptable: the spike must prove BOTH paths.

### Question
Can Rust create a non-exportable ECDSA P-256 key via the Microsoft Platform
Crypto Provider, sign with it, and prove the private key cannot be exported —
with a working software fallback on machines without a TPM?

### Method
1. Add `windows` crate (Win32_Security_Cryptography) to Cargo.toml.
2. `NCryptOpenStorageProvider("Microsoft Platform Crypto Provider")`.
3. `NCryptCreatePersistedKey(ECDSA_P256)`, export policy = 0 (no export flag).
4. `NCryptFinalizeKey`; export PUBLIC only; `NCryptSignHash` a test digest.
5. Attempt private-key export → must FAIL. Record the exact NTSTATUS.
6. Software fallback: P-256 in OS keychain; record `key_protection='software'`.

### Acceptance
- [ ] TPM path: key created, signature verifies, private export refused (NTSTATUS logged)
- [ ] Software path: key created, signature verifies, protection recorded honestly
- [ ] Result (either outcome) written below with date, host, and OS build

### Result
(to be filled)

### Release gate
If no TPM on the dev host, the TPM acceptance box is re-run on TPM-equipped
hardware before release. Tracked in BUILD-TRACKER → Release gates.